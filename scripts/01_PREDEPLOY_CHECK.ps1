$ErrorActionPreference = 'Stop'
Write-Host 'ACMS M4A pre-deploy check' -ForegroundColor Cyan
Write-Host ('Folder: ' + (Get-Location))

foreach ($cmd in @('node','npm','npx')) {
  if (-not (Get-Command $cmd -ErrorAction SilentlyContinue)) {
    throw "$cmd tidak ditemukan. Install Node.js LTS terlebih dahulu."
  }
}

if (-not (Test-Path '.\wrangler.jsonc')) { throw 'wrangler.jsonc tidak ditemukan. Jalankan dari root folder hasil extract.' }
if (-not (Test-Path '.\worker\index.js')) { throw 'worker/index.js tidak ditemukan.' }
if (-not (Test-Path '.\public\index.html')) { throw 'public/index.html tidak ditemukan.' }
if (-not (Test-Path '.\database\ACMS_M4A_RECOVERY_BRIDGE_LEAST_PRIVILEGE_SETUP_APPROVED.sql')) { throw 'SQL Recovery Bridge tidak ditemukan.' }

Write-Host 'Menginstal dependency lokal (tidak deploy)...' -ForegroundColor Yellow
npm install

Write-Host 'Menjalankan Wrangler dry-run (tidak deploy)...' -ForegroundColor Yellow
npm run dry-run

Write-Host 'PRE-DEPLOY LOCAL CHECK SELESAI. Belum ada deployment.' -ForegroundColor Green
