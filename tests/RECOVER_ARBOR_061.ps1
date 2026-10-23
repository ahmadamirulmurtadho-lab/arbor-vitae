$ErrorActionPreference = 'Stop'
$sourceRoot = Split-Path $PSScriptRoot -Parent
$tempRoot = if ($IsWindows) { 'D:\ArborVitae-Development-Cache\temp' } else { [IO.Path]::GetTempPath() }
$fixtureRoot = Join-Path $tempRoot ('arbor-recovery-' + [guid]::NewGuid().ToString('N'))
$previousLocation = Get-Location
$priorEnvironment = @{}
foreach ($name in @('CLOUDFLARE_ACCOUNT_ID','CLOUDFLARE_API_TOKEN')) { $priorEnvironment[$name] = [Environment]::GetEnvironmentVariable($name,'Process') }
$priorFixture = Get-Variable ArborRecoveryFixture -Scope Global -ErrorAction SilentlyContinue
$priorFixtureValue = if ($priorFixture) { $priorFixture.Value } else { $null }
$expectedCommit = 'f85327f3f63c3e08ae4124e89308da6c5a76cc3e'
$versionId = '11111111-1111-4111-8111-111111111111'
$global:ArborRecoveryFixture = @{commit=$expectedCommit;version=$versionId;calls=0;puts=0;verified=0;delays=0;settingsReads=0;deploymentReads=0;scheduleReads=0}
function git {
    $global:LASTEXITCODE = 0
    switch ($args[0]) {
        'status' { if ($global:ArborRecoveryFixture.case -eq 'dirty') { ' M public/index.html' }; return }
        'cat-file' { if ($global:ArborRecoveryFixture.case -eq 'missing-commit') { $global:LASTEXITCODE=1 }; return }
        'diff' { if ($global:ArborRecoveryFixture.case -eq 'different-assets') { $global:LASTEXITCODE=1 }; return }
        default { throw 'Unexpected git operation in recovery.' }
    }
}
function node {
    if ($args.Count -ne 1 -or -not $args[0].EndsWith('verify-pdfjs-runtime.mjs')) { throw 'Recovery must never upload a Worker.' }
    $global:LASTEXITCODE = if ($global:ArborRecoveryFixture.case -eq 'runtime-pins') { 1 } else { 0 }
}
function Start-Sleep { param([int]$Seconds) $global:ArborRecoveryFixture.delays++ }
function Invoke-RestMethod {
    param([string]$Uri,$Headers,[int]$MaximumRedirection,[int]$TimeoutSec,[string]$Method='Get',[string]$ContentType,[string]$Body)
    $s=$global:ArborRecoveryFixture;$s.calls++
    if (-not $Uri.StartsWith('https://api.cloudflare.com/client/v4/accounts/be3b4d7ec6dec24de1474c8dfe2045bc/workers/scripts/mahasiswa/') -or $MaximumRedirection -ne 0 -or $TimeoutSec -ne 20) { throw 'Unexpected recovery request.' }
    if ($s.case -eq 'transient-read' -and $s.calls -eq 1) { throw 'Local network interruption.' }
    if ($s.case -eq 'read-fails') { throw 'Local network unavailable.' }
    if ($s.case -eq 'unauthorized') {
        $exception=[InvalidOperationException]::new('Unauthorized')
        Add-Member -InputObject $exception -NotePropertyName Response -NotePropertyValue ([pscustomobject]@{StatusCode=401})
        throw $exception
    }
    if ($Uri.EndsWith('/schedules') -and $Method -eq 'Put') {
        $s.puts++
        $crons=@($Body | ConvertFrom-Json | ForEach-Object cron | Sort-Object)
        if ($ContentType -cne 'application/json' -or ($crons -join '|') -cne '* * * * *|17 2 * * *|23 * * * *') { throw 'Cron mutation is not the approved set.' }
        if ($s.case -eq 'put-fails') { throw 'Write did not reach server.' }
        $s.crons=@('* * * * *','17 2 * * *','23 * * * *')
        if ($s.case -eq 'put-ambiguous') { throw 'Response lost after write.' }
        return @{success=$true;result=@{}}
    }
    if ($Method -ne 'Get') { throw 'Recovery may only PUT the schedules endpoint.' }
    if ($Uri.EndsWith('/deployments')) {
        $s.deploymentReads++
        $id = if (($s.case -eq 'deployment-race' -and $s.deploymentReads -ge 2) -or ($s.case -eq 'late-race' -and $s.deploymentReads -ge 3)) { 'another-deployment' } else { 'uploaded-deployment' }
        return @{success=$true;result=@{deployments=@(@{id=$id;versions=@(@{version_id=$s.version;percentage=$(if($s.case -eq 'split-traffic'){50}else{100})})})}}
    }
    if ($Uri.EndsWith('/versions/'+$s.version)) { return @{success=$true;result=@{id=$s.version;annotations=@{'workers/message'="Arbor final implementation $(if($s.case -eq 'different-source'){'a'*40}else{$s.commit})"}}} }
    if ($Uri.EndsWith('/settings')) {
        $s.settingsReads++
        $bindings=@([pscustomobject]@{name='ACMS_USER_ASSETS';type='r2_bucket';bucket_name=$(if($s.case -eq 'binding-race' -and $s.settingsReads -ge 2){'changed'}else{'production'})})
        if ($s.case -ne 'notes-secret') { $bindings += [pscustomobject]@{name='AV_CONNECTOR_SESSION_KEY';type='secret_text'} }
        if ($s.case -eq 'shared-cloud') { $bindings += [pscustomobject]@{name='AV_SHARED_CLOUD_ENABLED';type='plain_text';text='true'} }
        return @{success=$true;result=@{bindings=$bindings}}
    }
    if ($Uri.EndsWith('/schedules')) {
        $s.scheduleReads++
        if ($s.case -eq 'malformed-schedules') { return @{success=$true;result=@{}} }
        if ($s.case -eq 'late-cron-change' -and $s.scheduleReads -ge 2) { return @{success=$true;result=@{schedules=@(@{cron='0 0 * * *'})}} }
        return @{success=$true;result=@{schedules=@($s.crons | ForEach-Object { @{cron=$_} })}}
    }
    throw 'Unexpected Cloudflare route.'
}
try {
    New-Item -ItemType Directory -Force -Path (Join-Path $fixtureRoot 'scripts') | Out-Null
    Copy-Item (Join-Path $sourceRoot 'scripts/Recover-ArborMarathon061.ps1') (Join-Path $fixtureRoot 'scripts')
    Copy-Item (Join-Path $sourceRoot 'wrangler.mahasiswa.jsonc') $fixtureRoot
    @'
param([switch]$VerifyAssets,[string]$ExpectedRuntimeBuild,[string]$ExpectedProductionVersion,[string]$ExpectedProductionSourceCommit)
$s=$global:ArborRecoveryFixture
if(-not $VerifyAssets -or $ExpectedRuntimeBuild -cne $s.build -or $ExpectedProductionVersion -cne $s.version -or $ExpectedProductionSourceCommit -cne $s.commit){throw 'Missing source/version/asset verification.'}
$s.verified++
if($s.case -eq 'asset-mismatch'){throw 'Asset mismatch.'}
'@ | Set-Content (Join-Path $fixtureRoot 'scripts/Deploy-ArborFinal.ps1')
    @'
param([string]$OutputPath)
$s=$global:ArborRecoveryFixture
@{source_commit=$s.commit;version_id=$s.version;deployment_id='uploaded-deployment';build_id=$(if($s.case -eq 'receipt-mismatch'){'OLD'}else{$s.build});traffic_percent=100;notes_wrapping_secret_present=$true}|ConvertTo-Json|Set-Content $OutputPath
'@ | Set-Content (Join-Path $fixtureRoot 'scripts/Read-ArborProduction.ps1')
    $env:CLOUDFLARE_ACCOUNT_ID='be3b4d7ec6dec24de1474c8dfe2045bc';$env:CLOUDFLARE_API_TOKEN='fixture-not-a-credential'
    $cases=@(
        @{name='already-correct';error='';puts=0},
        @{name='focused-062';error='';puts=0},
        @{name='missing-crons';error='';puts=1},
        @{name='empty-crons';error='';puts=1},
        @{name='put-ambiguous';error='';puts=1},
        @{name='put-fails';error='Cron belum sesuai';puts=1},
        @{name='unknown-cron';error='tidak dikenal';puts=0},
        @{name='malformed-schedules';error='Respons jadwal';puts=0},
        @{name='different-source';error='Source deployment berbeda';puts=0},
        @{name='split-traffic';error='traffic 100%';puts=0},
        @{name='deployment-race';error='Deployment berubah';puts=0},
        @{name='late-race';error='Deployment berubah';puts=0},
        @{name='binding-race';error='Binding berubah';puts=0},
        @{name='notes-secret';error='Secret pembungkus';puts=0},
        @{name='shared-cloud';error='Shared Cloud';puts=0},
        @{name='dirty';error='Workspace harus bersih';puts=0},
        @{name='missing-commit';error='Commit terunggah';puts=0},
        @{name='different-assets';error='Aset/config lokal berbeda';puts=0},
        @{name='runtime-pins';error='Pin runtime';puts=0},
        @{name='asset-mismatch';error='Asset mismatch';puts=0},
        @{name='receipt-mismatch';error='Receipt belum cocok';puts=0},
        @{name='late-cron-change';error='Cron berubah';puts=0},
        @{name='transient-read';error='';puts=0},
        @{name='read-fails';error='Pembacaan Cloudflare gagal';puts=0}
        @{name='unauthorized';error='HTTP 401';puts=0}
    )
    foreach ($case in $cases) {
        $s=$global:ArborRecoveryFixture
        foreach($key in @('calls','puts','verified','delays','settingsReads','deploymentReads','scheduleReads')){$s[$key]=0}
        $s.case=$case.name
        $s.build=if($case.name -eq 'focused-062'){'ARBOR-FOCUSED-062-RC1'}else{'ARBOR-MARATHON-061-RC1'}
        $s.crons=@(if($case.name -in @('missing-crons','put-ambiguous','put-fails','deployment-race')){'* * * * *'}elseif($case.name -eq 'empty-crons'){}elseif($case.name -eq 'unknown-cron'){'0 0 * * *'}else{'* * * * *';'17 2 * * *';'23 * * * *'})
        $failure=''
        try { & (Join-Path $fixtureRoot 'scripts/Recover-ArborMarathon061.ps1') -ExpectedDeployedCommit $expectedCommit -ExpectedRuntimeBuild $s.build -OutputPath (Join-Path $fixtureRoot 'receipt.json') 6>$null | Out-Null } catch { $failure=$_.Exception.Message }
        if(($case.error -and -not $failure.Contains($case.error))-or(-not $case.error -and $failure)){throw "Case $($case.name): $failure"}
        if($s.puts -ne $case.puts){throw "Unexpected mutation count: $($case.name)"}
        if(-not $case.error -and $s.verified -ne 1){throw 'Full asset verifier did not run.'}
        if($case.name -eq 'read-fails' -and $s.calls -ne 3){throw 'Read retries must be bounded.'}
        if($case.name -eq 'unauthorized' -and $s.calls -ne 1){throw 'An authorization failure must not be retried.'}
        Write-Host "PASS $($case.name)"
    }
    Write-Host "$($cases.Count) recovery fixture cases passed; no real Cloudflare mutation or deployment."
} finally {
    Set-Location $previousLocation
    foreach($name in $priorEnvironment.Keys){[Environment]::SetEnvironmentVariable($name,$priorEnvironment[$name],'Process')}
    if($priorFixture){$global:ArborRecoveryFixture=$priorFixtureValue}else{Remove-Variable ArborRecoveryFixture -Scope Global}
    if(Test-Path $fixtureRoot){Remove-Item -LiteralPath $fixtureRoot -Recurse -Force}
}
