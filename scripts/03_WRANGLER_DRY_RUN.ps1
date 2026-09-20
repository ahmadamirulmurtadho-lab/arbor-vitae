$ErrorActionPreference = 'Stop'
if (-not (Test-Path '.\wrangler.jsonc')) { throw 'Jalankan dari root folder M4A.' }
npm run dry-run
