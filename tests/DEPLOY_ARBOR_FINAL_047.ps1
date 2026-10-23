$ErrorActionPreference = 'Stop'
$sourceRepo = Split-Path $PSScriptRoot -Parent
$fixtureRepo = Join-Path ([IO.Path]::GetTempPath()) "arbor-deploy-fixture-$([guid]::NewGuid().ToString('N'))"
$priorEnvironment = @{}
foreach ($name in @('CLOUDFLARE_ACCOUNT_ID','CLOUDFLARE_API_TOKEN','TEMP','TMP','npm_config_cache','NODE_USE_ENV_PROXY')) {
    $priorEnvironment[$name] = [Environment]::GetEnvironmentVariable($name, 'Process')
}
$oldVersion = '6b2d1731-8883-4176-9eff-6014c55ef251'
$newVersion = '20000000-0000-4000-8000-000000000002'
$sourceCommit = '4ee6120cce36cab9dcc0faf7410f79ba22487fdf'
$newCommit = 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'
$previousFixtureState = Get-Variable ArborDeployFixtureState -Scope Global -ErrorAction SilentlyContinue
$previousFixtureValue = if ($previousFixtureState) { $previousFixtureState.Value } else { $null }
$global:ArborDeployFixtureState = @{
    oldVersion=$oldVersion;newVersion=$newVersion;sourceCommit=$sourceCommit;newCommit=$newCommit;fixtureRepo=$fixtureRepo
}

