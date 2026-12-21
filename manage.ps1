param([Parameter(Mandatory)][string]$Trial)
$ErrorActionPreference='Stop'
if($Trial -notmatch '^blueline-[a-f0-9]{32}$'){throw 'Unknown trial'}
$w=Join-Path $PSScriptRoot "trials/$Trial"
$s=Get-Content "$w/session.json"|ConvertFrom-Json
$p=Get-Process -Id $s.pid
if($s.pipe -ne $Trial -or $p.Path -ne "$w\rc15\kyty_emulator.exe" -or (Test-Path "$w/advance.lock")){throw 'Need an isolated trial with no pending day'}
py "$PSScriptRoot/manage.py" $Trial $p.MainWindowHandle $p.Id
if($LASTEXITCODE){throw 'Management paused. Inspect the trial before saving.'}
& "$PSScriptRoot/autosave.ps1" -Trial $Trial -Management
