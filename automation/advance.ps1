param([Parameter(Mandatory)][string]$Trial)
$ErrorActionPreference='Stop'
. "$PSScriptRoot/session.ps1"
if($Trial -notmatch '^blueline-[a-f0-9]{32}$'){throw 'Unknown trial'}
$w=Join-Path $PSScriptRoot "../trials/$Trial"
$session=Get-Content "$w/session.json"|ConvertFrom-Json
 $p=Resolve-TrialProcess $Trial
if(Test-Path "$w/advance.lock"){ throw 'This trial already requested an advance.' }
py "$PSScriptRoot/trial_capture.py" $p.MainWindowHandle $p.Id "$w/before.jpg" advance
if($LASTEXITCODE -ne 0){throw 'Could not verify Advance Day.'}
New-Item -Path "$w/advance.lock" -ItemType File | Out-Null
& "$PSScriptRoot/trial-input.ps1" -Trial $Trial -Keys cross -Delay 1700
$p=Resolve-TrialProcess $Trial
py "$PSScriptRoot/trial_capture.py" $p.MainWindowHandle $p.Id "$w/after.jpg"
Write-Output 'One request sent. Check the trial window for any prompts.'
