import fs from "node:fs";
import assert from "node:assert/strict";

const workflow = fs.readFileSync(".github/workflows/arbor-vitae-ci-cd.yml","utf8");

const checks = [];
const check = (name, fn) => { fn(); checks.push(name); };

check("workflow runs on PR to main", () => assert.match(workflow,/pull_request:[\s\S]*branches:[\s\S]*- main/));
check("workflow runs on push to main", () => assert.match(workflow,/push:[\s\S]*branches:[\s\S]*- main/));
check("manual dispatch remains available", () => assert.match(workflow,/workflow_dispatch:/));
check("deploy requires QA", () => assert.match(workflow,/deploy-production:[\s\S]*needs:[\s\S]*- qa/));
check("deploy is restricted to main", () => assert.match(workflow,/github\.ref == 'refs\/heads\/main'/));
check("Cloudflare token comes from GitHub secret", () => assert.match(workflow,/secrets\.CLOUDFLARE_API_TOKEN/));
check("Cloudflare account comes from GitHub secret", () => assert.match(workflow,/secrets\.CLOUDFLARE_ACCOUNT_ID/));
check("uses official Wrangler action v4", () => assert.match(workflow,/cloudflare\/wrangler-action@v4/));
check("Finance Planning regression is gated", () => assert.match(workflow,/FINANCE_PLANNING_001_harness\.mjs/));
check("Learning 011 regression is gated", () => assert.match(workflow,/ARBOR_VITAE_LEARNING_EXPERIENCE_011_harness\.mjs/));
check("Auth registration regression is gated", () => assert.match(workflow,/ARBOR_VITAE_ACCOUNT_REGISTRATION_010_harness\.mjs/));
check("Wrangler dry-run precedes deploy job", () => {
  assert.ok(workflow.indexOf("Wrangler production dry-run") < workflow.indexOf("Deploy Worker with Wrangler"));
});
check("production smoke test exists", () => assert.match(workflow,/Production smoke test/));
check("cover picker smoke version matches the shipped HTML", () => {
  const html = fs.readFileSync("public/index.html", "utf8");
  const asset = html.match(/arbor-library-cover-picker\.js\?v=[\w-]+/)?.[0];
  assert.ok(asset, "cover picker script remains present");
  const smoke = workflow.slice(workflow.indexOf("- name: Production smoke test"));
  assert.ok(smoke.includes(`grep -q '${asset}'`), "smoke checks the actual shipped version");
  assert.ok(smoke.includes(`assets/${asset}`), "smoke fetches the actual shipped version");
});
check("Reader and offline smoke versions match the shipped HTML", () => {
  const html = fs.readFileSync("public/index.html", "utf8");
  const smoke = workflow.slice(workflow.indexOf("- name: Production smoke test"));
  for (const pattern of [/arbor-document-reader\.css\?[^"']+/, /arbor-document-reader\.js\?[^"']+/, /arbor-library-offline\.js\?[^"']+/]) {
    const asset = html.match(pattern)?.[0];
    assert.ok(asset, "Reader/offline asset remains present");
    assert.ok(smoke.includes(`grep -q '${asset}'`), "smoke asserts the exact shipped cache version");
    assert.ok(smoke.includes(`assets/${asset.replaceAll('&amp;', '&')}`), "smoke fetches the exact shipped cache version");
  }
});
check("secret-like tracked files are blocked", () => assert.match(workflow,/Secret-file guard/));
check("oversized files are blocked", () => {
  assert.match(workflow,/Oversized tracked-file guard/);
  assert.match(workflow,/if \[ "\$size" -gt 99614720 \]; then/);
  assert.match(workflow,/Tracked files larger than 95 MB detected/);
});

console.log(`GITHUB_CICD_001_HARNESS_PASS ${checks.length}/${checks.length}`);
for (const name of checks) console.log(`PASS: ${name}`);
