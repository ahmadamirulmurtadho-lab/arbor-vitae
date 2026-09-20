$ErrorActionPreference = 'Stop'

function Read-PlainSecret([string]$Prompt) {
  $secure = Read-Host $Prompt -AsSecureString
  $bstr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
  try { return [Runtime.InteropServices.Marshal]::PtrToStringBSTR($bstr) }
  finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr) }
}

if (-not (Get-Command npx -ErrorAction SilentlyContinue)) { throw 'npx tidak ditemukan.' }
if (-not (Test-Path '.\wrangler.jsonc')) { throw 'Jalankan script dari root folder M4A.' }

Write-Host 'Secret tidak akan ditulis ke file oleh script ini.' -ForegroundColor Yellow

$supabaseSecret = Read-PlainSecret 'Masukkan ACMS_SUPABASE_SECRET_KEY (server-only)'
try {
  $supabaseSecret | npx wrangler secret put ACMS_SUPABASE_SECRET_KEY
} finally {
  $supabaseSecret = $null
}

$neonRecoveryUrl = Read-PlainSecret 'Masukkan full Neon URL untuk role acms_recovery_bridge_login'
try {
  $neonRecoveryUrl | npx wrangler secret put ACMS_NEON_RECOVERY_DATABASE_URL
} finally {
  $neonRecoveryUrl = $null
}

$founderUserId = Read-PlainSecret 'Masukkan Supabase Auth User UUID Founder untuk ACMS_FOUNDER_USER_ID'
try {
  $founderUserId | npx wrangler secret put ACMS_FOUNDER_USER_ID
} finally {
  $founderUserId = $null
}

[GC]::Collect()
Write-Host 'M4A Worker secrets selesai dipasang. Jangan kirim nilainya ke chat.' -ForegroundColor Green
