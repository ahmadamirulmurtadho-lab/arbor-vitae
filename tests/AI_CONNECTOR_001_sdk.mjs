import assert from 'node:assert/strict';
import { test } from 'node:test';
import http from 'node:http';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { handleConnector } from '../worker/connector/index.js';
import { fixture, grant, USER_A } from './AI_CONNECTOR_001_helpers.mjs';

test('Official MCP SDK initializes, lists tools, validates structured output, calls and closes over HTTP', async () => {
  const f = fixture();
  const handler = request => handleConnector(request, f.env, { authenticate: f.authenticate, dispatch: async () => Response.json({ ok: true, build_id: 'fixture-build' }) });
  const g = await grant(handler, USER_A, 'arbor:read learning:read learning:write finance:read finance:write');
  const server = http.createServer(async (req, res) => {
    try {
      const chunks = []; for await (const chunk of req) chunks.push(chunk);
      const response = await handler(new Request('https://arbor.test' + req.url, { method: req.method, headers: req.headers, ...(req.method === 'POST' ? { body: Buffer.concat(chunks) } : {}) }));
      res.writeHead(response.status, Object.fromEntries(response.headers)); res.end(Buffer.from(await response.arrayBuffer()));
    } catch { res.writeHead(500); res.end(); }
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const client = new Client({ name: 'arbor-interop-test', version: '1.0' });
  try {
    const transport = new StreamableHTTPClientTransport(new URL(`http://127.0.0.1:${server.address().port}/mcp`), { requestInit: { headers: { Authorization: 'Bearer ' + g.tokens.access_token } } });
    await client.connect(transport);
    assert.equal(client.getServerVersion().name, 'arbor-vitae-ai-connector');
    const listed = await client.listTools();
    assert.ok(listed.tools.some(tool => tool.name === 'arbor_finance_create_transaction'));
    for (const name of ['arbor_read_library_pages', 'arbor_get_library_outline', 'arbor_scan_library_pages', 'arbor_list_thalamus']) assert.ok(listed.tools.some(tool => tool.name === name), name);
    for (const tool of listed.tools) assert.equal(tool.inputSchema.type, 'object');
    const result = await client.callTool({ name: 'arbor_get_runtime', arguments: {} });
    assert.equal(result.structuredContent.data.build_id, 'fixture-build');
    assert.equal(result.isError, undefined);
    const invalid = await client.callTool({ name: 'arbor_set_thalamus_favorite', arguments: {} });
    assert.equal(invalid.isError, true);
  } finally { await client.close(); await new Promise(resolve => server.close(resolve)); }
});
