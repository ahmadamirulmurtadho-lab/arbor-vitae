const sourceOrigin = 'https://mahasiswa.arborvitae.workers.dev';
const publicPath = path => ['/', '/index.html', '/favicon.ico', '/manifest.webmanifest', '/robots.txt'].includes(path) || /^\/assets\/[A-Za-z0-9_./-]+$/.test(path);
export function createStagingAssets(manifest, upstreamFetch = fetch) {
  return { async fetch(request) {
    const url = new URL(request.url);
    if (!['GET', 'HEAD'].includes(request.method)) return new Response(null, { status: 405, headers: { Allow: 'GET, HEAD' } });
    const embedded = manifest[url.pathname];
    if (embedded) return new Response(request.method === 'HEAD' ? null : Uint8Array.from(atob(embedded.body), c => c.charCodeAt(0)), { headers: { 'Content-Type': embedded.type, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' } });
    if (!publicPath(url.pathname) || url.pathname.includes('..')) return new Response(null, { status: 404 });
    try {
      const response = await upstreamFetch(new Request(sourceOrigin + url.pathname, { method: request.method, redirect: 'manual', headers: { Accept: request.headers.get('Accept') || '*/*' } }));
      const headers = new Headers(response.headers);
      headers.delete('Set-Cookie');
      const policy = headers.get('Content-Security-Policy');
      if (policy) headers.set('Content-Security-Policy', policy.replaceAll('https://ep-green-term-azp31bhm.apirest.c-3.ap-southeast-1.aws.neon.tech', 'https://ep-late-silence-azd8vt48.apirest.c-3.ap-southeast-1.aws.neon.tech'));
      const location = headers.get('Location');
      if (location) {
        const target = new URL(location, sourceOrigin);
        if (target.origin !== sourceOrigin || !publicPath(target.pathname)) return new Response(null, { status: 502 });
        headers.set('Location', url.origin + target.pathname);
      }
      return new Response(response.body, { status: response.status, headers });
    } catch { return Response.json({ error: 'staging_public_assets_unavailable' }, { status: 503 }); }
  } };
}
