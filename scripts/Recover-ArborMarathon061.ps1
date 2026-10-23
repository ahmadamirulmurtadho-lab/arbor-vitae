[CmdletBinding()]
param(
    [Parameter(Mandatory)][ValidatePattern('^[0-9a-f]{40}$')][string]$ExpectedDeployedCommit,
    [ValidatePattern('^ARBOR-[A-Z0-9-]+$')][string]$ExpectedRuntimeBuild = 'ARBOR-MARATHON-061-RC1',
    [string]$OutputPath = ('D:\ArborVitae-Development-Cache\production-recovered-061-' + [guid]::NewGuid().ToString('N') + '.json')
)
$ErrorActionPreference = 'Stop'
if ($PSVersionTable.PSVersion.Major -lt 7) { throw 'Gunakan PowerShell 7.' }
$projectRoot = Split-Path $PSScriptRoot -Parent
$previousLocation = Get-Location
$headers = @{}
$account = 'be3b4d7ec6dec24de1474c8dfe2045bc'
$api = "https://api.cloudflare.com/client/v4/accounts/$account/workers/scripts/mahasiswa"
$expectedCrons = @('* * * * *','17 2 * * *','23 * * * *')
function Read-RecoveryCloud([string]$Path) {
    for ($attempt = 0; $attempt -lt 3; $attempt++) {
        try {
            $response = Invoke-RestMethod "$api/$Path" -Headers $headers -MaximumRedirection 0 -TimeoutSec 20
            if (-not $response.success -or $null -eq $response.result) { throw "Cloudflare tidak mengonfirmasi $Path." }
            return $response.result
        } catch {
            $status = [int]($_.Exception.Response.StatusCode)
            if ($attempt -eq 2 -or ($status -and $status -notin @(408,429,500,502,503,504))) {
                throw "Pembacaan Cloudflare gagal: $Path; HTTP $status. Jangan unggah ulang atau kirim token ke chat."
            }
            Start-Sleep -Seconds ($attempt + 1)
        }
    }
}
function Read-RecoveryDeployment {
    $value = @( (Read-RecoveryCloud 'deployments').deployments )[0]
    if (-not $value.id -or @($value.versions).Count -ne 1 -or $value.versions[0].percentage -ne 100 -or -not $value.versions[0].version_id) {
        throw 'Produksi harus memiliki satu versi dengan traffic 100%.'
    }
    return $value
}
function Assert-RecoveryDeployment($Expected) {
    $live = Read-RecoveryDeployment
    if ($live.id -cne $Expected.id -or $live.versions[0].version_id -cne $Expected.versions[0].version_id) {
        throw 'Deployment berubah selama pemulihan. Hentikan dan rekonsiliasi.'
    }
}
function Recovery-Bindings($Settings) {
    @($Settings.bindings | Sort-Object name | ForEach-Object {
        $item = [ordered]@{}
        foreach ($property in ($_.PSObject.Properties | Sort-Object Name)) { $item[$property.Name] = $property.Value }
        [pscustomobject]$item
    }) | ConvertTo-Json -Depth 20 -Compress
}
function Recovery-Crons($Schedules) {
    if ($Schedules.schedules -isnot [Array] -or @($Schedules.schedules | Where-Object { $_.cron -isnot [string] -or -not $_.cron }).Count) { throw 'Respons jadwal Cloudflare tidak valid.' }
    @($Schedules.schedules | ForEach-Object { [string]$_.cron } | Sort-Object) -join '|'
}
try {
    Set-Location $projectRoot
    if ($IsWindows -and (-not $projectRoot.StartsWith('D:\',[StringComparison]::OrdinalIgnoreCase) -or $OutputPath -notlike 'D:\*')) { throw 'Gunakan checkout dan receipt di drive D:.' }
    if ($env:CLOUDFLARE_ACCOUNT_ID -and $env:CLOUDFLARE_ACCOUNT_ID -cne $account) { throw 'Cloudflare Account ID berbeda.' }
    $env:CLOUDFLARE_ACCOUNT_ID = $account
    $status = & git status --porcelain
    if ($LASTEXITCODE -ne 0 -or $status) { throw 'Workspace harus bersih untuk verifikasi aset.' }
    & git cat-file -e "${ExpectedDeployedCommit}^{commit}"
    if ($LASTEXITCODE -ne 0) { throw 'Commit terunggah tidak tersedia secara lokal.' }
    & git diff --quiet $ExpectedDeployedCommit -- public config/deployment-assets.json wrangler.mahasiswa.jsonc scripts/verify-pdfjs-runtime.mjs scripts/prepare-pdfjs-runtime.mjs
    if ($LASTEXITCODE -ne 0) { throw 'Aset/config lokal berbeda dari commit terunggah.' }
    $config = Get-Content (Join-Path $projectRoot 'wrangler.mahasiswa.jsonc') -Raw | ConvertFrom-Json
    if ($config.name -cne 'mahasiswa' -or -not $config.keep_vars -or (@($config.triggers.crons | Sort-Object) -join '|') -cne ($expectedCrons -join '|')) { throw 'Konfigurasi cron atau Worker lokal berbeda.' }
    & node (Join-Path $PSScriptRoot 'verify-pdfjs-runtime.mjs')
    if ($LASTEXITCODE -ne 0) { throw 'Pin runtime PDF belum terverifikasi.' }
    if ([string]::IsNullOrWhiteSpace($env:CLOUDFLARE_API_TOKEN)) {
        $secret = Read-Host 'Cloudflare API token' -AsSecureString
        try { $env:CLOUDFLARE_API_TOKEN = [Net.NetworkCredential]::new('', $secret).Password }
        finally { $secret.Dispose() }
    }
    if ([string]::IsNullOrWhiteSpace($env:CLOUDFLARE_API_TOKEN)) { throw 'Token belum tersedia.' }
    $headers.Authorization = "Bearer $env:CLOUDFLARE_API_TOKEN"
    $deployment = Read-RecoveryDeployment
    $versionId = $deployment.versions[0].version_id
    $version = Read-RecoveryCloud "versions/$versionId"
    if ($version.id -cne $versionId -or $version.annotations.'workers/message' -cne "Arbor final implementation $ExpectedDeployedCommit") { throw 'Source deployment berbeda dari commit yang diharapkan. Tidak ada cron diubah.' }
    $before = Read-RecoveryCloud 'settings'
    if (@($before.bindings | Where-Object { $_.name -eq 'AV_CONNECTOR_SESSION_KEY' -and $_.type -eq 'secret_text' }).Count -ne 1) { throw 'Secret pembungkus Notes belum terkonfirmasi.' }
    foreach ($flag in @($before.bindings | Where-Object name -eq 'AV_SHARED_CLOUD_ENABLED')) {
        if ($flag.type -ne 'plain_text' -or $flag.text -cne 'false') { throw 'Shared Cloud parsial harus tetap nonaktif.' }
    }
    $schedules = Read-RecoveryCloud 'schedules'
    if ((Recovery-Crons $schedules) -cne ($expectedCrons -join '|')) {
        $unknown = @($schedules.schedules | Where-Object { $_.cron -notin $expectedCrons })
        if ($unknown.Count) { throw 'Ada cron yang tidak dikenal. Tidak ada jadwal yang ditimpa.' }
        Assert-RecoveryDeployment $deployment
        if ((Recovery-Bindings $before) -cne (Recovery-Bindings (Read-RecoveryCloud 'settings'))) { throw 'Binding berubah sebelum pemulihan cron.' }
        $payload = ConvertTo-Json -InputObject @($expectedCrons | ForEach-Object { @{cron=$_} }) -Compress
        try {
            $updated = Invoke-RestMethod "$api/schedules" -Method Put -Headers $headers -ContentType 'application/json' -Body $payload -MaximumRedirection 0 -TimeoutSec 20
            if (-not $updated.success) { throw 'Cloudflare belum mengonfirmasi pembaruan cron.' }
        } catch { Write-Host 'Respons pembaruan cron belum terkonfirmasi; memeriksa keadaan aktual.' }
        if ((Recovery-Crons (Read-RecoveryCloud 'schedules')) -cne ($expectedCrons -join '|')) { throw 'Cron belum sesuai. Worker tidak diunggah ulang; deployment belum boleh dinyatakan terverifikasi.' }
        Write-Host 'Tiga cron terkonfirmasi melalui pembacaan ulang.'
    } else { Write-Host 'Tiga cron sudah sesuai; tidak ada perubahan trigger.' }
    Assert-RecoveryDeployment $deployment
    if ((Recovery-Bindings $before) -cne (Recovery-Bindings (Read-RecoveryCloud 'settings'))) { throw 'Binding berubah selama pemulihan.' }
    & (Join-Path $PSScriptRoot 'Deploy-ArborFinal.ps1') -VerifyAssets -ExpectedRuntimeBuild $ExpectedRuntimeBuild -ExpectedProductionVersion $versionId -ExpectedProductionSourceCommit $ExpectedDeployedCommit
    & (Join-Path $PSScriptRoot 'Read-ArborProduction.ps1') -OutputPath $OutputPath
    $receipt = Get-Content $OutputPath -Raw | ConvertFrom-Json
    if ($receipt.source_commit -cne $ExpectedDeployedCommit -or $receipt.version_id -cne $versionId -or $receipt.deployment_id -cne $deployment.id -or $receipt.build_id -cne $ExpectedRuntimeBuild -or $receipt.traffic_percent -ne 100 -or -not $receipt.notes_wrapping_secret_present) { throw 'Receipt belum cocok dengan deployment yang diperiksa.' }
    Assert-RecoveryDeployment $deployment
    if ((Recovery-Bindings $before) -cne (Recovery-Bindings (Read-RecoveryCloud 'settings'))) { throw 'Binding berubah selama verifikasi akhir.' }
    if ((Recovery-Crons (Read-RecoveryCloud 'schedules')) -cne ($expectedCrons -join '|')) { throw 'Cron berubah selama verifikasi akhir.' }
    Write-Host "Deployment $ExpectedRuntimeBuild terverifikasi tanpa unggah ulang. Receipt: $OutputPath"
    Write-Host 'Lanjutkan penerimaan fungsi Finance, Companion, sumber PDF dan browser pengguna.'
} finally { $headers.Clear(); Set-Location $previousLocation }