function git {
    $global:LASTEXITCODE = 0
    switch ($args[0]) {
        'rev-parse' { return $global:ArborDeployFixtureState.newCommit }
        'status' {
            if ($global:ArborDeployFixtureState.scenario -eq 'dirty') { return ' M worker/index.js' }
            if ($global:ArborDeployFixtureState.scenario -eq 'status-error') { $global:LASTEXITCODE = 1 }
            return
        }
        'branch' { if ($global:ArborDeployFixtureState.scenario -eq 'branch') { return 'main' }; return 'feat/arbor-final-implementation' }
        'merge-base' { if ($global:ArborDeployFixtureState.scenario -eq 'ancestry') { $global:LASTEXITCODE = 1 }; return }
        'ls-remote' { return "$($global:ArborDeployFixtureState.newCommit)`trefs/heads/feat/arbor-final-implementation" }
        default { throw "Unexpected fixture git command: $($args[0])" }
    }
}
function node {
    $global:LASTEXITCODE = 0
    if ($args[0] -eq 'scripts/prepare-pdfjs-runtime.mjs') {
        $global:ArborDeployFixtureState.ranBootstrap = $true
        if ($global:ArborDeployFixtureState.scenario -eq 'wasm-bootstrap-error') { $global:LASTEXITCODE = 1; return }
        Set-Content "$fixtureRepo/public/assets/vendor/pdfjs/wasm/openjpeg.wasm" 'fixture prepared wasm'
        return
    }
    if ($args[0] -eq 'scripts/verify-pdfjs-runtime.mjs') {
        $global:ArborDeployFixtureState.ranRuntimeGate = $true
        if ($global:ArborDeployFixtureState.scenario -eq 'runtime-check') { $global:LASTEXITCODE = 1 }
        return
    }
    if ($args[0] -eq '--test') {
        if ('tests/LEARNING_LESSONS_054_workerd.mjs' -in $args) {
            $testFiles = @($args | Where-Object { $_ -like 'tests/*' })
            if ($testFiles.Count -ne 1 -or '--test-concurrency=1' -notin $args) { throw 'The 200 MiB workerd test must run in its own serial process.' }
            if (-not $global:ArborDeployFixtureState.ranSuites) { throw 'Run the standard source suite before the isolated large HTML test.' }
            $global:ArborDeployFixtureState.ranLargeHtmlGate = $true
            if ($global:ArborDeployFixtureState.scenario -eq 'large-html-fails') { $global:LASTEXITCODE = 1 }
            return
        }
        if ('tests/MARATHON_057.mjs' -in $args) {
            foreach ($required in @('tests/FOCUSED_062.mjs','tests/FOCUSED_059.mjs','tests/MARATHON_058.mjs','tests/AI_CONNECTOR_001_security.mjs','tests/AI_CONNECTOR_010_delegation.mjs','tests/AI_CONNECTOR_013_transport.mjs')) { if ($required -notin $args) { throw 'Missing marathon security suite.' } }
            $global:ArborDeployFixtureState.ranMarathonGate = $true
            if ($global:ArborDeployFixtureState.scenario -eq 'tests') { $global:LASTEXITCODE = 1 }
            return
        }
        if ('tests/SHARED_CLOUD_047.mjs' -notin $args -or 'tests/ARBOR_FINAL_046_sources.mjs' -notin $args -or 'tests/LEARNING_LESSONS_052.mjs' -notin $args -or 'tests/LEARNING_LESSONS_052_workerd.mjs' -notin $args -or 'tests/ENCEPHALON_PRESENTATION_053.mjs' -notin $args -or 'tests/ENCEPHALON_PRESENTATION_053_workerd.mjs' -notin $args -or 'tests/LEARNING_CONSENT_044_worker.mjs' -notin $args -or 'tests/LEARNING_LESSONS_054.mjs' -notin $args -or 'tests/RECOVERY_ONBOARDING_055.mjs' -notin $args -or 'tests/RECOVERY_ONBOARDING_055_workerd.mjs' -notin $args) { throw 'Required source and lesson suites must run.' }
        $global:ArborDeployFixtureState.ranSuites = $true
        if ($global:ArborDeployFixtureState.scenario -eq 'tests') { $global:LASTEXITCODE = 1 }
        return
    }
    if ('--dry-run' -in $args) { return }
    if ('deploy' -in $args) {
        if (-not $global:ArborDeployFixtureState.ranSuites -or -not $global:ArborDeployFixtureState.ranRuntimeGate -or -not $global:ArborDeployFixtureState.ranMarathonGate -or -not $global:ArborDeployFixtureState.ranLargeHtmlGate -or '--keep-vars' -notin $args) { throw 'Unsafe fixture deployment arguments.' }
        $global:ArborDeployFixtureState.deployed = $true
        if ($global:ArborDeployFixtureState.scenario -eq 'partial-triggers') { $global:LASTEXITCODE = 1 }
        return
    }
    throw 'Unexpected fixture node command.'
}
function Invoke-RestMethod {
    param([string]$Uri, $Headers, [int]$MaximumRedirection)
    if ($Uri -eq 'https://mahasiswa.arborvitae.workers.dev/api/version') { return @{build_id=if($global:ArborDeployFixtureState.scenario -eq 'build'){'STALE'}else{'ARBOR-FOCUSED-062-RC1'}} }
    if ($MaximumRedirection -ne 0 -or -not $Uri.StartsWith('https://api.cloudflare.com/')) { throw 'Unexpected fixture API request.' }
    if ($Uri.EndsWith('/settings')) {
        $global:ArborDeployFixtureState.settingsReads++
        $bindings = @([pscustomobject]@{name='ACMS_USER_ASSETS';type='r2_bucket';bucket_name='acms-user-assets-production'})
        if ($global:ArborDeployFixtureState.scenario -ne 'notes-secret') { $bindings += [pscustomobject]@{name='AV_CONNECTOR_SESSION_KEY';type='secret_text'} }
        if (($global:ArborDeployFixtureState.scenario -eq 'settings-race' -and $global:ArborDeployFixtureState.settingsReads -ge 2) -or ($global:ArborDeployFixtureState.scenario -eq 'bindings' -and $global:ArborDeployFixtureState.deployed)) { $bindings[0].bucket_name = 'different-bucket' }
        if ($global:ArborDeployFixtureState.scenario -eq 'partial-shared-cloud') { $bindings += @{name='AV_SHARED_CLOUD_ENABLED';type='plain_text';text='true'} }
        return @{success=$true;result=@{bindings=$bindings}}
    }
    if ($Uri.EndsWith('/deployments')) {
        $global:ArborDeployFixtureState.deploymentReads++
        $changed = $global:ArborDeployFixtureState.deployed -and $global:ArborDeployFixtureState.scenario -ne 'stale'
        $id = if ($changed) {'new-deployment'} else {'old-deployment'}
        if (($global:ArborDeployFixtureState.scenario -eq 'race' -and $global:ArborDeployFixtureState.deploymentReads -eq 2) -or ($global:ArborDeployFixtureState.scenario -eq 'final-race' -and $global:ArborDeployFixtureState.deploymentReads -ge 4) -or ($global:ArborDeployFixtureState.scenario -eq 'verify-assets-race' -and $global:ArborDeployFixtureState.deploymentReads -ge 2)) { $id = 'concurrent-deployment' }
        $version = if ($changed) {$global:ArborDeployFixtureState.newVersion} else {$global:ArborDeployFixtureState.oldVersion}
        if ($global:ArborDeployFixtureState.scenario -eq 'version') { $version = 'unexpected-version' }
        $percentage = if ($global:ArborDeployFixtureState.scenario -eq 'traffic') {50} else {100}
        return @{success=$true;result=@{deployments=@(@{id=$id;versions=@(@{version_id=$version;percentage=$percentage})})}}
    }
    if ($Uri.EndsWith('/schedules')) {
        $crons = @('* * * * *','17 2 * * *','23 * * * *')
        if ($global:ArborDeployFixtureState.scenario -eq 'cron' -or ($global:ArborDeployFixtureState.scenario -eq 'cron-after' -and $global:ArborDeployFixtureState.deployed)) { $crons = @('0 0 * * *') }
        return @{success=$true;result=@{schedules=@($crons | ForEach-Object {@{cron=$_}})}}
    }
    if ($Uri.Contains('/versions/')) {
        $version = $Uri.Split('/')[-1]
        $commit = if ($version -eq $global:ArborDeployFixtureState.newVersion) {$global:ArborDeployFixtureState.newCommit} else {$global:ArborDeployFixtureState.sourceCommit}
        if ($global:ArborDeployFixtureState.scenario -eq 'source' -or ($global:ArborDeployFixtureState.scenario -eq 'source-after' -and $global:ArborDeployFixtureState.deployed)) { $commit = 'wrong-source' }
        return @{success=$true;result=@{id=$version;annotations=@{'workers/message'="Arbor final implementation $commit"}}}
    }
    throw 'Unexpected fixture API path.'
}
function Invoke-WebRequest {
    param([string]$Uri, [int]$MaximumRedirection, $Headers, [string]$OutFile, [switch]$PassThru)
    if ($MaximumRedirection -ne 0 -or -not $Uri.StartsWith('https://mahasiswa.arborvitae.workers.dev/')) { throw 'Unexpected fixture asset request.' }
    if ($OutFile) {
        $asset = ([uri]$Uri).AbsolutePath.TrimStart('/')
        if (-not $asset) { $asset = 'index.html' }
        Copy-Item -LiteralPath (Join-Path "$($global:ArborDeployFixtureState.fixtureRepo)/public" $asset) -Destination $OutFile
        if ($global:ArborDeployFixtureState.scenario -in @('asset','verify-assets-stale')) { Set-Content -LiteralPath $OutFile -Value 'stale asset' }
        if ($global:ArborDeployFixtureState.scenario -in @('asset-worker','verify-assets-worker-stale') -and $asset -eq 'assets/vendor/pdfjs/pdf.worker.min.mjs') { Set-Content -LiteralPath $OutFile -Value 'stale worker' }
        if ($global:ArborDeployFixtureState.scenario -eq 'portal-stale' -and $asset -eq 'assets/arbor-portal.js') { Set-Content -LiteralPath $OutFile -Value 'stale portal' }
        if ($global:ArborDeployFixtureState.scenario -eq 'entry-stale' -and $asset -eq 'index.html') { Set-Content -LiteralPath $OutFile -Value 'stale entry' }
        foreach ($entry in @(@{scenario='portal-logo-stale';asset='assets/portal-057/arbor_vitae_logo.png'},@{scenario='productivity-stale';asset='assets/ai-connector-productivity.js'},@{scenario='schedule-stale';asset='assets/arbor-calendar-schedule.js'},@{scenario='vault-stale';asset='assets/privacy-vault.js'})) {
            if ($global:ArborDeployFixtureState.scenario -eq $entry.scenario -and $asset -eq $entry.asset) { Set-Content -LiteralPath $OutFile -Value 'stale marathon asset' }
        }
        if ($global:ArborDeployFixtureState.scenario -eq 'recovery-ui-stale' -and $asset -eq 'assets/arbor-recovery-onboarding.js') { Set-Content -LiteralPath $OutFile -Value 'stale recovery' }
        if ($global:ArborDeployFixtureState.scenario -eq 'universal-music-stale' -and $asset -eq 'assets/settings-music.js') { Set-Content -LiteralPath $OutFile -Value 'stale music' }
        if ($global:ArborDeployFixtureState.scenario -eq 'description-stale' -and $asset -eq 'assets/arbor-library-presentation.js') { Set-Content -LiteralPath $OutFile -Value 'stale description disclosure' }
        if ($global:ArborDeployFixtureState.scenario -eq 'description-css-stale' -and $asset -eq 'assets/arbor-library-catalog.css') { Set-Content -LiteralPath $OutFile -Value 'stale description clamp' }
        if ($global:ArborDeployFixtureState.scenario -eq 'mobile-drag-stale' -and $asset -eq 'assets/login-mobile-anchor.css') { Set-Content -LiteralPath $OutFile -Value 'stale mobile pointer events' }
        if ($global:ArborDeployFixtureState.scenario -eq 'anime-loader-stale' -and $asset -eq 'assets/anime-runtime-loader-hotfix7b.js') { Set-Content -LiteralPath $OutFile -Value 'stale mobile CSS cache key' }
        if ($global:ArborDeployFixtureState.scenario -eq 'classification-stale' -and $asset -eq 'assets/classification-r7-hotfix4.js') { Set-Content -LiteralPath $OutFile -Value 'stale finance lifecycle' }
        if ($global:ArborDeployFixtureState.scenario -eq 'reader-stale' -and $asset -eq 'assets/arbor-document-reader.js') { Set-Content -LiteralPath $OutFile -Value 'stale reader cache recovery' }
        if ($global:ArborDeployFixtureState.scenario -eq 'reader-catalog-stale' -and $asset -eq 'assets/arbor-library-catalog.js') { Set-Content -LiteralPath $OutFile -Value 'stale catalog runtime warmup' }
        if ($global:ArborDeployFixtureState.scenario -eq 'icon-stale' -and $asset -eq 'assets/library-cover-butterfly-053.png') { Set-Content -LiteralPath $OutFile -Value 'stale icon' }
        if ($global:ArborDeployFixtureState.scenario -eq 'offline-stale' -and $asset -eq 'assets/arbor-library-offline.js') { Set-Content -LiteralPath $OutFile -Value 'stale offline adapter' }
        if ($global:ArborDeployFixtureState.scenario -eq 'picker-stale' -and $asset -eq 'assets/arbor-library-cover-picker.js') { Set-Content -LiteralPath $OutFile -Value 'stale picker' }
        if ($global:ArborDeployFixtureState.scenario -eq 'runtime-cache-stale' -and $asset -eq 'service-worker.js') { Set-Content -LiteralPath $OutFile -Value 'stale runtime cache' }
        $type = if ($asset.EndsWith('.html')) {'text/html'} elseif ($asset.EndsWith('.css')) {'text/css'} elseif ($asset.EndsWith('.png')) {'image/png'} elseif ($asset.EndsWith('.webp')) {'image/webp'} elseif ($asset.EndsWith('.wasm')) {'application/wasm'} else {'text/javascript'}
        if ($global:ArborDeployFixtureState.scenario -eq 'worker-mime' -and $asset -eq 'assets/vendor/pdfjs/pdf.worker.min.mjs') { $type = 'text/html' }
        if ($global:ArborDeployFixtureState.scenario -eq 'icon-mime' -and $asset -eq 'assets/library-cover-butterfly-053.png') { $type = 'text/html' }
        if ($global:ArborDeployFixtureState.scenario -eq 'wasm-mime' -and $asset.EndsWith('openjpeg.wasm')) { $type = 'text/html' }
        $responseHeaders=@{'Content-Type'=$type}
        if ($asset -eq 'assets/vendor/pdfjs/pdf.worker.min.mjs' -and $global:ArborDeployFixtureState.scenario -ne 'worker-csp') { $responseHeaders['Content-Security-Policy']="default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; connect-src 'self'" }
        return @{Headers=$responseHeaders}
    }
    return @{StatusCode=200}
}
function New-Object {
    param([string]$TypeName, [object[]]$ArgumentList)
    if ($TypeName -eq 'System.Net.Http.HttpClientHandler') { return [pscustomobject]@{AllowAutoRedirect=$false;UseCookies=$false} }
    if ($TypeName -ne 'System.Net.Http.HttpClient' -or $ArgumentList[0].AllowAutoRedirect -or $ArgumentList[0].UseCookies) { throw 'Unexpected fixture HTTP client.' }
    $client = [pscustomobject]@{Timeout=[TimeSpan]::FromSeconds(20);DefaultRequestHeaders=[System.Net.Http.HttpRequestMessage]::new().Headers}
    $client | Add-Member ScriptMethod GetAsync {
        param([uri]$Target, $Completion)
        if ($Target.GetLeftPart([UriPartial]::Authority) -cne 'https://mahasiswa.arborvitae.workers.dev' -or $this.DefaultRequestHeaders.Authorization) { throw 'Unexpected public request or credential forwarding.' }
        $global:ArborDeployFixtureState.publicReads++
        $scenario = $global:ArborDeployFixtureState.scenario
        $response = [System.Net.Http.HttpResponseMessage]::new([System.Net.HttpStatusCode]::OK)
        $response.Content = [System.Net.Http.ByteArrayContent]::new([byte[]]@())
        $type = switch ($Target.AbsolutePath) {
            '/.well-known/oauth-protected-resource' {'application/json'}
            '/assets/arbor-pdf-highlights.js' {'text/javascript'}
            default {'text/html'}
        }
        if ($scenario -eq 'smoke-type') { $type = 'text/plain' }
        if ($scenario -eq 'smoke-error') { $response.StatusCode = [System.Net.HttpStatusCode]::ServiceUnavailable }
        $response.Content.Headers.ContentType = [System.Net.Http.Headers.MediaTypeHeaderValue]::new($type)
        if ($Target.AbsolutePath -eq '/copyright-report.html' -and $scenario -in @('canonical','verify-assets-canonical','redirect-external','redirect-path','redirect-http','redirect-query','redirect-fragment','redirect-userinfo','redirect-loop')) {
            $response.StatusCode = [System.Net.HttpStatusCode]::TemporaryRedirect
            $location = switch ($scenario) {
                'redirect-external' {'https://example.invalid/copyright-report'}
                'redirect-path' {'/login'}
                'redirect-http' {'http://mahasiswa.arborvitae.workers.dev/copyright-report'}
                'redirect-query' {'/copyright-report?unexpected=1'}
                'redirect-fragment' {'/copyright-report#unexpected'}
                'redirect-userinfo' {'https://user@mahasiswa.arborvitae.workers.dev/copyright-report'}
                default {'/copyright-report'}
            }
            $response.Headers.Location = [uri]::new($location,[UriKind]::RelativeOrAbsolute)
        }
        if ($Target.AbsolutePath -eq '/copyright-report' -and $scenario -eq 'redirect-loop') {
            $response.StatusCode = [System.Net.HttpStatusCode]::TemporaryRedirect
            $response.Headers.Location = [uri]::new('/copyright-report',[UriKind]::Relative)
        }
        return [System.Threading.Tasks.Task]::FromResult[System.Net.Http.HttpResponseMessage]($response)
    }
    $client | Add-Member ScriptMethod Dispose {}
    return $client
}

