import assert from "node:assert/strict";
import worker from "../worker/index.js";

const env = {
  ASSETS: { fetch: async () => new Response("asset") },
  ACMS_USER_ASSETS: { get: async () => null, put: async () => {}, delete: async () => {} }
};

async function call({ method = "POST", origin = "https://example.test" } = {}) {
  const headers = origin ? { Origin: origin, "X-ACMS-Refresh": "hard" } : { "X-ACMS-Refresh": "hard" };
  return worker.fetch(new Request("https://example.test/api/app-hard-refresh", { method, headers }), env);
}

const ok = await call();
assert.equal(ok.status, 204);
assert.equal(ok.headers.get("X-ACMS-Refresh"), "hard");
const clear = ok.headers.get("Clear-Site-Data") || "";
assert.match(clear, /"cache"/);
assert.doesNotMatch(clear, /"cookies"|"storage"/i);
assert.match(ok.headers.get("Cache-Control") || "", /no-store/i);

const wrongMethod = await call({ method: "GET" });
assert.equal(wrongMethod.status, 405);

const crossOrigin = await call({ origin: "https://evil.example" });
assert.equal(crossOrigin.status, 403);

console.log(JSON.stringify({
  ok: true,
  hard_refresh_runtime_tests: 3,
  cache_only: true,
  storage_preserved_by_server_contract: true,
  cross_origin_blocked: true
}, null, 2));
