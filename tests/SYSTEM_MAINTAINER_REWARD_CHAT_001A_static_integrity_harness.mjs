import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const read=file=>fs.readFileSync(file,"utf8"),html=read("public/index.html"),worker=read("worker/index.js"),payout=read("worker/reward-payout.js"),app=read("public/assets/app.js"),maintainer=read("public/assets/ai-maintainer-companion-map.js"),reward=read("public/assets/hcms-reward.js"),adminChat=read("public/assets/system-maintainer-admin-chat.js");
let pass=0;const check=(condition,label)=>{assert.ok(condition,label);pass++;};

check((html.match(/id="systemMaintainer[^\"]*Password"/g)||[]).length===1,"only one System Maintainer password field remains");
check(html.includes('id="systemMaintainerUnlockPanel"')&&html.includes('id="systemMaintainerUnlockPassword"'),"central one-password unlock panel is present");
check(app.includes('let maintainerUnlockToken=""')&&app.includes('X-ACMS-Maintainer-Unlock'),"unlock token is a module-memory header credential");
check(!/localStorage\.setItem\([^\n]*maintainerUnlock|sessionStorage\.setItem\([^\n]*maintainerUnlock/i.test(app),"unlock token is not written to browser storage");
check(app.includes('maintainerUnlockToken=""')&&app.includes('performTrueLogout'),"logout clears the in-memory unlock");
check(worker.includes('session_id:sessionId')&&worker.includes('String(record?.session_id||"")===sessionId'),"unlock is bound to exact Supabase session_id");
check(worker.includes('token_hash:tokenHash')&&!worker.includes('unlock_token:unlockToken,session_id'),"server record owns only the unlock hash, not raw token");
check(!/ACC (?:PAYMENT|REWARD|REFERRAL|MAINTENANCE|RESET TELEMETRY)/.test(worker+html),"repeated Founder ACC phrases are removed");
check(maintainer.includes('unlockSystemMaintainer')&&maintainer.includes('setAuthorizedView(true,unlocked)'),"Maintainer content opens only after central unlock");

check(html.includes('id="hcmsRewardPayoutProvider"'),"user can manually type bank or e-wallet provider");
check(payout.includes('normalizePayoutProviderName')&&payout.includes('provider_name: providerName'),"provider identity is server-normalized and canonicalized");
check(reward.includes('provider_name: String($("hcmsRewardPayoutProvider")'),"payout request sends exact typed provider");
check(payout.includes('{ etagMatches: stored.etag }')&&payout.includes('{ etagDoesNotMatch: "*" }'),"R2 conditional writes use native R2Conditional fields");
check(!payout.includes('new Headers()'),"payout conditional write does not build HTTP conditional Headers");

for(const id of ["hcmsRewardAdminChatForm","hcmsRewardAdminChatTopic","hcmsRewardAdminChatReference","hcmsRewardAdminChatMessage","hcmsRewardAdminChatMessages"])check(html.includes(`id="${id}"`),`${id} is present`);
check(worker.includes('new Set(["AMI","ACMS_REWARD"])'),"server separates Ami and ACMS Reward channels");
check(worker.includes('new Set(["REWARD","PAYOUT","REFERRAL_BONUS","OTHER"])'),"server allowlists Reward support topics");
check(worker.includes('if(channel!=="AMI")return fail')&&worker.includes('Data Wellness hanya dapat dibagikan melalui Chat Ami'),"Reward chat cannot attach wellness data");
check(reward.includes('textContent = String(item.body || "")')&&!reward.includes('innerHTML'),"Reward messages render with textContent and no HTML injection");
check(!adminChat.includes('window.confirm')&&!adminChat.includes('confirm_clear')&&!worker.includes('confirm_clear'),"Maintainer chat cleanup uses the one-password unlock without another confirmation box");
check(worker.includes('unread_for_administrator')&&worker.includes('MARK_READ'),"Administrator inbox exposes and updates unread state");

for(const id of ["hcmsRewardPackageActive","hcmsRewardRemainingActive","hcmsRewardActiveBonus","hcmsRewardConversionForm","hcmsRewardConversionAmount","hcmsRewardConversionHistory","hcmsRewardAdminChatCard","loadSystemMaintainerRewardConversionsButton","systemMaintainerRewardConversionList"])check(html.includes(`id="${id}"`),`${id} is present`);
check(html.includes('<details class="hcms-reward-admin-chat"')&&html.indexOf('id="hcmsRewardAdminChatMessages"')<html.indexOf('id="hcmsRewardAdminChatForm"'),"Reward Administrator chat is a collapsible card with history above composer");
check(payout.includes('conversions')&&payout.includes('totals.committed_idr'),"payout and access conversion share one authoritative available-balance ledger");
check(reward.includes('amount > available')&&reward.includes('Nominal konversi melebihi reward tersedia'),"client rejects payout/conversion values above the displayed available reward");

const ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(match=>match[1]),duplicates=[...new Set(ids.filter((id,index)=>ids.indexOf(id)!==index))];check(duplicates.length===0,`duplicate DOM IDs absent: ${duplicates.join(",")}`);
const refs=[...html.matchAll(/<(?:script|link|img|source)\b[^>]*\b(?:src|href)="([^"]+)"/gi)].map(match=>match[1].split(/[?#]/)[0]).filter(value=>value&&!/^(?:https?:|data:|#)/i.test(value));const missing=refs.filter(value=>!fs.existsSync(path.resolve("public",value.replace(/^\.\//,""))));check(missing.length===0,`HTML/static references exist: ${missing.join(",")}`);

console.log(`SYSTEM-MAINTAINER-REWARD-CHAT-001A static ${pass}/${pass} PASS`);
