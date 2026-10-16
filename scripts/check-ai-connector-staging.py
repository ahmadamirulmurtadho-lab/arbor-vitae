import argparse
import concurrent.futures
import datetime
import hashlib
import json
import os
import re
import urllib.error
import urllib.request
from pathlib import Path

STAGING = 'https://arbor-vitae-ai-connector-staging.arborvitae.workers.dev'
PRODUCTION = 'https://mahasiswa.arborvitae.workers.dev'
AUTH = 'https://kppqamvpaceqggamvfbt.supabase.co'
DATA = 'https://ep-late-silence-azd8vt48.apirest.c-3.ap-southeast-1.aws.neon.tech/neondb/rest/v1'


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, request, fp, code, message, headers, newurl):
        return None


def fetch(url, headers=None):
    request = urllib.request.Request(url, headers={
        'User-Agent': 'Arbor-Vitae-Staging-Validation/0.2',
        'Accept': 'application/json, text/html, text/javascript, */*',
        **(headers or {}),
    })
    try:
        response = urllib.request.build_opener(NoRedirect).open(request, timeout=25)
    except urllib.error.HTTPError as error:
        response = error
    with response:
        body = response.read(8 * 1024 * 1024 + 1)
        if len(body) > 8 * 1024 * 1024:
            raise RuntimeError('Response exceeds validation size limit')
        return response.status, body


def inspect_worker(name):
    account = os.environ['CLOUDFLARE_ACCOUNT_ID']
    token = os.environ['CLOUDFLARE_API_TOKEN']
    base = f'https://api.cloudflare.com/client/v4/accounts/{account}/workers/scripts/{name}'
    result = {'name': name}
    for endpoint in ('deployments', 'settings'):
        status, raw = fetch(base + '/' + endpoint, {'Authorization': 'Bearer ' + token})
        body = json.loads(raw)
        if status != 200 or not body.get('success'):
            raise RuntimeError('Cloudflare read failed for ' + name + '/' + endpoint)
        data = body['result']
        if endpoint == 'deployments':
            latest = data['deployments'][0]
            result['deployment'] = {key: latest.get(key) for key in ('id', 'created_on', 'versions')}
        else:
            bindings = data.get('bindings', [])
            result['r2_buckets'] = sorted(b['bucket_name'] for b in bindings if b['type'] == 'r2_bucket')
            result['durable_objects'] = [{key: b.get(key) for key in ('name', 'class_name', 'namespace_id')} for b in bindings if b['type'] == 'durable_object_namespace']
            result['secret_names'] = sorted(b['name'] for b in bindings if b['type'] == 'secret_text')
            result['connector_flags'] = {b['name']: b.get('text') for b in bindings if b.get('name') in ('AV_CONNECTOR_ENABLED', 'AV_CONNECTOR_ORIGIN', 'AV_CONNECTOR_DEV', 'AV_CONNECTOR_SERVE_CONFIG')}
    return result


