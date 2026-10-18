$ErrorActionPreference = 'Stop'
$sourceRepo = Split-Path $PSScriptRoot -Parent
$fixtureRepo = Join-Path ([IO.Path]::GetTempPath()) "arbor-deploy-fixture-$([guid]::NewGuid().ToString('N'))"
$priorEnvironment = @{}
foreach ($name in @('CLOUDFLARE_ACCOUNT_ID','CLOUDFLARE_API_TOKEN','TEMP','TMP','npm_config_cache','NODE_USE_ENV_PROXY')) {
    $priorEnvironment[$name] = [Environment]::GetEnvironmentVariable($name, 'Process')
}
$oldVersion = '1d9ef91b-ffec-4412-81b5-47da038fbc43'
$newVersion = '20000000-0000-4000-8000-000000000002'
$sourceCommit = '6e37cb656f90296f2686d144530cb18bbd430231'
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
    if ($args[0] -eq '--test') {
        if ('tests/SHARED_CLOUD_047.mjs' -notin $args -or 'tests/ARBOR_FINAL_046_sources.mjs' -notin $args) { throw 'Both source suites must run.' }
        $global:ArborDeployFixtureState.ranSuites = $true
        if ($global:ArborDeployFixtureState.scenario -eq 'tests') { $global:LASTEXITCODE = 1 }
        return
    }
    if ('--dry-run' -in $args) { return }
    if ('deploy' -in $args) {
        if (-not $global:ArborDeployFixtureState.ranSuites -or '--keep-vars' -notin $args) { throw 'Unsafe fixture deployment arguments.' }
        $global:ArborDeployFixtureState.deployed = $true
        return
    }
    throw 'Unexpected fixture node command.'
}
function Invoke-RestMethod {
    param([string]$Uri, $Headers, [int]$MaximumRedirection)
    if ($MaximumRedirection -ne 0 -or -not $Uri.StartsWith('https://api.cloudflare.com/')) { throw 'Unexpected fixture API request.' }
    if ($Uri.EndsWith('/settings')) {
        $global:ArborDeployFixtureState.settingsReads++
        $bindings = @([pscustomobject]@{name='ACMS_USER_ASSETS';type='r2_bucket';bucket_name='acms-user-assets-production'})
        if (($global:ArborDeployFixtureState.scenario -eq 'settings-race' -and $global:ArborDeployFixtureState.settingsReads -ge 2) -or ($global:ArborDeployFixtureState.scenario -eq 'bindings' -and $global:ArborDeployFixtureState.deployed)) { $bindings[0].bucket_name = 'different-bucket' }
        return @{success=$true;result=@{bindings=$bindings}}
    }
    if ($Uri.EndsWith('/deployments')) {
        $global:ArborDeployFixtureState.deploymentReads++
        $changed = $global:ArborDeployFixtureState.deployed -and $global:ArborDeployFixtureState.scenario -ne 'stale'
        $id = if ($changed) {'new-deployment'} else {'old-deployment'}
        if (($global:ArborDeployFixtureState.scenario -eq 'race' -and $global:ArborDeployFixtureState.deploymentReads -eq 2) -or ($global:ArborDeployFixtureState.scenario -eq 'final-race' -and $global:ArborDeployFixtureState.deploymentReads -ge 4)) { $id = 'concurrent-deployment' }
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
    param([string]$Uri, [int]$MaximumRedirection, $Headers, [string]$OutFile)
    if ($MaximumRedirection -ne 0 -or -not $Uri.StartsWith('https://mahasiswa.arborvitae.workers.dev/')) { throw 'Unexpected fixture asset request.' }
    if ($OutFile) {
        $asset = ([uri]$Uri).AbsolutePath.TrimStart('/')
        Copy-Item -LiteralPath (Join-Path "$($global:ArborDeployFixtureState.fixtureRepo)/public" $asset) -Destination $OutFile
        if ($global:ArborDeployFixtureState.scenario -eq 'asset') { Set-Content -LiteralPath $OutFile -Value 'stale asset' }
        return
    }
    return @{StatusCode=200}
}

try {
    foreach ($directory in @('scripts','node_modules/wrangler/bin','public/assets/vendor/pdfjs/wasm')) {
        New-Item -ItemType Directory -Force -Path (Join-Path $fixtureRepo $directory) | Out-Null
    }
    Copy-Item "$sourceRepo/scripts/Deploy-ArborFinal.ps1" "$fixtureRepo/scripts/Deploy-ArborFinal.ps1"
    Copy-Item "$sourceRepo/wrangler.mahasiswa.jsonc" "$fixtureRepo/wrangler.mahasiswa.jsonc"
    Set-Content "$fixtureRepo/node_modules/wrangler/bin/wrangler.js" 'fixture'
    foreach ($asset in @('arbor-pdf-highlights.js','arbor-library-catalog.js','arbor-document-reader.js','vendor/pdfjs/pdf.min.mjs','vendor/pdfjs/wasm/openjpeg_nowasm_fallback.js')) {
        Set-Content (Join-Path "$fixtureRepo/public/assets" $asset) "fixture $asset"
    }
    $env:CLOUDFLARE_ACCOUNT_ID = 'be3b4d7ec6dec24de1474c8dfe2045bc'
    $env:CLOUDFLARE_API_TOKEN = 'fixture-token-not-a-credential'
    $cases = @(
        @{name='verify';verify=$true;error='';deployed=$false}
        @{name='pass';error='';deployed=$true}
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
    )
    foreach ($case in $cases) {
        $global:ArborDeployFixtureState.scenario = if ($case.scenario) {$case.scenario} else {$case.name}
        $global:ArborDeployFixtureState.deployed = $false
        $global:ArborDeployFixtureState.ranSuites = $false
        $global:ArborDeployFixtureState.settingsReads = 0
        $global:ArborDeployFixtureState.deploymentReads = 0
        $failure = ''
        $arguments = @{}
        if ($case.verify) { $arguments.VerifyOnly = $true }
        try { & "$fixtureRepo/scripts/Deploy-ArborFinal.ps1" @arguments 6>$null | Out-Null }
        catch { $failure = $_.Exception.Message }
        if (($case.error -and -not $failure.Contains($case.error)) -or (-not $case.error -and $failure)) { throw "Case $($case.name) failed: $failure" }
        if ($global:ArborDeployFixtureState.deployed -ne $case.deployed) { throw "Case $($case.name) reached an unexpected deployment state." }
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
