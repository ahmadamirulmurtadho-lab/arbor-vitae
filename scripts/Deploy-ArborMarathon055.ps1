[CmdletBinding()]
param(
    [Parameter(Mandatory)][ValidatePattern('^[0-9a-f]{40}$')][string]$TargetCommit,
    [switch]$VerifyOnly
)
$ErrorActionPreference = 'Stop'
if ($PSVersionTable.PSVersion.Major -lt 7) { throw 'Gunakan D:\Programs\PowerShell\7\pwsh.exe' }
if (-not $IsWindows) { throw 'Jalankan handoff ini pada checkout Windows D:\arbor-vitae.' }
Set-Location -LiteralPath 'D:\arbor-vitae'
$cacheRoot = 'D:\ArborVitae-Development-Cache'
foreach ($directory in @('npm','temp','playwright','node-gyp','config','cache','wrangler-logs')) {
    New-Item -ItemType Directory -Force -Path (Join-Path $cacheRoot $directory) | Out-Null
}
$env:TEMP = "$cacheRoot\temp"; $env:TMP = $env:TEMP
$env:npm_config_cache = "$cacheRoot\npm"; $env:npm_config_devdir = "$cacheRoot\node-gyp"
$env:PLAYWRIGHT_BROWSERS_PATH = "$cacheRoot\playwright"
$env:XDG_CONFIG_HOME = "$cacheRoot\config"; $env:XDG_CACHE_HOME = "$cacheRoot\cache"
$env:WRANGLER_LOG_PATH = "$cacheRoot\wrangler-logs\marathon-055-$([guid]::NewGuid().ToString('N')).log"
function Invoke-ArborGit {
    & git @args
    if ($LASTEXITCODE -ne 0) { throw "Git gagal: $LASTEXITCODE" }
}
if ((Invoke-ArborGit branch --show-current).Trim() -ne 'feat/arbor-final-implementation') { throw 'Branch berbeda; jangan mengganti checkout sebelum diperiksa.' }
$origin = (Invoke-ArborGit remote get-url origin).Trim()
if ($origin -notmatch '^(https://github\.com/|git@github\.com:)ahmadamirulmurtadho-lab/arbor-vitae(?:\.git)?/?$') { throw 'Origin berbeda.' }
if (Invoke-ArborGit status --porcelain) { throw 'Ada perubahan lokal. Semuanya dipertahankan; periksa sebelum melanjutkan.' }
Invoke-ArborGit fetch --no-tags origin refs/heads/feat/arbor-final-implementation
if ((Invoke-ArborGit rev-parse FETCH_HEAD).Trim() -ne $TargetCommit) { throw 'Remote berubah; rekonsiliasi commit sebelum deploy.' }
Invoke-ArborGit merge --ff-only $TargetCommit
& npm.cmd ls --depth=0 --json *> "$cacheRoot\dependency-status-055.json"
if ($LASTEXITCODE -ne 0) {
    & npm.cmd ci
    if ($LASTEXITCODE -ne 0) { throw 'npm.cmd ci gagal; deployment dihentikan.' }
}
& .\tests\DEPLOY_ARBOR_FINAL_047.ps1
$accountId = 'be3b4d7ec6dec24de1474c8dfe2045bc'
if ($env:CLOUDFLARE_ACCOUNT_ID -and $env:CLOUDFLARE_ACCOUNT_ID -ne $accountId) { throw 'Cloudflare Account ID berbeda.' }
$env:CLOUDFLARE_ACCOUNT_ID = $accountId
if ([string]::IsNullOrWhiteSpace($env:CLOUDFLARE_API_TOKEN)) {
    $secureToken = Read-Host 'Cloudflare API token' -AsSecureString
    try { $env:CLOUDFLARE_API_TOKEN = [System.Net.NetworkCredential]::new('', $secureToken).Password.Trim() }
    finally { $secureToken.Dispose() }
}
if ([string]::IsNullOrWhiteSpace($env:CLOUDFLARE_API_TOKEN)) { throw 'Token kosong. Masukkan melalui terminal, bukan chat.' }
$guard = @{
    ExpectedProductionVersion = '6b2d1731-8883-4176-9eff-6014c55ef251'
    ExpectedProductionSourceCommit = '4ee6120cce36cab9dcc0faf7410f79ba22487fdf'
}
& .\scripts\Deploy-ArborFinal.ps1 -VerifyOnly @guard
if (-not $VerifyOnly) { & .\scripts\Deploy-ArborFinal.ps1 @guard }
Invoke-ArborGit status --short --branch
