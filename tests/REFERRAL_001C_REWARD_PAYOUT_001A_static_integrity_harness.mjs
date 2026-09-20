import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

let assertions = 0;
const ok = (condition, message) => { assert.ok(condition, message); assertions += 1; };
const html = fs.readFileSync("public/index.html", "utf8");
const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map(match => match[1]);
const duplicateIds = [...new Set(ids.filter((id, index) => ids.indexOf(id) !== index))];
ok(duplicateIds.length === 0, `duplicate DOM IDs absent: ${duplicateIds.join(", ")}`);

const references = [...html.matchAll(/<(?:script|link|img|source)\b[^>]*\b(?:src|href)="([^"]+)"/gi)]
  .map(match => match[1].split(/[?#]/)[0])
  .filter(value => value && !/^(?:https?:|data:|#)/i.test(value));
const missingReferences = references.filter(value => !fs.existsSync(path.resolve("public", value.replace(/^\.\//, ""))));
ok(missingReferences.length === 0, `HTML/static references exist: ${missingReferences.join(", ")}`);

for (const file of fs.readdirSync("worker", { recursive: true }).filter(name => String(name).endsWith(".js"))) {
  const absolute = path.resolve("worker", String(file)), source = fs.readFileSync(absolute, "utf8");
  const imports = [...source.matchAll(/\bfrom\s+["'](\.[^"']+)["']/g)].map(match => match[1]);
  for (const specifier of imports) ok(fs.existsSync(path.resolve(path.dirname(absolute), specifier)), `worker import exists: ${file} -> ${specifier}`);
}

ok(!/href\s*=\s*["']\s*javascript:/i.test(html), "HTML has no javascript URL");
ok(!/src\s*=\s*["']\s*data:text\/html/i.test(html), "HTML has no data HTML source");
ok(html.includes('rel="noopener noreferrer"') || fs.readFileSync("public/assets/reward-payout-maintainer.js", "utf8").includes('"noopener,noreferrer"'), "new-tab payout proof uses noopener/noreferrer");
ok((html.match(/⭐ ACMS Reward/g) || []).length === 1, "ACMS Reward displays exactly one star");
ok(html.includes('system-maintainer-payment.js?v=pay-retention-001d-referral-001c-payment-actual'), "payment UI has combined cache marker");
ok(html.includes('reward-payout-maintainer.js?v=reward-payout-001b'), "payout Administrator UI script is referenced");
ok(html.includes('id="hcmsRewardPayoutProvider"'), "payout form includes manually typed bank or e-wallet provider");
ok(fs.readFileSync("public/assets/hcms-reward.js", "utf8").includes("replaceChildren"), "user payout history uses DOM rendering");
ok(!fs.readFileSync("public/assets/reward-payout-maintainer.js", "utf8").includes("innerHTML"), "Administrator payout UI does not inject HTML");

console.log(`REFERRAL-001C + REWARD-PAYOUT-001A static integrity PASS — ${assertions} assertions`);
