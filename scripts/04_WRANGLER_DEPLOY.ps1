$ErrorActionPreference = 'Stop'
if (-not (Test-Path '.\wrangler.jsonc')) { throw 'Jalankan dari root folder M4A.' }
Write-Host 'DEPLOY ACMS M4A melalui exact wrangler.jsonc package ini.' -ForegroundColor Yellow
npm run deploy