try {
    foreach ($directory in @('scripts','config','node_modules/wrangler/bin','public/assets/vendor/pdfjs/wasm')) {
        New-Item -ItemType Directory -Force -Path (Join-Path $fixtureRepo $directory) | Out-Null
    }
    Copy-Item "$sourceRepo/scripts/Deploy-ArborFinal.ps1" "$fixtureRepo/scripts/Deploy-ArborFinal.ps1"
    Copy-Item "$sourceRepo/config/deployment-assets.json" "$fixtureRepo/config/deployment-assets.json"
    Copy-Item "$sourceRepo/wrangler.mahasiswa.jsonc" "$fixtureRepo/wrangler.mahasiswa.jsonc"
    Set-Content "$fixtureRepo/node_modules/wrangler/bin/wrangler.js" 'fixture'
    foreach ($asset in (Get-Content "$sourceRepo/config/deployment-assets.json" -Raw | ConvertFrom-Json)) {
        $assetDirectory = if ($asset -in @('index.html','service-worker.js')) { "$fixtureRepo/public" } else { "$fixtureRepo/public/assets" }
        New-Item -ItemType Directory -Force -Path (Split-Path (Join-Path $assetDirectory $asset) -Parent) | Out-Null
        Set-Content (Join-Path $assetDirectory $asset) "fixture $asset"
    }
    $env:CLOUDFLARE_ACCOUNT_ID = 'be3b4d7ec6dec24de1474c8dfe2045bc'
    $env:CLOUDFLARE_API_TOKEN = 'fixture-token-not-a-credential'
    $cases = @(
        @{name='verify';verify=$true;error='';deployed=$false}
        @{name='partial-shared-cloud';error='Partial Shared Cloud must remain disabled';deployed=$false}
        @{name='pass';error='';deployed=$true}
        @{name='large-html-fails';error='node failed';deployed=$false}
        @{name='partial-triggers';error='Recover-ArborMarathon061.ps1';deployed=$true}
        @{name='build';error='Production build differs';deployed=$true}
        @{name='portal-stale';error='Production asset content differs';deployed=$true}
        @{name='entry-stale';error='Production asset content differs: index.html';deployed=$true}
        @{name='recovery-ui-stale';error='Production asset content differs';deployed=$true}
        @{name='universal-music-stale';error='Production asset content differs';deployed=$true}
        @{name='description-stale';error='Production asset content differs: arbor-library-presentation.js';deployed=$true}
        @{name='description-css-stale';error='Production asset content differs: arbor-library-catalog.css';deployed=$true}
        @{name='mobile-drag-stale';error='Production asset content differs: login-mobile-anchor.css';deployed=$true}
        @{name='anime-loader-stale';error='Production asset content differs: anime-runtime-loader-hotfix7b.js';deployed=$true}
        @{name='classification-stale';error='Production asset content differs: classification-r7-hotfix4.js';deployed=$true}
        @{name='reader-stale';error='Production asset content differs: arbor-document-reader.js';deployed=$true}
        @{name='reader-catalog-stale';error='Production asset content differs: arbor-library-catalog.js';deployed=$true}
        @{name='version';error='Production changed';deployed=$false}
        @{name='traffic';error='100% traffic';deployed=$false}
        @{name='source';error='source metadata differs';deployed=$false}
        @{name='cron';error='cron differs';deployed=$false}
        @{name='dirty';error='clean committed';deployed=$false}
        @{name='status-error';error='clean committed';deployed=$false}
        @{name='branch';error='Unexpected deployment branch';deployed=$false}
        @{name='ancestry';error='git failed';deployed=$false}
        @{name='tests';error='node failed';deployed=$false}
        @{name='race';error='Another production deployment';deployed=$false}
        @{name='settings-race';error='settings changed';deployed=$false}
        @{name='stale';error='new active deployment/version';deployed=$true}
        @{name='source-after';error='source metadata differs';deployed=$true}
        @{name='bindings';error='snapshot differs';deployed=$true}
        @{name='cron-after';error='cron differs';deployed=$true}
        @{name='asset';error='asset content differs';deployed=$true}
        @{name='final-race';error='changed during asset verification';deployed=$true}
        @{name='verify-version';verify=$true;scenario='version';error='Production changed';deployed=$false}
        @{name='canonical';error='';deployed=$true}
        @{name='redirect-external';error='Unexpected copyright-report redirect';deployed=$true}
        @{name='redirect-path';error='Unexpected copyright-report redirect';deployed=$true}
        @{name='redirect-http';error='Unexpected copyright-report redirect';deployed=$true}
        @{name='redirect-query';error='Unexpected copyright-report redirect';deployed=$true}
        @{name='redirect-fragment';error='Unexpected copyright-report redirect';deployed=$true}
        @{name='redirect-userinfo';error='Unexpected copyright-report redirect';deployed=$true}
        @{name='redirect-loop';error='HTTP 307';deployed=$true}
        @{name='smoke-type';error='content type differs';deployed=$true}
        @{name='smoke-error';error='HTTP 503';deployed=$true}
        @{name='verify-assets';assets=$true;error='';deployed=$false}
        @{name='verify-assets-canonical';assets=$true;error='';deployed=$false}
        @{name='verify-assets-stale';assets=$true;error='asset content differs';deployed=$false}
        @{name='verify-assets-race';assets=$true;error='changed during asset verification';deployed=$false}
        @{name='asset-worker';error='asset content differs: vendor/pdfjs/pdf.worker.min.mjs';deployed=$true}
        @{name='verify-assets-worker-stale';assets=$true;error='asset content differs: vendor/pdfjs/pdf.worker.min.mjs';deployed=$false}
        @{name='worker-mime';assets=$true;error='asset content type differs: vendor/pdfjs/pdf.worker.min.mjs';deployed=$false}
        @{name='wasm-mime';assets=$true;error='asset content type differs: vendor/pdfjs/wasm/openjpeg.wasm';deployed=$false}
        @{name='worker-csp';assets=$true;error='PDF worker CSP differs';deployed=$false}
        @{name='notes-secret';error='Notes wrapping secret is missing';deployed=$false}
        @{name='missing-guard';error='reviewed deployment receipt';deployed=$false}
        @{name='missing-wasm';error='';deployed=$true}
        @{name='wasm-bootstrap-error';error='node failed';deployed=$false}
        @{name='runtime-check';error='node failed';deployed=$false}
        @{name='runtime-cache-stale';assets=$true;error='asset content differs: service-worker.js';deployed=$false}
        @{name='offline-stale';assets=$true;error='asset content differs: arbor-library-offline.js';deployed=$false}
        @{name='picker-stale';assets=$true;error='asset content differs: arbor-library-cover-picker.js';deployed=$false}
        @{name='icon-stale';assets=$true;error='asset content differs: library-cover-butterfly-053.png';deployed=$false}
        @{name='icon-mime';assets=$true;error='asset content type differs: library-cover-butterfly-053.png';deployed=$false}
        @{name='portal-logo-stale';assets=$true;error='asset content differs: portal-057/arbor_vitae_logo.png';deployed=$false}
        @{name='productivity-stale';assets=$true;error='asset content differs: ai-connector-productivity.js';deployed=$false}
        @{name='schedule-stale';assets=$true;error='asset content differs: arbor-calendar-schedule.js';deployed=$false}
        @{name='vault-stale';assets=$true;error='asset content differs: privacy-vault.js';deployed=$false}
    )
    foreach ($case in $cases) {
        $global:ArborDeployFixtureState.scenario = if ($case.scenario) {$case.scenario} else {$case.name}
        $global:ArborDeployFixtureState.deployed = $false
        $global:ArborDeployFixtureState.ranSuites = $false
        $global:ArborDeployFixtureState.ranLargeHtmlGate = $false
        $global:ArborDeployFixtureState.ranRuntimeGate = $false
        $global:ArborDeployFixtureState.ranMarathonGate = $false
        $global:ArborDeployFixtureState.ranBootstrap = $false
        Set-Content "$fixtureRepo/public/assets/vendor/pdfjs/wasm/openjpeg.wasm" 'fixture wasm'
        if ($case.name -in @('missing-wasm','wasm-bootstrap-error')) { Remove-Item "$fixtureRepo/public/assets/vendor/pdfjs/wasm/openjpeg.wasm" }
        $global:ArborDeployFixtureState.settingsReads = 0
        $global:ArborDeployFixtureState.deploymentReads = 0
        $global:ArborDeployFixtureState.publicReads = 0
        $failure = ''
        $arguments = @{ExpectedProductionVersion=$oldVersion;ExpectedProductionSourceCommit=$sourceCommit}
        if ($case.name -eq 'missing-guard') { $arguments = @{} }
        if ($case.verify) { $arguments.VerifyOnly = $true }
        if ($case.assets) { $arguments.VerifyAssets = $true }
        try { & "$fixtureRepo/scripts/Deploy-ArborFinal.ps1" @arguments 6>$null | Out-Null }
        catch { $failure = $_.Exception.Message }
        if (($case.error -and -not $failure.Contains($case.error)) -or (-not $case.error -and $failure)) { throw "Case $($case.name) failed: $failure" }
        if ($global:ArborDeployFixtureState.deployed -ne $case.deployed) { throw "Case $($case.name) reached an unexpected deployment state." }
        if ($case.name -in @('missing-wasm','wasm-bootstrap-error') -and -not $global:ArborDeployFixtureState.ranBootstrap) { throw 'Missing WASM must reach the pinned runtime bootstrap.' }
        if ($case.assets -and -not $case.error -and ($global:ArborDeployFixtureState.publicReads -lt 4 -or $global:ArborDeployFixtureState.ranSuites)) { throw "Case $($case.name) did not perform read-only asset verification." }
        foreach ($name in @('TEMP','TMP','npm_config_cache','NODE_USE_ENV_PROXY')) {
            if ([Environment]::GetEnvironmentVariable($name,'Process') -cne $priorEnvironment[$name]) { throw "Case $($case.name) did not restore $name." }
        }
        Write-Host "PASS $($case.name)"
    }
    Write-Host "$($cases.Count) deployment fixture cases passed. No real provider, Cloudflare or Wrangler deployment was used."
} finally {
    foreach ($name in $priorEnvironment.Keys) { [Environment]::SetEnvironmentVariable($name, $priorEnvironment[$name], 'Process') }
    if ($previousFixtureState) { $global:ArborDeployFixtureState = $previousFixtureValue }
    else { Remove-Variable ArborDeployFixtureState -Scope Global }
    if (Test-Path $fixtureRepo) { Remove-Item -LiteralPath $fixtureRepo -Recurse -Force }
}
