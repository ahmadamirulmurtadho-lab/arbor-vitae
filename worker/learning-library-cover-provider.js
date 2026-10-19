const failure = (code, status = 503, detail = {}) => Object.assign(new Error(code), { code, status, ...detail });
const wait = milliseconds => new Promise(resolve => setTimeout(resolve, milliseconds));

export async function coverProviderJson(env, url, { fetchFn = fetch, sleep = wait, timeoutMs = 7000,provider='google_books' } = {}) {
  if(!['google_books','open_library'].includes(provider))throw failure('PROVIDER_UNAVAILABLE');
  const circuitKey='__learning/library/cover-provider/'+provider+'.json';
  const bucket = env.ACMS_USER_ASSETS;
  let record, state;
  try { record = await bucket.get(circuitKey); state = record ? JSON.parse(await record.text()) : {}; }
  catch { throw failure('COVER_STORAGE_FAILED'); }
  if (state.open_until > Date.now()) throw failure('PROVIDER_UNAVAILABLE', 503, { retry_after_ms: state.open_until - Date.now(), diagnostic: 'circuit_open' });
  let last;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const response = await fetchFn(String(url), { redirect: 'error', signal: AbortSignal.timeout(timeoutMs), headers: { Accept: 'application/json' } });
      if (!response.ok) {
        const retryAfter=Math.max(1000,Math.min(3600000,(Number(response.headers.get('Retry-After'))||60)*1000));
        await response.body?.cancel();
        throw failure('PROVIDER_UNAVAILABLE', 503, { provider_status: response.status, retryable: response.status >= 500,...(response.status===429?{retry_after_ms:retryAfter,diagnostic:'rate_limited'}:{}) });
      }
      if (!/^application\/json(?:;|$)/i.test(response.headers.get('Content-Type') || '')) { await response.body?.cancel(); throw failure('PROVIDER_UNAVAILABLE', 503, { diagnostic: 'invalid_content_type', retryable: false }); }
      const reader = response.body?.getReader(), chunks = []; let size = 0;
      if (!reader) throw failure('PROVIDER_UNAVAILABLE');
      try { for (;;) { const part = await reader.read(); if (part.done) break; size += part.value.length; if (size > 256 * 1024) throw failure('PROVIDER_UNAVAILABLE', 503, { diagnostic: 'response_size_limit', retryable: false }); chunks.push(part.value); } }
      finally { await reader.cancel().catch(() => {}); }
      const bytes = new Uint8Array(size); let offset = 0; for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length; }
      let data; try { data = JSON.parse(new TextDecoder().decode(bytes)); } catch { throw failure('PROVIDER_UNAVAILABLE', 503, { diagnostic: 'invalid_json', retryable: false }); }
      if (!data || typeof data !== 'object' || data.error || data.items !== undefined && !Array.isArray(data.items)) throw failure('PROVIDER_UNAVAILABLE', 503, { diagnostic: 'invalid_response', retryable: false });
      await bucket.put(circuitKey, JSON.stringify({ failures: 0, open_until: 0 }), { onlyIf: record ? { etagMatches: record.etag } : { etagDoesNotMatch: '*' }, httpMetadata: { contentType: 'application/json', cacheControl: 'private, no-store' } });
      return data;
    } catch (error) {
      last = /^(?:PROVIDER_|COVER_STORAGE_FAILED$)/.test(String(error.code||'')) ? error : failure(error.name === 'TimeoutError' || error.name === 'AbortError'||/TIMED?OUT|TIMEOUT/.test(String(error.code||'')) ? 'PROVIDER_TIMEOUT' : 'PROVIDER_UNAVAILABLE', 503, { diagnostic: error.name === 'SyntaxError' ? 'invalid_json' : 'network_or_timeout' });
      if (last.retryable === false) break;
      if (attempt < 2) await sleep((provider==='open_library'?1000:200) * 2 ** attempt);
    }
  }
  try {
    const current = await bucket.get(circuitKey), previous = current ? JSON.parse(await current.text()) : {};
    const failures = (previous.failures || 0) + 1;
    await bucket.put(circuitKey, JSON.stringify({ failures, open_until: last.provider_status===429?Date.now()+last.retry_after_ms:failures >= 3 ? Date.now() + 60000 : 0, code: last.code }), { onlyIf: current ? { etagMatches: current.etag } : { etagDoesNotMatch: '*' }, httpMetadata: { contentType: 'application/json', cacheControl: 'private, no-store' } });
  } catch { /* Provider diagnostics remain useful when circuit storage is unavailable. */ }
  throw last;
}
