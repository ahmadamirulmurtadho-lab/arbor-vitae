#!/usr/bin/env python3
"""Read-only production checks plus anonymous DCR/denial; no account grant or business mutation."""
import argparse
import hashlib
import http.cookiejar
import json
import os
from pathlib import Path
import urllib.error
import urllib.parse
import urllib.request

BASE = 'https://mahasiswa.arborvitae.workers.dev'


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--output', default='qa-local/production-resume/expanded-report.json')
    options = parser.parse_args()
    root = 'https://api.cloudflare.com/client/v4/accounts/' + os.environ['CLOUDFLARE_ACCOUNT_ID'] + '/workers/scripts/mahasiswa/'
    headers = {'Authorization': 'Bearer ' + os.environ['CLOUDFLARE_API_TOKEN']}

    def api(path):
        request = urllib.request.Request(root + path, headers=headers)
        with urllib.request.urlopen(request, timeout=20) as response:
            return json.load(response)['result']

    settings = api('settings')
    bindings = {item['name']: item for item in settings['bindings']}
    baseline = Path('qa-local/production-resume/settings.json')
    if baseline.exists():
        before = json.loads(baseline.read_text())['result']['bindings']
        assert all(bindings[item['name']] == item for item in before), 'Original binding changed'
    assert bindings['ACMS_BG_REMINDER']['namespace_id'] == 'a7f78b0ce37242b4b77cd9c9236873ac'
    assert bindings['AV_CONNECTOR_STORE']['namespace_id'] == 'c02f9d7c2fc3489794d340921132885a'
    assert bindings['AV_CONNECTOR_ENABLED']['text'] == 'true'
    assert bindings['AV_CONNECTOR_ORIGIN']['text'] == BASE
    assert bindings['AV_CONNECTOR_SESSION_KEY']['type'] == 'secret_text'
    expected_buckets = {'acms-user-assets-production', 'acms-ami-conversation-vault', 'acms-system-provider-vault'}
    assert {item['bucket_name'] for item in settings['bindings'] if item['type'] == 'r2_bucket'} == expected_buckets
    deployment = api('deployments')['deployments'][0]
    assert {item['cron'] for item in api('schedules')['schedules']} == {'* * * * *', '17 2 * * *', '23 * * * *'}
    opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()), NoRedirect())

    def fetch(path, body=None, extra=None):
        request = urllib.request.Request(BASE + path, data=json.dumps(body).encode() if body is not None else None, headers={'User-Agent': 'ArborVitaeValidation/1.0', **(extra or {})})
        try:
            response = opener.open(request, timeout=20)
        except urllib.error.HTTPError as error:
            response = error
        raw = response.read(2 * 1024 * 1024 + 1)
        assert len(raw) <= 2 * 1024 * 1024
        return response, raw

    checks = {}
    for path in ('/', '/api/version', '/assets/app.js', '/assets/ai-connector.js', '/assets/ai-connector-login.js', '/assets/finance-sync.js', '/assets/finance-server-domain.js', '/assets/ai-connector.css', '/assets/ai-connector-device.js', '/assets/ai-connector-finance-contract.js', '/ai-connector.html', '/config.js', '/mcp', '/.well-known/oauth-authorization-server', '/.well-known/oauth-protected-resource/mcp'):
        response, raw = fetch(path)
        if response.status in (301, 302, 307, 308):
            target = urllib.parse.urljoin(BASE + path, response.headers['Location'])
            parsed = urllib.parse.urlparse(target)
            assert parsed.scheme + '://' + parsed.netloc == BASE and path.endswith('.html'), 'Unexpected health redirect'
            response, raw = fetch(parsed.path + ('?' + parsed.query if parsed.query else ''))
        checks[path] = response.status
        print(path, response.status, flush=True)
        assert response.status == (401 if path == '/mcp' else 200), path
        if path == '/mcp':
            assert BASE + '/.well-known/oauth-protected-resource/mcp' in response.headers.get('WWW-Authenticate', '')
        if path.startswith('/.well-known'):
            data = json.loads(raw)
            assert data.get('issuer', data.get('resource')) in (BASE, BASE + '/mcp')
            assert {'learning:admin', 'finance:write'} <= set(data['scopes_supported'])
        if path.startswith('/assets/'):
            assert hashlib.sha256(raw.replace(b'\r\n', b'\n')).digest() == hashlib.sha256(Path('public' + path).read_bytes().replace(b'\r\n', b'\n')).digest(), path + ' differs from checkout'
    response, raw = fetch('/oauth/register', {'client_name': 'Arbor production OAuth denial verification', 'redirect_uris': [BASE + '/ai-connector.html'], 'token_endpoint_auth_method': 'none'}, {'Content-Type': 'application/json'})
    assert response.status == 201
    client = json.loads(raw)
    parameters = {'client_id': client['client_id'], 'redirect_uri': client['redirect_uris'][0], 'response_type': 'code', 'resource': BASE + '/mcp', 'scope': 'arbor:read learning:admin finance:read finance:write', 'state': 'production-smoke-state-20261016', 'code_challenge': 'a' * 43, 'code_challenge_method': 'S256'}
    response, _ = fetch('/oauth/authorize?' + urllib.parse.urlencode(parameters))
    assert response.status == 303
    pending = urllib.parse.parse_qs(urllib.parse.urlparse(response.headers['Location']).query)['pending'][0]
    origin = {'Content-Type': 'application/json', 'Origin': BASE}
    response, _ = fetch('/oauth/pending', {'id': pending}, origin)
    assert response.status == 200
    response, raw = fetch('/oauth/approve', {'id': pending, 'approved': False}, origin)
    assert response.status == 200
    redirect = urllib.parse.parse_qs(urllib.parse.urlparse(json.loads(raw)['redirect']).query)
    assert redirect['error'] == ['access_denied'] and redirect['iss'] == [BASE] and redirect['state'] == [parameters['state']] and 'code' not in redirect
    report = {'worker': 'mahasiswa', 'deployment_id': deployment['id'], 'versions': deployment['versions'], 'enabled': True, 'original_binding_snapshot_compared': baseline.exists(), 'reminder_namespace': bindings['ACMS_BG_REMINDER']['namespace_id'], 'connector_namespace': bindings['AV_CONNECTOR_STORE']['namespace_id'], 'cron_preserved': True, 'https': checks, 'dcr': 201, 'anonymous_oauth': 'pending/denial passed; issuer/state bound; no grant issued', 'real_account_oauth': 'not_tested', 'chatgpt_connection': 'not_created'}
    output = Path(options.output)
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_text(json.dumps(report, indent=2) + '\n')
    print('PASS metadata, DCR, anonymous denial, assets and binding preservation; real-account OAuth not tested')


if __name__ == '__main__':
    main()
