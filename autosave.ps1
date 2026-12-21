param([Parameter(Mandatory)][string]$Trial,[switch]$PauseOffers,[switch]$PauseLines,[switch]$Management)
$ErrorActionPreference='Stop'
if($Trial -notmatch '^blueline-[a-f0-9]{32}$'){throw 'Unknown trial'}
$w=Join-Path $PSScriptRoot "trials/$Trial"
$session=Get-Content "$w/session.json"|ConvertFrom-Json
if($Management -and (Test-Path "$w/advance.lock")){throw "Advance pending"}
if(!$Management -and !(Test-Path "$w/advance.lock")){throw 'No advance pending'}
function Read-TrialScreen {
 $proc=Get-Process -Id $session.pid
 if($session.pipe -ne $Trial -or $proc.Path -ne "$w\rc15\kyty_emulator.exe"){throw 'Trial inactive'}
 py "$PSScriptRoot/trial_capture.py" $proc.MainWindowHandle $proc.Id "$w/auto.jpg"
 if($LASTEXITCODE){throw 'Cannot capture trial'}
 $screen=py "$PSScriptRoot/sim_screen.py" "$w/auto.jpg"
 if($LASTEXITCODE){throw 'Cannot recognize trial screen'}
 return $screen
}
function Send-TrialKeys([string[]]$buttons){
 & "$PSScriptRoot/trial-input.ps1" -Trial $Trial -Keys $buttons -Delay 520|Out-Null
}
function Wait-TrialScreen([string[]]$expected){
 for($i=0;$i -lt 7;$i++){
  Start-Sleep -Milliseconds 450
  $state=Read-TrialScreen
  Add-Content "$w/actions.log" "$(Get-Date -Format o) $state"
  if($state -in $expected){return $state}
 }
 throw "Paused at $state. Expected $expected. Inspect the trial window."
}
$options=@('hub','decline','trade','save','league','cancel','create','saved','lineup','coach','best')
$screen=Wait-TrialScreen $options
if($Management -and $screen -notin 'league','save'){throw 'Expected League menu'}
for($i=0;$i -lt 5 -and $screen -in 'lineup','coach','best','decline','trade';$i++){
 if($PauseOffers -and $screen -in 'trade','decline'){throw 'Offer paused for your decision. Resolve the offer and resume.'}
 if($PauseLines -and $screen -in 'lineup','coach','best'){throw 'Lineup paused for your decision. Resolve the lineup and resume.'}
 if($screen -eq 'lineup'){
  Send-TrialKeys @('down')
  $screen=Wait-TrialScreen @('coach','best')
 }
 if($screen -eq 'coach'){
  Send-TrialKeys @('down')
  $screen=Wait-TrialScreen @('best')
 }
 Send-TrialKeys @('cross')
 Start-Sleep -Milliseconds 650
 $screen=Wait-TrialScreen $options
}
if($screen -in 'lineup','coach','best','decline','trade'){throw 'Too many prompts. Check the trial window.'}
if($screen -eq 'hub'){
 Send-TrialKeys @('l1')
 $screen=Wait-TrialScreen @('league','save')
}
if($screen -eq 'league'){
 Send-TrialKeys @('down','down','down','down')
 $screen=Wait-TrialScreen @('save')
}
if($screen -eq 'save'){
 Send-TrialKeys @('cross')
 $screen=Wait-TrialScreen @('cancel','create')
}
if($screen -eq 'cancel'){
 Send-TrialKeys @('up','up')
 $screen=Wait-TrialScreen @('create')
}
if($screen -eq 'create'){
 Send-TrialKeys @('cross')
 $screen=Wait-TrialScreen @('saved')
}
if($screen -eq 'saved'){
 Send-TrialKeys @('cross','r1')
}
