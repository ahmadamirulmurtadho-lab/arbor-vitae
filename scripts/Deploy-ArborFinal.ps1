[CmdletBinding()]
param([switch]$VerifyOnly, [string]$ExpectedProductionVersion = 'daa6946b-c42e-41ef-a93e-43fb9400fa26')
$ErrorActionPreference = 'Stop'
$repo = Split-Path $PSScriptRoot -Parent
$oldLocation = Get-Location
$previousTemp = $env:TEMP
$previousTmp = $env:TMP
$previousCache = $env:npm_config_cache
$previousProxyMode = $env:NODE_USE_ENV_PROXY
function Run-Native([string]$Command, [string[]]$Arguments) {
    & $Command @Arguments
    if ($LASTEXITCODE -ne 0) { throw "$Command failed with exit code $LASTEXITCODE" }
}
function Binding-Snapshot($Settings) {
    @($Settings.bindings | Sort-Object name | ForEach-Object {
        $binding = [ordered]@{}
        foreach ($property in ($_.PSObject.Properties | Sort-Object Name)) { $binding[$property.Name] = $property.Value }
        [pscustomobject]$binding
    }) | ConvertTo-Json -Depth 20 -Compress
}
try {
    Set-Location $repo
    if ($IsWindows -and (Test-Path 'D:\')) {
        $scratch = 'D:\ArborVitae-Development-Cache'
        New-Item -ItemType Directory -Force -Path "$scratch\temp", "$scratch\npm" | Out-Null
        $env:TEMP = "$scratch\temp"; $env:TMP = $env:TEMP; $env:npm_config_cache = "$scratch\npm"
        $disk = Get-PSDrive D
    } else { $disk = Get-PSDrive -PSProvider FileSystem | Where-Object { $repo.StartsWith($_.Root) } | Sort-Object { $_.Root.Length } -Descending | Select-Object -First 1 }
    if ($disk -and $disk.Free -lt 1GB) { throw 'Less than 1 GiB available. Free development space before building.' }
    Write-Host "Workspace: $repo; free space: $([math]::Round($disk.Free / 1GB, 2)) GiB"
    if (-not (Test-Path 'node_modules/wrangler/bin/wrangler.js')) { throw 'Install the locked dependencies in this workspace before deployment. On Windows, prefer a workspace on D:.' }
    if (-not $env:CLOUDFLARE_ACCOUNT_ID -or -not $env:CLOUDFLARE_API_TOKEN) { throw 'Existing CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN are required.' }
    $config = Get-Content 'wrangler.mahasiswa.jsonc' -Raw | ConvertFrom-Json
    if ($config.name -ne 'mahasiswa' -or -not $config.keep_vars) { throw 'Unexpected production Worker configuration.' }
    $headers = @{ Authorization = "Bearer $env:CLOUDFLARE_API_TOKEN" }
    $api = "https://api.cloudflare.com/client/v4/accounts/$env:CLOUDFLARE_ACCOUNT_ID/workers/scripts/mahasiswa"
    $beforeResponse = Invoke-RestMethod "$api/settings" -Headers $headers
    if (-not $beforeResponse.success) { throw 'Cannot verify the existing production Worker.' }
    $before = $beforeResponse.result
    $deployments = (Invoke-RestMethod "$api/deployments" -Headers $headers).result.deployments
    $currentDeployment = $deployments | Select-Object -First 1
    $beforeSchedules = (Invoke-RestMethod "$api/schedules" -Headers $headers).result
    if (-not $VerifyOnly -and (@($currentDeployment.versions).Count -ne 1 -or $currentDeployment.versions[0].version_id -ne $ExpectedProductionVersion)) { throw 'Production changed since source reconciliation. Reconcile the new version before deploying.' }
    $declared = @($config.r2_buckets.binding) + @($config.durable_objects.bindings.name) + @($config.assets.binding) + @($config.ai.binding)
    foreach ($binding in $before.bindings) {
        if ($binding.type -notin @('secret_text','plain_text','json') -and $binding.name -notin $declared) { throw "Production binding missing from configuration: $($binding.name)" }
        if ($binding.type -eq 'plain_text' -and $config.vars.PSObject.Properties.Name -contains $binding.name -and $config.vars.($binding.name) -cne $binding.text) { throw "Production variable differs: $($binding.name)" }
        if ($binding.type -eq 'r2_bucket' -and ($config.r2_buckets | Where-Object binding -eq $binding.name).bucket_name -cne $binding.bucket_name) { throw "Production bucket differs: $($binding.name)" }
        if ($binding.type -eq 'durable_object_namespace' -and ($config.durable_objects.bindings | Where-Object name -eq $binding.name).class_name -cne $binding.class_name) { throw "Production object differs: $($binding.name)" }
    }
    if ($VerifyOnly) { Write-Host 'Existing Worker, bindings and variables verified. No deployment performed.'; return }
    $head = (& git rev-parse HEAD).Trim()
    if ($LASTEXITCODE -ne 0 -or (& git status --porcelain)) { throw 'Deployment requires a clean committed workspace.' }
    $branch = (& git branch --show-current).Trim()
    $remoteRef = & git ls-remote --exit-code origin "refs/heads/$branch"
    if ($LASTEXITCODE -ne 0 -or -not $remoteRef -or $head -ne ($remoteRef -split '\s+')[0]) { throw 'Commit and push this exact branch before deployment.' }
    if (-not (Test-Path 'public/assets/vendor/pdfjs/pdf.min.mjs') -or -not (Test-Path 'public/assets/vendor/pdfjs/wasm/openjpeg_nowasm_fallback.js')) {
        $env:NODE_USE_ENV_PROXY = '1'
        Run-Native 'node' @('scripts/prepare-pdfjs-runtime.mjs')
    }
    Run-Native 'node' @('--test','tests/ARBOR_FINAL_046_sources.mjs')
    Run-Native 'node' @('node_modules/wrangler/bin/wrangler.js','deploy','--dry-run','--config','wrangler.mahasiswa.jsonc')
    $latest = (Invoke-RestMethod "$api/deployments" -Headers $headers).result.deployments | Select-Object -First 1
    if ($latest.id -ne $currentDeployment.id) { throw 'Another production deployment occurred during checks. Reconcile it before continuing.' }
    Run-Native 'node' @('node_modules/wrangler/bin/wrangler.js','deploy','--config','wrangler.mahasiswa.jsonc','--keep-vars','--message',"Arbor final implementation $head")
    $afterResponse = Invoke-RestMethod "$api/settings" -Headers $headers
    if (-not $afterResponse.success -or (Binding-Snapshot $before) -cne (Binding-Snapshot $afterResponse.result)) { throw 'Post-deploy binding/variable/secret-name snapshot differs. Investigate before claiming verification.' }
    $afterSchedules = (Invoke-RestMethod "$api/schedules" -Headers $headers).result
    if (($beforeSchedules.schedules.cron | Sort-Object | ConvertTo-Json -Compress) -cne ($afterSchedules.schedules.cron | Sort-Object | ConvertTo-Json -Compress)) { throw 'Production cron snapshot differs after deployment.' }
    $base = 'https://mahasiswa.arborvitae.workers.dev'
    foreach ($route in @('/','/copyright-report.html','/assets/arbor-pdf-highlights.js','/.well-known/oauth-protected-resource')) {
        $result = Invoke-WebRequest "$base$route" -MaximumRedirection 3
        if ($result.StatusCode -ne 200) { throw "Production verification failed: $route" }
    }
    Write-Host "Verified production: $base ; commit: $head"
} finally {
    $env:TEMP = $previousTemp; $env:TMP = $previousTmp; $env:npm_config_cache = $previousCache; $env:NODE_USE_ENV_PROXY = $previousProxyMode
    Set-Location $oldLocation
}
