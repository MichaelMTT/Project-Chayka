param([Parameter(Mandatory)][string]$Trial)
$ErrorActionPreference='Stop'
. "$PSScriptRoot/session.ps1"
if($Trial -notmatch '^blueline-[a-f0-9]{32}$'){throw 'Unknown trial'}
$w=Join-Path $PSScriptRoot "../trials/$Trial"
$s=Get-Content "$w/session.json"|ConvertFrom-Json
 $p=Resolve-TrialProcess $Trial
if(Test-Path "$w/advance.lock"){throw "Advance pending"}
py "$PSScriptRoot/manage.py" $Trial $p.MainWindowHandle $p.Id
if($LASTEXITCODE){throw 'Management paused. Inspect the trial before saving.'}
& "$PSScriptRoot/autosave.ps1" -Trial $Trial -Management
