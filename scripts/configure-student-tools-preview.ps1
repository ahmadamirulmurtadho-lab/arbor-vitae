param(
    [Parameter(Mandatory = $true)]
    [ValidateSet('DeepL', 'LanguageTool')]
    [string]$Provider
)

$ErrorActionPreference = 'Stop'
$projectPath = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '..')).Path
Set-Location -LiteralPath $projectPath
$configPath = Join-Path $projectPath 'wrangler.explore-preview.jsonc'
$config = Get-Content -LiteralPath $configPath -Raw | ConvertFrom-Json
if ($config.name -ne 'mahasiswa-explore-preview') {
    throw 'Konfigurasi ini harus menunjuk worker preview.'
}
$wranglerPath = Join-Path $projectPath 'node_modules\wrangler\bin\wrangler.js'
if (-not (Test-Path -LiteralPath $wranglerPath)) {
    throw 'Wrangler belum tersedia. Instal dependensi proyek terlebih dahulu.'
}
$secretNames = if ($Provider -eq 'DeepL') {
    @('DEEPL_API_KEY')
} else {
    @('LANGUAGETOOL_USERNAME', 'LANGUAGETOOL_API_KEY')
}
foreach ($secretName in $secretNames) {
    Write-Host "Isi $secretName pada prompt Wrangler. Nilainya tidak perlu dikirim melalui chat."
    & node $wranglerPath secret put $secretName --config $configPath
    if ($LASTEXITCODE -ne 0) {
        throw "Penyimpanan $secretName gagal. Proses dihentikan."
    }
}
Write-Host 'Konfigurasi preview tersimpan. Buka panel layanan dan pilih Muat ulang konfigurasi.'
