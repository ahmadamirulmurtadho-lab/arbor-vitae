import { generateKeyPairSync } from "node:crypto";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

if (!process.argv.includes("--generate")) {
  console.error("Usage: node scripts/setup-bg-push-vapid.mjs --generate");
  console.error("This creates a NEW VAPID key pair and writes it directly to Cloudflare secrets without printing the key values.");
  process.exit(2);
}

const subject = process.env.ACMS_VAPID_SUBJECT || "https://acms-companion-neon-preview.acmsreports.workers.dev";
const { privateKey } = generateKeyPairSync("ec", { namedCurve: "prime256v1" });
const jwk = privateKey.export({ format: "jwk" });
if (!jwk.x || !jwk.y || !jwk.d) throw new Error("VAPID JWK generation failed.");
const publicRaw = Buffer.concat([Buffer.from([4]), Buffer.from(jwk.x, "base64url"), Buffer.from(jwk.y, "base64url")]).toString("base64url");
const privateRaw = String(jwk.d);

const here = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(here, "..");
const wranglerCli = path.join(projectRoot, "node_modules", "wrangler", "bin", "wrangler.js");

function putSecret(name, value) {
  const result = spawnSync(process.execPath, [wranglerCli, "secret", "put", name], {
    cwd: projectRoot,
    input: `${value}\n`,
    encoding: "utf8",
    stdio: ["pipe", "inherit", "inherit"],
    windowsHide: true,
    shell: false,
  });

  if (result.error) {
    console.error(`Failed to launch Wrangler while setting ${name}: ${result.error.code || result.error.message}`);
    process.exit(1);
  }
  if (result.status !== 0) {
    console.error(`Failed to set ${name}; Wrangler exit code: ${result.status}.`);
    process.exit(1);
  }
}

putSecret("ACMS_VAPID_PUBLIC_KEY", publicRaw);
putSecret("ACMS_VAPID_PRIVATE_KEY", privateRaw);
putSecret("ACMS_VAPID_SUBJECT", subject);
console.log("BG-ALARM-PUSH-001 VAPID secrets configured. Key values were not printed.");
console.log("Next: npm.cmd run dry-run ; if PASS, npm.cmd run deploy");
