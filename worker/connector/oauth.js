import { bodyJson, bounded, hash, json, origin, problem, random, redirectUri, sameOrigin, scopes, SCOPES, upstreamExpiry } from './security.js';
import { store } from './store.js';
import { resolveAdministratorActor } from '../administrator.js';
import { learningConsentDocument, acceptLearningConsent } from '../learning-consent.js';

const cookieName = env => env.AV_CONNECTOR_DEV === 'true' ? 'av_oauth' : '__Secure-av_oauth';
function cookie(request, env) { return (request.headers.get('Cookie') || '').split(';').map(x => x.trim()).find(x => x.startsWith(cookieName(env) + '='))?.split('=')[1] || ''; }
export function metadata(env) {
  const base = origin(env);
  return { issuer: base, authorization_response_iss_parameter_supported: true, authorization_endpoint: base + '/oauth/authorize', token_endpoint: base + '/oauth/token', registration_endpoint: base + '/oauth/register', revocation_endpoint: base + '/oauth/revoke', response_types_supported: ['code'], grant_types_supported: ['authorization_code', 'refresh_token'], code_challenge_methods_supported: ['S256'], token_endpoint_auth_methods_supported: ['none'], revocation_endpoint_auth_methods_supported: ['none'], scopes_supported: Object.keys(SCOPES) };
}
export async function oauth(request, env, authenticate) {
  const url = new URL(request.url), path = url.pathname, base = origin(env);
  if (path === '/.well-known/oauth-authorization-server') return json(metadata(env));
  if (['/.well-known/oauth-protected-resource', '/.well-known/oauth-protected-resource/mcp'].includes(path)) return json({ resource: base + '/mcp', authorization_servers: [base], scopes_supported: Object.keys(SCOPES), bearer_methods_supported: ['header'] });
  if (path === '/oauth/register') {
    if (request.method !== 'POST') throw problem('method_not_allowed', 405);
    const b = await bodyJson(request, 8192);
    if (!b || !Array.isArray(b.redirect_uris) || !b.redirect_uris.length || b.redirect_uris.length > 8 || b.redirect_uris.some(x => typeof x !== 'string' || x.length > 2048) || (b.token_endpoint_auth_method && b.token_endpoint_auth_method !== 'none') || (b.grant_types && (!Array.isArray(b.grant_types) || b.grant_types.some(x => !['authorization_code', 'refresh_token'].includes(x)))) || (b.response_types && JSON.stringify(b.response_types) !== '["code"]')) throw problem('invalid_client_metadata');
    const redirects = b.redirect_uris.map(x => redirectUri(x, env));
    return json(await store(env, '/client/create', { client_name: typeof b.client_name === 'string' ? b.client_name.slice(0, 100) : 'MCP client', redirect_uris: redirects, token_endpoint_auth_method: 'none', grant_types: ['authorization_code', 'refresh_token'], response_types: ['code'] }), 201);
  }
  if (path === '/oauth/authorize') {
    if (request.method !== 'GET') throw problem('method_not_allowed', 405);
    const p = url.searchParams;
    if ([...p.keys()].some(key => p.getAll(key).length !== 1)) throw problem('invalid_authorization_request');
    const client = await store(env, '/client/get', { id: p.get('client_id') });
    if (p.get('response_type') !== 'code' || !client.redirect_uris.includes(p.get('redirect_uri')) || p.get('resource') !== base + '/mcp' || p.get('code_challenge_method') !== 'S256' || !/^[A-Za-z0-9_-]{43}$/.test(p.get('code_challenge') || '') || !/^[\x21-\x7e]{16,512}$/.test(p.get('state') || '')) throw problem('invalid_authorization_request');
    const csrf = random();
    const pending = await store(env, '/pending/create', { client_id: p.get('client_id'), client_name: client.client_name, redirect_uri: p.get('redirect_uri'), resource: p.get('resource'), challenge: p.get('code_challenge'), state: p.get('state'), scopes: scopes(p.get('scope')), csrf: await hash(csrf) });
    return new Response(null, { status: 303, headers: { Location: '/ai-connector.html?pending=' + pending.id, 'Set-Cookie': `${cookieName(env)}=${csrf}; HttpOnly; SameSite=Lax; Path=/oauth; Max-Age=600${env.AV_CONNECTOR_DEV === 'true' ? '' : '; Secure'}`, 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' } });
  }
  if (path === '/oauth/pending') {
    sameOrigin(request, env, true);
    if (request.method !== 'POST') throw problem('method_not_allowed', 405);
    const b = await bodyJson(request, 2048);
    if (!b || typeof b.id !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(b.id)) throw problem('invalid_request');
    const pending = await store(env, '/pending/get', { id: b.id, csrf: await hash(cookie(request, env)) });
    return json({ client_name: pending.client_name, redirect_host: new URL(pending.redirect_uri).host, scopes: pending.scopes.map(name => ({ name, description: SCOPES[name] })), ...(pending.scopes.some(name => name.startsWith('learning:')) ? { learning_consent: await learningConsentDocument() } : {}) });
  }
  if (path === '/oauth/approve') {
    sameOrigin(request, env, true);
    if (request.method !== 'POST') throw problem('method_not_allowed', 405);
    const b = await bodyJson(request, 2048);
    if (!b || !/^[A-Za-z0-9_-]{43}$/.test(b.id || '') || typeof b.approved !== 'boolean' || Object.keys(b).some(key => !['id', 'approved', 'persistent', 'admin_delegation', 'server_finance', 'selected_scopes', 'learning_terms'].includes(key)) || ['persistent', 'admin_delegation', 'server_finance'].some(key => key in b && typeof b[key] !== 'boolean')) throw problem('invalid_request');
    let auth, adminAllowed = false;
    if (b.approved) {
      auth = await authenticate(request, env);
      if (auth.error) return auth.error;
      if (b.learning_terms) {
        const pending = await store(env, '/pending/get', { id: b.id, csrf: await hash(cookie(request, env)) });
        if (!pending.scopes.some(name => name.startsWith('learning:')) || !(b.selected_scopes || pending.scopes).some(name => name.startsWith('learning:'))) throw problem('invalid_learning_consent');
        const terms = b.learning_terms;
        if (typeof terms !== 'object' || Array.isArray(terms) || Object.keys(terms).some(name => !['version', 'content_hash'].includes(name))) throw problem('invalid_learning_consent');
        await acceptLearningConsent(env.ACMS_USER_ASSETS, auth.user.id, { version: terms.version, content_hash: terms.content_hash, affirmations: { C1: true, C2: true, C3: true, C4: true }, entry_point: 'encephalon' });
      }
      if (b.admin_delegation) {
        const actor = await resolveAdministratorActor(env, auth.user);
        if (!b.persistent) throw problem('admin_delegation_denied', 403);
        adminAllowed = actor.authorized === true;
      }
    }
    const upstream = request.headers.get('Authorization')?.replace(/^Bearer /, '') || '';
    const result = await store(env, '/approve', { id: b.id, csrf: await hash(cookie(request, env)), deny: !b.approved, user: auth?.user, upstream, selected_scopes: b.selected_scopes, delegation: b.persistent ? { persistent: true, admin: adminAllowed, finance: b.server_finance === true } : null, user_expires: b.approved ? upstreamExpiry(upstream) : 0 });
    const redirect = new URL(result.redirect_uri);
    redirect.searchParams.set('state', result.state);
    redirect.searchParams.set('iss', base);
    if (result.error) redirect.searchParams.set('error', result.error);
    else redirect.searchParams.set('code', result.code);
    return json({ redirect: redirect.href }, 200, { 'Set-Cookie': `${cookieName(env)}=; HttpOnly; SameSite=Lax; Path=/oauth; Max-Age=0${env.AV_CONNECTOR_DEV === 'true' ? '' : '; Secure'}` });
  }
  if (path === '/oauth/token' || path === '/oauth/revoke') {
    if (request.method !== 'POST') throw problem('method_not_allowed', 405);
    if (!request.headers.get('Content-Type')?.startsWith('application/x-www-form-urlencoded')) throw problem('invalid_request');
    const p = new URLSearchParams(await bounded(request, 8192));
    if ([...p.keys()].some(key => p.getAll(key).length !== 1)) throw problem('invalid_request');
    await store(env, '/client/get', { id: p.get('client_id') });
    if (path === '/oauth/revoke') return json(await store(env, '/revoke', { token: p.get('token'), client_id: p.get('client_id') }));
    if (p.get('resource') !== base + '/mcp') throw problem('invalid_target');
    if (p.get('grant_type') === 'authorization_code') {
      if (!/^[A-Za-z0-9._~-]{43,128}$/.test(p.get('code_verifier') || '')) throw problem('invalid_grant');
      return json(await store(env, '/exchange', Object.fromEntries(p)));
    }
    if (p.get('grant_type') === 'refresh_token') return json(await store(env, '/refresh', Object.fromEntries(p)));
    throw problem('unsupported_grant_type');
  }
  if (path === '/oauth/connections' || path === '/oauth/disconnect' || path === '/oauth/grants/reduce' || path === '/oauth/activity') {
    sameOrigin(request, env, true);
    if (request.method !== 'POST') throw problem('method_not_allowed', 405);
    const auth = await authenticate(request, env);
    if (auth.error) return auth.error;
    const b = await bodyJson(request, 2048);
    if (path === '/oauth/grants/reduce') {
      if (!b || Object.keys(b).some(key => !['id', 'scopes'].includes(key)) || !/^[A-Za-z0-9_-]{43}$/.test(b.id || '') || !Array.isArray(b.scopes) || b.scopes.length > 16 || b.scopes.some(scope => typeof scope !== 'string' || !Object.hasOwn(SCOPES, scope))) throw problem('invalid_request');
      return json(await store(env, '/grant/reduce', { id: b.id, user_id: auth.user.id, scopes: b.scopes }));
    }
    if (!b || typeof b !== 'object' || Array.isArray(b) || Object.keys(b).some(key => key !== 'id') || (path === '/oauth/disconnect' && !/^[A-Za-z0-9_-]{43}$/.test(b.id || ''))) throw problem('invalid_request');
    return json(await store(env, path === '/oauth/connections' ? '/connections' : path === '/oauth/activity' ? '/activity' : '/disconnect', { id: b.id, user_id: auth.user.id }));
  }
  return null;
}