def run(expected_enabled=True):
    report = {'checked_at': datetime.datetime.now(datetime.timezone.utc).isoformat(), 'read_only': True}
    workers = {name: inspect_worker(name) for name in ('arbor-vitae-ai-connector-staging', 'mahasiswa')}
    report['workers'] = workers
    staging, production = workers.values()
    assert staging['connector_flags'].get('AV_CONNECTOR_ENABLED') == ('true' if expected_enabled else 'false'), 'Staging activation differs from the requested check contract'
    assert staging['connector_flags'].get('AV_CONNECTOR_ORIGIN') == STAGING
    assert staging['connector_flags'].get('AV_CONNECTOR_DEV') != 'true'
    assert 'AV_CONNECTOR_SESSION_KEY' in staging['secret_names']
    assert set(staging['r2_buckets']) == {'arbor-connector-staging-assets', 'arbor-connector-staging-chat', 'arbor-connector-staging-system'}
    assert not set(staging['r2_buckets']).intersection(production['r2_buckets'])
    assert not {b['namespace_id'] for b in staging['durable_objects']}.intersection(b['namespace_id'] for b in production['durable_objects'])
    report['resource_binding_isolation'] = 'passed; resource identities only, not user-data isolation'

    status, raw = fetch(STAGING + '/config.js')
    assert status == 200
    match = re.fullmatch(r'window\.ACMS_CONFIG\s*=\s*Object\.freeze\((.*)\);\s*', raw.decode(), re.S)
    assert match, 'Unexpected public config format'
    config = json.loads(match.group(1))
    assert config.get('supabaseUrl') == AUTH
    assert config.get('neonDataApiUrl') == DATA
    assert config.get('supabasePublishableKey')
    report['public_config'] = {'status': status, 'auth_origin': AUTH, 'data_api': DATA, 'publishable_key_present': True}

    status, raw = fetch(AUTH + '/auth/v1/settings', {'apikey': config['supabasePublishableKey']})
    assert status == 200
    settings = json.loads(raw)
    report['auth_settings'] = {'status': status, 'email_signup_enabled': settings.get('external', {}).get('email'), 'disable_signup': settings.get('disable_signup'), 'email_autoconfirm': settings.get('mailer_autoconfirm')}
    status, raw = fetch(AUTH + '/auth/v1/.well-known/jwks.json')
    assert status == 200
    report['auth_jwks'] = {'status': status, 'public_key_count': len(json.loads(raw).get('keys', []))}
    status, raw = fetch(AUTH + '/auth/v1/admin/users?page=1&per_page=1', {'apikey': config['supabasePublishableKey']})
    assert status in (401, 403), 'Publishable key must not grant Auth Admin access'
    report['auth_admin_with_publishable_key'] = {'status': status, 'access_denied': True}
    status, raw = fetch(DATA + '/av_library_books?limit=0')
    bearer_required = status == 400 and json.loads(raw).get('message') == 'missing authentication credentials: required authorization bearer token in JWT format'
    assert status in (401, 403) or bearer_required, 'Unauthenticated Data API must reject the request'
    report['anonymous_data_api'] = {'status': status, 'access_denied': True, 'rls_with_real_users': 'not tested'}

    paths = ['/', '/ai-connector.html', '/ai-connector-info.html', '/ai-connector-support.html', '/ai-connector-privacy.html', '/ai-connector-terms.html', '/assets/ai-connector.css', '/assets/ai-connector-documents.css', '/assets/ai-connector.js']

    def asset(path):
        status, raw = fetch(STAGING + path)
        assert status == 200, path
        local = Path('public' + (path if path != '/' else '/index.html'))
        return {'path': path, 'status': status, 'sha256': hashlib.sha256(raw).hexdigest(), 'matches_local_source': raw == local.read_bytes() if path != '/' else None}

    with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:
        report['public_pages_and_assets'] = list(pool.map(asset, paths))
    assert all(item['matches_local_source'] for item in report['public_pages_and_assets'] if item['path'] != '/')
    report['connector_paths'] = []
    for path in ('/mcp', '/.well-known/oauth-authorization-server', '/.well-known/oauth-protected-resource/mcp'):
        status, raw = fetch(STAGING + path)
        if expected_enabled:
            assert status == (401 if path == '/mcp' else 200), path
            if path != '/mcp':
                metadata = json.loads(raw)
                assert metadata.get('issuer', metadata.get('resource')) in (STAGING, STAGING + '/mcp')
        else:
            assert status == 503 and json.loads(raw).get('error') == 'connector_not_enabled', path
        report['connector_paths'].append({'path': path, 'status': status})
    status, raw = fetch(PRODUCTION + '/mcp')
    report['production_mcp'] = {'status': status}
    report['hosted_oauth_multi_account'] = 'not run; real staging accounts and authenticated sessions unavailable'
    report['chatgpt_connection'] = 'not run'
    report['result'] = 'passed read-only preflight; connector ' + ('enabled' if expected_enabled else 'disabled')
    return report


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--output', type=Path)
    parser.add_argument('--expected-enabled', choices=('true', 'false'), default='true')
    args = parser.parse_args()
    result = run(args.expected_enabled == 'true')
    text = json.dumps(result, indent=2) + '\n'
    if args.output:
        args.output.parent.mkdir(parents=True, exist_ok=True)
        args.output.write_text(text)
    print(text)
