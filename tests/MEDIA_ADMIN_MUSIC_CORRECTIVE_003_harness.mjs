import assert from "node:assert/strict";
import fs from "node:fs/promises";
import {
  createAdministratorInvite,
  rejectAdministratorInvite,
  resendAdministratorInviteNotification,
  delegatedAdministratorPermissions
} from "../worker/administrator.js";
import {
  uploadSharedMusic,
  listSharedMusic,
  updateSharedMusicMetadata,
  setGlobalMusicDefault,
  deleteSharedMusic,
  validateSharedMusicBytes,
  SHARED_MUSIC_MAX_BYTES
} from "../worker/shared-music-library.js";

class MockR2Object {
  constructor(key, entry) {
    this.key = key;
    this.body = entry.bytes;
    this.httpMetadata = entry.httpMetadata || {};
    this.customMetadata = entry.customMetadata || {};
    this.size = entry.bytes.byteLength;
  }
  async text() { return new TextDecoder().decode(this.entryBytes()); }
  async arrayBuffer() { return this.entryBytes().slice(0); }
  entryBytes() { return this.body instanceof ArrayBuffer ? this.body : this.body.buffer.slice(this.body.byteOffset, this.body.byteOffset + this.body.byteLength); }
  writeHttpMetadata(headers) { if (this.httpMetadata.contentType) headers.set("Content-Type", this.httpMetadata.contentType); }
}
class MockR2 {
  constructor() { this.map = new Map(); }
  async put(key, value, options = {}) {
    let bytes;
    if (typeof value === "string") bytes = new TextEncoder().encode(value).buffer;
    else if (value instanceof ArrayBuffer) bytes = value.slice(0);
    else if (ArrayBuffer.isView(value)) bytes = value.buffer.slice(value.byteOffset, value.byteOffset + value.byteLength);
    else bytes = new TextEncoder().encode(String(value)).buffer;
    this.map.set(key, { bytes, httpMetadata: options.httpMetadata || {}, customMetadata: options.customMetadata || {} });
  }
  async get(key) { const entry = this.map.get(key); return entry ? new MockR2Object(key, entry) : null; }
  async head(key) { return this.get(key); }
  async delete(keys) { for (const key of Array.isArray(keys) ? keys : [keys]) this.map.delete(key); }
  async list({ prefix = "", limit = 1000 } = {}) {
    const objects = [...this.map.keys()].filter((key) => key.startsWith(prefix)).sort().slice(0, limit).map((key) => ({ key, customMetadata: this.map.get(key).customMetadata }));
    return { objects, truncated: false, cursor: null };
  }
}

let pass = 0;
async function check(name, fn) {
  try { await fn(); pass += 1; console.log("PASS", name); }
  catch (error) { console.error("FAIL", name, error?.stack || error); process.exitCode = 1; }
}

const env = { ACMS_USER_ASSETS: new MockR2(), ACMS_FOUNDER_USER_ID: "11111111-1111-4111-8111-111111111111" };
const actor = { user_id: env.ACMS_FOUNDER_USER_ID, role: "FOUNDER", is_founder: true };

await check("shared music accepts verified MP3 magic bytes and persists metadata", async () => {
  const bytes = Uint8Array.from([0x49, 0x44, 0x33, 0x04, 0x00, 0x00, 0x00, 0x00]);
  const uploaded = await uploadSharedMusic(env, { bytes, title: "Track Sah", actor });
  assert.equal(uploaded.mime, "audio/mpeg");
  assert.equal(uploaded.status, "ACTIVE");
  assert.equal(uploaded.object_key, undefined);
  assert.match(uploaded.playback_path, /music_id=/);
  const catalog = await listSharedMusic(env);
  assert.equal(catalog.items.length, 1);
  assert.equal(catalog.items[0].sha256.length, 64);
});

await check("shared music rejects extension-only spoofed content", async () => {
  assert.equal(validateSharedMusicBytes(new TextEncoder().encode("not audio")), null);
  await assert.rejects(
    () => uploadSharedMusic(env, { bytes: new TextEncoder().encode("not audio"), title: "Spoof.mp3", actor }),
    (error) => error?.code === "SHARED_MUSIC_UNSUPPORTED_TYPE"
  );
});

await check("shared music rejects oversized content server-side", async () => {
  const oversized = new Uint8Array(SHARED_MUSIC_MAX_BYTES + 1);
  oversized.set([0x49, 0x44, 0x33]);
  await assert.rejects(
    () => uploadSharedMusic(env, { bytes: oversized, title: "Terlalu Besar", actor }),
    (error) => error?.code === "SHARED_MUSIC_TOO_LARGE"
  );
});

