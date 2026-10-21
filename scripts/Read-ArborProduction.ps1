[CmdletBinding()]
param([string]$OutputPath = 'D:\ArborVitae-Development-Cache\production-before-060.json')
$ErrorActionPreference = 'Stop'
if ($PSVersionTable.PSVersion.Major -lt 7) { throw 'Gunakan D:\Programs\PowerShell\7\pwsh.exe.' }
if ($IsWindows -and ((Get-Location).Drive.Name -ne 'D' -or $OutputPath -notlike 'D:\*')) { throw 'Jalankan dari checkout dan gunakan lokasi bukti di D:.' }
$account = 'be3b4d7ec6dec24de1474c8dfe2045bc'
if ($env:CLOUDFLARE_ACCOUNT_ID -and $env:CLOUDFLARE_ACCOUNT_ID -ne $account) { throw 'Cloudflare account berbeda.' }
$env:CLOUDFLARE_ACCOUNT_ID = $account
if ([string]::IsNullOrWhiteSpace($env:CLOUDFLARE_API_TOKEN)) {
    $secureToken = Read-Host 'Cloudflare API token' -AsSecureString
    try { $env:CLOUDFLARE_API_TOKEN = [System.Net.NetworkCredential]::new('', $secureToken).Password }
    finally { $secureToken.Dispose() }
}
if ([string]::IsNullOrWhiteSpace($env:CLOUDFLARE_API_TOKEN)) { throw 'Token belum tersedia di sesi terminal.' }
$headers = @{ Authorization = "Bearer $env:CLOUDFLARE_API_TOKEN" }
$base = "https://api.cloudflare.com/client/v4/accounts/$account/workers/scripts/mahasiswa"
function Read-ArborCloud([string]$Route) {
    try { $response = Invoke-RestMethod "$base/$Route" -Headers $headers -MaximumRedirection 0 }
    catch { throw 'Pembacaan Cloudflare gagal. Periksa kredensial dan izin baca Worker melalui terminal; jangan kirim token ke chat.' }
    if (-not $response.success -or $null -eq $response.result) { throw 'Respons Cloudflare tidak dapat diverifikasi.' }
    return $response.result
}
try {
    $settings = Read-ArborCloud 'settings'
    $deployment = @( (Read-ArborCloud 'deployments').deployments )[0]
    if (-not $deployment -or @($deployment.versions).Count -ne 1 -or $deployment.versions[0].percentage -ne 100) { throw 'Traffic produksi belum merupakan satu versi 100%; perlu rekonsiliasi.' }
    $versionId = $deployment.versions[0].version_id
    $version = Read-ArborCloud "versions/$versionId"
    $message = [string]$version.annotations.'workers/message'
    if ($message -notmatch '^Arbor final implementation ([0-9a-f]{40})$') { throw 'Metadata commit versi produksi tidak cocok dengan format deployment native; hentikan untuk diperiksa.' }
    $sourceCommit = $Matches[1]
    $schedules = @( (Read-ArborCloud 'schedules').schedules | ForEach-Object { $_.cron } | Sort-Object )
    if (($schedules -join '|') -cne ((@('* * * * *','17 2 * * *','23 * * * *') | Sort-Object) -join '|')) { throw 'Jadwal produksi berbeda.' }
    foreach ($flag in @($settings.bindings | Where-Object name -eq 'AV_SHARED_CLOUD_ENABLED')) {
        if ($flag.type -ne 'plain_text' -or $flag.text -cne 'false') { throw 'Shared Cloud parsial masih aktif; perlu rekonsiliasi.' }
    }
    $hasNotesSecret = @($settings.bindings | Where-Object { $_.name -eq 'AV_CONNECTOR_SESSION_KEY' -and $_.type -eq 'secret_text' }).Count -eq 1
    $runtime = Invoke-RestMethod 'https://mahasiswa.arborvitae.workers.dev/api/version' -MaximumRedirection 0 -Headers @{ 'Cache-Control' = 'no-cache' }
    $after = @( (Read-ArborCloud 'deployments').deployments )[0]
    if ($after.id -ne $deployment.id -or $after.versions[0].version_id -ne $versionId) { throw 'Produksi berubah selama pembacaan. Jalankan ulang pemeriksaan.' }
    $report = [ordered]@{
        read_at_utc = [DateTime]::UtcNow.ToString('o')
        worker = 'mahasiswa'
        url = 'https://mahasiswa.arborvitae.workers.dev'
        version_id = $versionId
        deployment_id = $deployment.id
        source_commit = $sourceCommit
        build_id = $runtime.build_id
        traffic_percent = 100
        schedules = $schedules
        notes_wrapping_secret_present = $hasNotesSecret
        binding_names = @($settings.bindings.name | Sort-Object)
    }
    New-Item -ItemType Directory -Force -Path (Split-Path $OutputPath -Parent) | Out-Null
    $report | ConvertTo-Json -Depth 5 | Set-Content -LiteralPath $OutputPath -Encoding utf8
    $report | ConvertTo-Json -Depth 5
    Write-Host "Bukti baca saja: $OutputPath"
} finally { $headers.Clear() }
