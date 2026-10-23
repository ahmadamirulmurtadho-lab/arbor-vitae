[CmdletBinding()]
param(
    [Parameter(Mandatory)][ValidatePattern('^[0-9a-f]{40}$')][string]$ExpectedReleaseCommit
)
$ErrorActionPreference = 'Stop'
& (Join-Path $PSScriptRoot 'Deploy-ArborMarathon061.ps1') `
    -ExpectedReleaseCommit $ExpectedReleaseCommit `
    -ExpectedRuntimeBuild 'ARBOR-FOCUSED-062-RC1' `
    -ExpectedProductionVersion '645c512f-6655-467a-b990-9265bcfd9e13' `
    -ExpectedProductionSourceCommit 'f85327f3f63c3e08ae4124e89308da6c5a76cc3e'