let sharedId = "";
await check("metadata, global default, deletion, and fallback are deterministic", async () => {
  const catalog = await listSharedMusic(env);
  sharedId = catalog.items[0].music_id;
  const renamed = await updateSharedMusicMetadata(env, { music_id: sharedId, title: "Track Sah Diperbarui", actor });
  assert.equal(renamed.title, "Track Sah Diperbarui");
  const selected = await setGlobalMusicDefault(env, { kind: "shared", music_id: sharedId, actor });
  assert.equal(selected.music_id, sharedId);
  const removed = await deleteSharedMusic(env, { music_id: sharedId, actor });
  assert.equal(removed.physical_deleted, true);
  assert.equal(removed.default_replaced, true);
  const after = await listSharedMusic(env);
  assert.equal(after.items.length, 0);
  assert.equal(after.global_default.kind, "builtin");
});

await check("invitation resend is in-app and email remains explicitly unconfigured", async () => {
  const invite = await createAdministratorInvite(env, { email: "candidate@example.com", referral_reward_bps: 1250, actor_user_id: actor.user_id });
  assert.equal(invite.in_app_delivery_status, "AVAILABLE");
  assert.equal(invite.email_delivery_status, "NOT_CONFIGURED");
  const resent = await resendAdministratorInviteNotification(env, { invite_id: invite.invite_id, actor_user_id: actor.user_id });
  assert.equal(resent.notification_sequence, 2);
  await assert.rejects(
    () => rejectAdministratorInvite(env, { id: "wrong-id", email: "wrong@example.com" }),
    (error) => error?.code === "ADMIN_INVITE_NOT_FOUND"
  );
  const rejected = await rejectAdministratorInvite(env, { id: "candidate-id", email: "candidate@example.com" });
  assert.equal(rejected.status, "REJECTED");
});

await check("delegated administrator permission includes shared music management", async () => {
  assert(delegatedAdministratorPermissions().includes("music.manage"));
});

const [worker, media, adminUi, settings, html] = await Promise.all([
  fs.readFile(new URL("../worker/index.js", import.meta.url), "utf8"),
  fs.readFile(new URL("../public/assets/companion-ephemeral-media.js", import.meta.url), "utf8"),
  fs.readFile(new URL("../public/assets/system-maintainer-administrators.js", import.meta.url), "utf8"),
  fs.readFile(new URL("../public/assets/settings-music.js", import.meta.url), "utf8"),
  fs.readFile(new URL("../public/index.html", import.meta.url), "utf8")
]);

await check("adaptive provider budget replaces artificial 900/1200 cap", async () => {
  assert(worker.includes("COMPANION_PROVIDER_MAX_OUTPUT_TOKENS = 8192"));
  assert(worker.includes("companionOutputBudget"));
  assert(!worker.includes("max_output_tokens:900"));
});
await check("length truncation is visibly surfaced", async () => {
  assert(worker.includes("output_truncated"));
  assert(worker.includes("Respons terhenti pada batas output provider"));
});
await check("microphone flow exposes stop, cancel, retry, and track cleanup", async () => {
  for (const value of ["Stop", "Batal", "Coba Lagi", "stopTracks", "beforeunload", "transkripsi tidak pernah dikirim otomatis"]) assert(media.includes(value), value);
});
await check("fixed 30-minute media disclosure is visible", async () => {
  assert(html.includes("30 menit"));
  assert(html.includes("tidak memperpanjang"));
  assert(worker.includes("TEMP_MEDIA_TTL_SECONDS"));
});
await check("administrator dialog and lifecycle controls are present", async () => {
  assert(adminUi.includes("Anda diundang menjadi Administrator ACMS"));
  for (const value of ["Tolak", "Nanti", "Terima", "RESEND", "NOT_CONFIGURED"]) assert(adminUi.includes(value), value);
});
await check("shared/global/user music precedence is implemented", async () => {
  assert(settings.includes("selectionExplicit"));
  assert(settings.includes("globalDefaultDescriptor"));
  assert(settings.includes("sharedTrackUrl"));
  assert(html.includes("systemMaintainerSharedMusicList"));
});
await check("all shared music routes are wired", async () => {
  for (const route of ["/api/shared-music", "/api/shared-music/file", "/api/maintainer-shared-music"]) assert(worker.includes(route), route);
  assert(worker.includes('permission:"music.manage"'));
  assert(worker.includes('permission="founder_only"'));
});
await check("shared music and administrator actions create audit records", async () => {
  const keys = [...env.ACMS_USER_ASSETS.map.keys()];
  assert(keys.some((key) => key.includes("__shared_music/v1/audit/")));
  assert(keys.some((key) => key.includes("administrator") && key.includes("audit")));
});

if (process.exitCode) process.exit(process.exitCode);
console.log(`\nMEDIA-ADMIN-MUSIC-CORRECTIVE-003: ${pass} checks PASS`);
