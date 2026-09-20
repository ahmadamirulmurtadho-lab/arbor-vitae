export const AMI_CHAT_INDEX_VERSION="ami-chat-index-001";
const TABLE="acms_internal.ami_chat_index";

function cleanUrl(value){
  const raw=String(value||"").trim();if(!raw)return "";
  try{const u=new URL(raw);if(!["postgres:","postgresql:"].includes(u.protocol))return "";if(!String(u.hostname||"").endsWith(".neon.tech"))return "";if(!u.pathname||u.pathname==="/")return "";return raw;}catch{return "";}
}
function isoOrNull(value){const t=Date.parse(String(value||""));return Number.isFinite(t)?new Date(t).toISOString():null;}
export function amiChatIndexConfigured(env){return Boolean(cleanUrl(env?.ACMS_AMI_CHAT_DATABASE_URL));}
export async function upsertAmiChatIndex(env,state){
  const databaseUrl=cleanUrl(env?.ACMS_AMI_CHAT_DATABASE_URL);if(!databaseUrl)return Object.freeze({configured:false,updated:false});
  const userId=String(state?.user_id||"").trim();if(!userId)return Object.freeze({configured:true,updated:false,error:"INVALID_USER_ID"});
  try{
    const { neon }=await import("@neondatabase/serverless");
    const sql=neon(databaseUrl,{arrayMode:false,fullResults:false});
    await sql.query(`INSERT INTO ${TABLE} (user_id,message_count,first_message_at,last_message_at,retention_started_at,next_retention_at,last_retention_at,last_retention_deleted,subscription_valid_until,purge_due_at,last_purge_at,updated_at)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,now())
      ON CONFLICT (user_id) DO UPDATE SET
        message_count=EXCLUDED.message_count,
        first_message_at=EXCLUDED.first_message_at,
        last_message_at=EXCLUDED.last_message_at,
        retention_started_at=EXCLUDED.retention_started_at,
        next_retention_at=EXCLUDED.next_retention_at,
        last_retention_at=EXCLUDED.last_retention_at,
        last_retention_deleted=EXCLUDED.last_retention_deleted,
        subscription_valid_until=EXCLUDED.subscription_valid_until,
        purge_due_at=EXCLUDED.purge_due_at,
        last_purge_at=EXCLUDED.last_purge_at,
        updated_at=now()`,[
      userId,Math.max(0,Number(state?.message_count||0)||0),isoOrNull(state?.first_message_at),isoOrNull(state?.last_message_at),isoOrNull(state?.retention_started_at),isoOrNull(state?.next_retention_at),isoOrNull(state?.last_retention_at),Math.max(0,Number(state?.last_retention_deleted||0)||0),isoOrNull(state?.subscription_valid_until),isoOrNull(state?.purge_due_at),isoOrNull(state?.last_purge_at)
    ]);
    return Object.freeze({configured:true,updated:true});
  }catch(error){return Object.freeze({configured:true,updated:false,error:String(error?.message||error).slice(0,160)});}
}
