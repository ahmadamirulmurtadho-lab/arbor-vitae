$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path $PSScriptRoot -Parent
$tempRoot = if ($IsWindows) { 'D:\ArborVitae-Development-Cache\temp' } else { [IO.Path]::GetTempPath() }
$fixture = Join-Path $tempRoot ('arbor-062-deploy-' + [guid]::NewGuid().ToString('N'))
try {
    New-Item -ItemType Directory -Force -Path $fixture | Out-Null
    Copy-Item (Join-Path $projectRoot 'scripts/Deploy-ArborFocused062.ps1') $fixture
    @'
param($ExpectedReleaseCommit,$ExpectedRuntimeBuild,$ExpectedProductionVersion,$ExpectedProductionSourceCommit)
if ($ExpectedReleaseCommit -cne ('a'*40) -or $ExpectedRuntimeBuild -cne 'ARBOR-FOCUSED-062-RC1' -or $ExpectedProductionVersion -cne '645c512f-6655-467a-b990-9265bcfd9e13' -or $ExpectedProductionSourceCommit -cne 'f85327f3f63c3e08ae4124e89308da6c5a76cc3e') { throw 'Release or production baseline differs.' }
'PASS exact release and verified 061 baseline are forwarded to the existing guarded workflow.'
'@ | Set-Content (Join-Path $fixture 'Deploy-ArborMarathon061.ps1')
    & (Join-Path $fixture 'Deploy-ArborFocused062.ps1') -ExpectedReleaseCommit ('a'*40)
    $rejected=$false
    try { & (Join-Path $fixture 'Deploy-ArborFocused062.ps1') -ExpectedReleaseCommit 'short' } catch { $rejected=$true }
    if (-not $rejected) { throw 'A partial commit must be rejected.' }
    Write-Host 'PASS partial commit rejected. No real Cloudflare call or deployment.'
} finally { if (Test-Path $fixture) { Remove-Item -LiteralPath $fixture -Recurse -Force } }
