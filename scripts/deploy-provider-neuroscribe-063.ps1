$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest
function Invoke-Step([scriptblock]$Action) {
    & $Action
    if ($LASTEXITCODE -ne 0) { throw 'Langkah gagal. Deploy dihentikan.' }
}
Push-Location (Split-Path -Parent $PSScriptRoot)
try {
    if (-not (Test-Path -LiteralPath '.\wrangler.mahasiswa.jsonc')) { throw 'Konfigurasi produksi tidak ditemukan.' }
    $configText = Get-Content -LiteralPath '.\wrangler.mahasiswa.jsonc' -Raw
    if ($configText -notmatch '"name"\s*:\s*"mahasiswa"') { throw 'Target Worker berbeda. Deploy dihentikan.' }
    Invoke-Step { node --test tests/FOCUSED_062.mjs tests/NEUROSCRIBE_001_runtime.mjs tests/COMPANION_PROVIDER_CHOICE_063.mjs tests/AI_CONNECTOR_005_learning.mjs tests/AI_CONNECTOR_010_delegation.mjs tests/ADMIN_CURATION_063.mjs }
    Invoke-Step { npx.cmd wrangler deploy --dry-run --config wrangler.mahasiswa.jsonc }
    $providedToken = $false
    if (-not $env:CLOUDFLARE_API_TOKEN) {
        $secureToken = Read-Host 'Tempel Cloudflare API Token (disembunyikan)' -AsSecureString
        $tokenPointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secureToken)
        try { $env:CLOUDFLARE_API_TOKEN = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($tokenPointer) }
        finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($tokenPointer) }
        $providedToken = $true
    }
    try {
        Invoke-Step { npx.cmd wrangler whoami }
        $secretJson = & npx.cmd wrangler secret list --config wrangler.mahasiswa.jsonc
        if ($LASTEXITCODE -ne 0) { throw 'Daftar secret belum dapat dibaca.' }
        $secrets = ($secretJson -join "`n") | ConvertFrom-Json
        if (-not ($secrets | Where-Object { $_.name -eq 'ACMS_PROVIDER_VAULT_KEY' })) {
            $randomBytes = New-Object byte[] 48
            $generator = [Security.Cryptography.RandomNumberGenerator]::Create()
            try { $generator.GetBytes($randomBytes) } finally { $generator.Dispose() }
            $newVaultKey = [Convert]::ToBase64String($randomBytes)
            $newVaultKey | & npx.cmd wrangler secret put ACMS_PROVIDER_VAULT_KEY --config wrangler.mahasiswa.jsonc
            if ($LASTEXITCODE -ne 0) { throw 'Bootstrap vault gagal. Deploy dihentikan.' }
            $newVaultKey = $null
            [Array]::Clear($randomBytes, 0, $randomBytes.Length)
        }
        Invoke-Step { npx.cmd wrangler deploy --config wrangler.mahasiswa.jsonc --keep-vars }
    } finally {
        if ($providedToken) { Remove-Item Env:CLOUDFLARE_API_TOKEN -ErrorAction SilentlyContinue }
    }
} finally { Pop-Location }
