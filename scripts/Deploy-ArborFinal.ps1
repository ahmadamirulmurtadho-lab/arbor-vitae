[CmdletBinding()]
param(
    [switch]$VerifyOnly,
    [switch]$VerifyAssets,
    [string]$ExpectedProductionVersion = '',
    [string]$ExpectedProductionSourceCommit = '',
    [ValidatePattern('^ARBOR-[A-Z0-9-]+$')][string]$ExpectedRuntimeBuild = 'ARBOR-FOCUSED-062-RC1'
)
$ErrorActionPreference = 'Stop'
if ($PSVersionTable.PSVersion.Major -lt 7) { throw 'Use D:\Programs\PowerShell\7\pwsh.exe (PowerShell 7).' }
if ($ExpectedProductionVersion -notmatch '^[0-9a-f-]{36}$' -or $ExpectedProductionSourceCommit -notmatch '^[0-9a-f]{40}$') { throw 'Supply the expected production version and source from a reviewed deployment receipt.' }
if ($VerifyAssets) { $VerifyOnly = $true }
$repo = Split-Path $PSScriptRoot -Parent
$oldLocation = Get-Location
$previousTemp = $env:TEMP
$previousTmp = $env:TMP
$previousCache = $env:npm_config_cache
$previousProxyMode = $env:NODE_USE_ENV_PROXY
$priorBuildEnvironment = @{}
foreach ($name in @('XDG_CONFIG_HOME','XDG_CACHE_HOME','WRANGLER_LOG_PATH','npm_config_devdir','PLAYWRIGHT_BROWSERS_PATH')) { $priorBuildEnvironment[$name] = [Environment]::GetEnvironmentVariable($name,'Process') }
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
function Read-Cloudflare([string]$Path) {
    $response = Invoke-RestMethod "$api/$Path" -Headers $headers -MaximumRedirection 0
    if (-not $response.success -or $null -eq $response.result) { throw "Cannot verify Cloudflare resource: $Path" }
    return $response.result
}
function Read-ActiveDeployment {
    $deployment = (Read-Cloudflare 'deployments').deployments | Select-Object -First 1
    if (-not $deployment.id -or @($deployment.versions).Count -ne 1 -or $deployment.versions[0].percentage -ne 100 -or -not $deployment.versions[0].version_id) {
        throw 'Production must have one verified version receiving 100% traffic. Reconcile deployment state before continuing.'
    }
    return $deployment
}
function Assert-VersionSource([string]$VersionId, [string]$Commit) {
    if ($Commit -cnotmatch '^[0-9a-f]{40}$') { throw 'Expected source must be a full Git commit ID.' }
    $version = Read-Cloudflare "versions/$VersionId"
    if ($version.id -ne $VersionId -or $version.annotations.'workers/message' -cne "Arbor final implementation $Commit") {
        throw 'Production version source metadata differs. Reconcile the deployed source before continuing.'
    }
}
function Assert-Cron($Schedules, $ExpectedCrons) {
    if (($Schedules.schedules.cron | Sort-Object | ConvertTo-Json -Compress) -cne ($ExpectedCrons | Sort-Object | ConvertTo-Json -Compress)) {
        throw 'Production cron differs from the expected snapshot.'
    }
}
function Assert-PublicDeployment($Deployment, [string]$VersionId) {
    $base = 'https://mahasiswa.arborvitae.workers.dev'
    $handler = New-Object -TypeName System.Net.Http.HttpClientHandler
    $handler.AllowAutoRedirect = $false
    $handler.UseCookies = $false
    $client = New-Object -TypeName System.Net.Http.HttpClient -ArgumentList $handler
    $client.Timeout = [TimeSpan]::FromSeconds(20)
    $client.DefaultRequestHeaders.TryAddWithoutValidation('Cache-Control','no-cache') | Out-Null
    try {
        foreach ($page in @(
            @{route='/';type='text/html'},
            @{route='/copyright-report.html';type='text/html'},
            @{route='/assets/arbor-pdf-highlights.js';type='text/javascript'},
            @{route='/.well-known/oauth-protected-resource';type='application/json'}
        )) {
            $target = [uri]"$base$($page.route)"
            for ($hop = 0; $hop -le 1; $hop++) {
                $response = $client.GetAsync($target,[System.Net.Http.HttpCompletionOption]::ResponseHeadersRead).GetAwaiter().GetResult()
                try {
                    $status = [int]$response.StatusCode
                    if ($status -eq 307 -and $page.route -eq '/copyright-report.html' -and $hop -eq 0 -and $response.Headers.Location) {
                        $next = [uri]::new($target,$response.Headers.Location)
                        if ($next.GetLeftPart([UriPartial]::Authority) -cne $base -or $next.UserInfo -or $next.AbsolutePath -cne '/copyright-report' -or $next.Query -or $next.Fragment) {
                            throw 'Unexpected copyright-report redirect. Verify its destination before continuing.'
                        }
                        $target = $next
                        continue
                    }
                    if ($status -ne 200) { throw "Production verification failed: $($page.route); HTTP $status" }
                    if ($response.Content.Headers.ContentType.MediaType -cne $page.type) { throw "Production content type differs: $($page.route)" }
                    Write-Host "Verified public route: $($page.route) ; final path: $($target.AbsolutePath) ; HTTP 200"
                    break
                } finally {
                    $response.Dispose()
                }
            }
        }
    } finally {
        $client.Dispose()
    }
    $assetTemp = Join-Path ([System.IO.Path]::GetTempPath()) "arbor-asset-$([guid]::NewGuid().ToString('N'))"
    try {
        foreach ($asset in (Get-Content 'config/deployment-assets.json' -Raw | ConvertFrom-Json)) {
            $assetUrl = if ($asset -eq 'index.html') { "$base/?arbor_version=$VersionId" } elseif ($asset -eq 'service-worker.js') { "$base/${asset}?arbor_version=$VersionId" } else { "$base/assets/${asset}?arbor_version=$VersionId" }
            $localAsset = if ($asset -in @('index.html','service-worker.js')) { "public/$asset" } else { "public/assets/$asset" }
            $assetResponse = Invoke-WebRequest $assetUrl -MaximumRedirection 0 -Headers @{ 'Cache-Control' = 'no-cache' } -OutFile $assetTemp -PassThru
            $assetType = [string]$assetResponse.Headers['Content-Type']
            $expectedType = if ($asset.EndsWith('.html')) { '^text/html(?:;|$)' } elseif ($asset.EndsWith('.css')) { '^text/css(?:;|$)' } elseif ($asset.EndsWith('.png')) { '^image/png(?:;|$)' } elseif ($asset.EndsWith('.webp')) { '^image/webp(?:;|$)' } elseif ($asset.EndsWith('.wasm')) { '^application/wasm(?:;|$)' } else { '^(?:text|application)/(?:javascript|ecmascript)(?:;|$)' }
            if ($assetType -notmatch $expectedType) { throw "Production asset content type differs: $asset" }
            if ($asset -eq 'vendor/pdfjs/pdf.worker.min.mjs' -and [string]$assetResponse.Headers['Content-Security-Policy'] -cne "default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; connect-src 'self'") { throw 'Production PDF worker CSP differs.' }
            if ((Get-FileHash $assetTemp -Algorithm SHA256).Hash -cne (Get-FileHash $localAsset -Algorithm SHA256).Hash) { throw "Production asset content differs: $asset" }
            Write-Host "Verified asset SHA256: $asset"
        }
    } finally {
        if (Test-Path $assetTemp) { Remove-Item -LiteralPath $assetTemp }
    }
    $runtime = Invoke-RestMethod "$base/api/version" -MaximumRedirection 0 -Headers @{ 'Cache-Control' = 'no-cache'; 'User-Agent' = 'Mozilla/5.0 ArborVitaeVerification' }
    if ($runtime.build_id -cne $ExpectedRuntimeBuild) { throw 'Production build differs from the tested release.' }
    Write-Host "Verified runtime build: $($runtime.build_id)"
    $finalDeployment = Read-ActiveDeployment
    if ($finalDeployment.id -ne $Deployment.id -or $finalDeployment.versions[0].version_id -ne $VersionId) { throw 'Production changed during asset verification. Reconcile the current deployment.' }
    Write-Host "Verified public routes and asset content: $base ; version: $VersionId ; deployment: $($Deployment.id)"
}
try {
    Set-Location $repo
    if ($IsWindows -and -not $repo.StartsWith('D:\', [System.StringComparison]::OrdinalIgnoreCase)) { throw 'Windows development and deployment workspace must be on D:.' }
    if ($IsWindows -and (Test-Path 'D:\')) {
        $scratch = 'D:\ArborVitae-Development-Cache'
        New-Item -ItemType Directory -Force -Path "$scratch\temp", "$scratch\npm", "$scratch\config", "$scratch\cache", "$scratch\wrangler-logs", "$scratch\node-gyp", "$scratch\playwright" | Out-Null
        $env:TEMP = "$scratch\temp"; $env:TMP = $env:TEMP; $env:npm_config_cache = "$scratch\npm"
        $env:XDG_CONFIG_HOME = "$scratch\config"; $env:XDG_CACHE_HOME = "$scratch\cache"
        $env:WRANGLER_LOG_PATH = "$scratch\wrangler-logs\deploy-$([guid]::NewGuid().ToString('N')).log"
        $env:npm_config_devdir = "$scratch\node-gyp"; $env:PLAYWRIGHT_BROWSERS_PATH = "$scratch\playwright"
        $disk = Get-PSDrive D
    } else { $disk = Get-PSDrive -PSProvider FileSystem | Where-Object { $repo.StartsWith($_.Root) } | Sort-Object { $_.Root.Length } -Descending | Select-Object -First 1 }
    if ($disk -and $disk.Free -lt 1GB) { throw 'Less than 1 GiB available. Free development space before building.' }
    Write-Host "Workspace: $repo; free space: $([math]::Round($disk.Free / 1GB, 2)) GiB"
    if (-not (Test-Path 'node_modules/wrangler/bin/wrangler.js')) { throw 'Install the locked dependencies in this workspace before deployment. On Windows, prefer a workspace on D:.' }
    if (-not $env:CLOUDFLARE_ACCOUNT_ID -or -not $env:CLOUDFLARE_API_TOKEN) { throw 'Existing CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN are required.' }
    if ($env:CLOUDFLARE_ACCOUNT_ID -ne 'be3b4d7ec6dec24de1474c8dfe2045bc') { throw 'Unexpected Cloudflare account.' }
    $config = Get-Content 'wrangler.mahasiswa.jsonc' -Raw | ConvertFrom-Json
    if ($config.name -ne 'mahasiswa' -or -not $config.keep_vars) { throw 'Unexpected production Worker configuration.' }
    $headers = @{ Authorization = "Bearer $env:CLOUDFLARE_API_TOKEN" }
    $api = "https://api.cloudflare.com/client/v4/accounts/$env:CLOUDFLARE_ACCOUNT_ID/workers/scripts/mahasiswa"
    $before = Read-Cloudflare 'settings'
    if (-not @($before.bindings | Where-Object { $_.name -eq 'AV_CONNECTOR_SESSION_KEY' -and $_.type -eq 'secret_text' }).Count) { throw 'Existing Notes wrapping secret is missing. Reconcile configuration before deployment.' }
    foreach ($flag in @($before.bindings | Where-Object name -eq 'AV_SHARED_CLOUD_ENABLED')) {
        if ($flag.type -ne 'plain_text' -or $flag.text -cne 'false') { throw 'Partial Shared Cloud must remain disabled. Reconcile its production flag before deployment.' }
    }
    $currentDeployment = Read-ActiveDeployment
    $beforeSchedules = Read-Cloudflare 'schedules'
    if ($currentDeployment.versions[0].version_id -ne $ExpectedProductionVersion) { throw 'Production changed since source reconciliation. Reconcile the new version before deploying.' }
    Assert-VersionSource $ExpectedProductionVersion $ExpectedProductionSourceCommit
    Assert-Cron $beforeSchedules $config.triggers.crons
    $declared = @($config.r2_buckets.binding) + @($config.durable_objects.bindings.name) + @($config.assets.binding) + @($config.ai.binding)
    foreach ($binding in $before.bindings) {
        if ($binding.type -notin @('secret_text','plain_text','json') -and $binding.name -notin $declared) { throw "Production binding missing from configuration: $($binding.name)" }
        if ($binding.type -eq 'plain_text' -and $config.vars.PSObject.Properties.Name -contains $binding.name -and $config.vars.($binding.name) -cne $binding.text) { throw "Production variable differs: $($binding.name)" }
        if ($binding.type -eq 'r2_bucket' -and ($config.r2_buckets | Where-Object binding -eq $binding.name).bucket_name -cne $binding.bucket_name) { throw "Production bucket differs: $($binding.name)" }
        if ($binding.type -eq 'durable_object_namespace' -and ($config.durable_objects.bindings | Where-Object name -eq $binding.name).class_name -cne $binding.class_name) { throw "Production object differs: $($binding.name)" }
    }
    if ($VerifyOnly) {
        if ($VerifyAssets) { Assert-PublicDeployment $currentDeployment $ExpectedProductionVersion }
        Write-Host "Production version: $ExpectedProductionVersion ; deployment: $($currentDeployment.id) ; source metadata: $ExpectedProductionSourceCommit"
        Write-Host 'Existing Worker, bindings, variables and cron verified. No deployment performed; provider and reader acceptance remains separate.'
        return
    }
    $head = (& git rev-parse HEAD).Trim()
    if ($LASTEXITCODE -ne 0) { throw 'Cannot read deployment commit.' }
    $worktreeStatus = & git status --porcelain
    if ($LASTEXITCODE -ne 0 -or $worktreeStatus) { throw 'Deployment requires a clean committed workspace.' }
    $branch = (& git branch --show-current).Trim()
    if ($LASTEXITCODE -ne 0 -or $branch -ne 'feat/arbor-final-implementation') { throw 'Unexpected deployment branch.' }
    Run-Native 'git' @('merge-base','--is-ancestor',$ExpectedProductionSourceCommit,$head)
    $remoteRef = & git ls-remote --exit-code origin "refs/heads/$branch"
    if ($LASTEXITCODE -ne 0 -or -not $remoteRef -or $head -ne ($remoteRef -split '\s+')[0]) { throw 'Commit and push this exact branch before deployment.' }
    if (-not (Test-Path 'public/assets/vendor/pdfjs/pdf.min.mjs') -or -not (Test-Path 'public/assets/vendor/pdfjs/pdf.worker.min.mjs') -or -not (Test-Path 'public/assets/vendor/pdfjs/wasm/openjpeg_nowasm_fallback.js') -or -not (Test-Path 'public/assets/vendor/pdfjs/wasm/openjpeg.wasm')) {
        $env:NODE_USE_ENV_PROXY = '1'
        Run-Native 'node' @('scripts/prepare-pdfjs-runtime.mjs')
    }
    Run-Native 'node' @('scripts/verify-pdfjs-runtime.mjs')
    Run-Native 'node' @('--test','tests/FOCUSED_062.mjs','tests/MARATHON_061.mjs','tests/ENCEPHALON_OFFLINE_BOOKS_001_runtime.mjs','tests/FOCUSED_059.mjs','tests/MARATHON_057.mjs','tests/MARATHON_058.mjs','tests/STABILIZATION_060.mjs','tests/STABILIZATION_060_workerd.mjs','tests/AI_CONNECTOR_001_security.mjs','tests/AI_CONNECTOR_001_sdk.mjs','tests/AI_CONNECTOR_001_application.mjs','tests/AI_CONNECTOR_001_workerd.mjs','tests/AI_CONNECTOR_002_admin.mjs','tests/AI_CONNECTOR_002_native.mjs','tests/AI_CONNECTOR_003_staging.mjs','tests/AI_CONNECTOR_005_learning.mjs','tests/AI_CONNECTOR_006_device.mjs','tests/AI_CONNECTOR_006_device_workerd.mjs','tests/AI_CONNECTOR_006_readiness.mjs','tests/AI_CONNECTOR_009_finance.mjs','tests/AI_CONNECTOR_010_delegation.mjs','tests/AI_CONNECTOR_011_content.mjs','tests/AI_CONNECTOR_013_transport.mjs')
    Run-Native 'node' @('--test','--test-concurrency=1','tests/ARBOR_FINAL_046_sources.mjs','tests/SHARED_CLOUD_047.mjs','tests/AI_CONNECTOR_014_reliability.mjs','tests/AI_CONNECTOR_014_cover_management.mjs','tests/AI_CONNECTOR_014_cover_runtime.mjs','tests/AI_CONNECTOR_014_native.mjs','tests/AI_CONNECTOR_014_workerd.mjs','tests/AI_CONNECTOR_015_cover_recovery.mjs','tests/LEARNING_LESSONS_052.mjs','tests/LEARNING_LESSONS_052_workerd.mjs','tests/ENCEPHALON_PRESENTATION_053.mjs','tests/ENCEPHALON_PRESENTATION_053_workerd.mjs','tests/LEARNING_CONSENT_044_worker.mjs','tests/LEARNING_LESSONS_054.mjs','tests/RECOVERY_ONBOARDING_055.mjs','tests/RECOVERY_ONBOARDING_055_workerd.mjs')
    Run-Native 'node' @('--test','--test-concurrency=1','tests/LEARNING_LESSONS_054_workerd.mjs')
    Run-Native 'node' @('node_modules/wrangler/bin/wrangler.js','deploy','--dry-run','--config','wrangler.mahasiswa.jsonc')
    $latest = Read-ActiveDeployment
    if ($latest.id -ne $currentDeployment.id -or $latest.versions[0].version_id -ne $ExpectedProductionVersion) { throw 'Another production deployment occurred during checks. Reconcile it before continuing.' }
    $latestSettings = Read-Cloudflare 'settings'
    if ((Binding-Snapshot $before) -cne (Binding-Snapshot $latestSettings)) { throw 'Production settings changed during checks. Reconcile before deploying.' }
    Assert-Cron (Read-Cloudflare 'schedules') $beforeSchedules.schedules.cron
    try { Run-Native 'node' @('node_modules/wrangler/bin/wrangler.js','deploy','--config','wrangler.mahasiswa.jsonc','--keep-vars','--message',"Arbor final implementation $head") }
    catch { throw "Wrangler stopped after a deployment attempt; production may already have changed. Do not rerun the upload. Reconcile with scripts/Recover-ArborMarathon061.ps1 -ExpectedDeployedCommit $head -ExpectedRuntimeBuild $ExpectedRuntimeBuild. $($_.Exception.Message)" }
    $active = Read-ActiveDeployment
    $activeVersion = $active.versions[0].version_id
    if ($active.id -eq $currentDeployment.id -or $activeVersion -eq $ExpectedProductionVersion) { throw 'Wrangler returned, but a new active deployment/version is not verified.' }
    Assert-VersionSource $activeVersion $head
    $after = Read-Cloudflare 'settings'
    if ((Binding-Snapshot $before) -cne (Binding-Snapshot $after)) { throw 'Post-deploy binding/variable/secret-name snapshot differs. Investigate before claiming verification.' }
    Assert-Cron (Read-Cloudflare 'schedules') $beforeSchedules.schedules.cron
    Assert-PublicDeployment $active $activeVersion
    Write-Host "Verified deployment and assets: https://mahasiswa.arborvitae.workers.dev ; commit: $head ; version: $activeVersion ; deployment: $($active.id)"
    Write-Host 'Production registration/payment, authorized music, provider access and authenticated PDF rendering need separate acceptance; fixture tests and asset hashes do not prove them.'
} finally {
    $env:TEMP = $previousTemp; $env:TMP = $previousTmp; $env:npm_config_cache = $previousCache; $env:NODE_USE_ENV_PROXY = $previousProxyMode
    foreach ($name in $priorBuildEnvironment.Keys) { [Environment]::SetEnvironmentVariable($name,$priorBuildEnvironment[$name],'Process') }
    Set-Location $oldLocation
}
