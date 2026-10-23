[CmdletBinding()]
param(
    [Parameter(Mandatory)][ValidatePattern('^[0-9a-f]{40}$')][string]$ExpectedReleaseCommit,
    [ValidatePattern('^ARBOR-[A-Z0-9-]+$')][string]$ExpectedRuntimeBuild = 'ARBOR-MARATHON-061-RC1',
    [string]$ExpectedProductionVersion = 'c6717c52-8dc1-47da-900d-2c7a42e8f863',
    [string]$ExpectedProductionSourceCommit = '76674726903f81f1052e926a5918df11bbcc7d6f'
)
$ErrorActionPreference = 'Stop'
if ($PSVersionTable.PSEdition -ne 'Core' -or $PSVersionTable.PSVersion.Major -lt 7) {
    throw 'Jalankan melalui PowerShell 7: & D:\Programs\PowerShell\7\pwsh.exe -NoLogo -NoProfile'
}
$projectRoot = Split-Path $PSScriptRoot -Parent
Set-Location $projectRoot
$cacheRoot = 'D:\ArborVitae-Development-Cache'
foreach ($folder in @('tmp','npm','xdg-cache','xdg-config','logs')) {
    New-Item -ItemType Directory -Path (Join-Path $cacheRoot $folder) -Force | Out-Null
}
$env:TEMP = $env:TMP = Join-Path $cacheRoot 'tmp'
$env:npm_config_cache = Join-Path $cacheRoot 'npm'
$env:XDG_CACHE_HOME = Join-Path $cacheRoot 'xdg-cache'
$env:XDG_CONFIG_HOME = Join-Path $cacheRoot 'xdg-config'
$env:WRANGLER_LOG_PATH = Join-Path $cacheRoot 'logs'
$account = 'be3b4d7ec6dec24de1474c8dfe2045bc'
if ($env:CLOUDFLARE_ACCOUNT_ID -and $env:CLOUDFLARE_ACCOUNT_ID -ne $account) { throw 'Cloudflare Account ID berbeda.' }
$env:CLOUDFLARE_ACCOUNT_ID = $account
if (-not $env:CLOUDFLARE_API_TOKEN) {
    $secret = Read-Host 'Tempel Cloudflare API token, lalu Enter' -AsSecureString
    $pointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secret)
    try { $env:CLOUDFLARE_API_TOKEN = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($pointer) }
    finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($pointer); $secret.Dispose() }
}
$head = & git rev-parse HEAD
if ($LASTEXITCODE -ne 0 -or $head.Trim() -cne $ExpectedReleaseCommit) { throw 'Commit lokal berbeda dari release yang diuji. Jangan deploy.' }
$status = & git status --porcelain
if ($LASTEXITCODE -ne 0 -or $status) { throw 'Workspace harus bersih sebelum deploy.' }
$guard = @{
    ExpectedRuntimeBuild = $ExpectedRuntimeBuild
    ExpectedProductionVersion = $ExpectedProductionVersion
    ExpectedProductionSourceCommit = $ExpectedProductionSourceCommit
}
& (Join-Path $projectRoot 'tests\DEPLOY_ARBOR_FINAL_047.ps1')
& (Join-Path $PSScriptRoot 'Deploy-ArborFinal.ps1') -VerifyOnly @guard
& (Join-Path $PSScriptRoot 'Deploy-ArborFinal.ps1') @guard
$receipt = Join-Path $cacheRoot ('production-after-' + $ExpectedRuntimeBuild + '-' + [guid]::NewGuid().ToString('N') + '.json')
& (Join-Path $PSScriptRoot 'Read-ArborProduction.ps1') -OutputPath $receipt
$production = Get-Content $receipt -Raw | ConvertFrom-Json
if ($production.build_id -cne $ExpectedRuntimeBuild -or $production.source_commit -cne $ExpectedReleaseCommit -or $production.traffic_percent -ne 100) {
    throw 'Receipt produksi tidak sesuai dengan release yang diuji.'
}
Write-Host "Bukti deployment: $receipt"
Write-Host 'Lanjutkan penerimaan fungsi pada browser biasa: Finance, demo, Companion, PDF besar, dan tampilan mobile.'
