param([Parameter(Mandatory)][string]$Trial)
$ErrorActionPreference='Stop'
. "$PSScriptRoot/session.ps1"
if($Trial -notmatch '^blueline-[a-f0-9]{32}$'){throw 'Unknown trial'}
$w=Join-Path $PSScriptRoot "../trials/$Trial"
$session=Get-Content "$w/session.json"|ConvertFrom-Json
$slots=@(Get-ChildItem "$w/_SaveData/PPSA34063" -Directory | Where-Object Name -match '^BeAGM')
if($slots.Count -ne 1 -or $slots[0].Name -ne $session.slot){throw 'Expected a single isolated slot'}
$state="starting"
$offline=$false
$loaded=$false
$moved=$false
$watch=[Diagnostics.Stopwatch]::StartNew()
while($watch.Elapsed.TotalSeconds -lt 240){
 Start-Sleep -Milliseconds 800
 $p=Resolve-TrialProcess $Trial
 if(!$p.MainWindowHandle){$state="starting";continue}
 py "$PSScriptRoot/trial_capture.py" $p.MainWindowHandle $p.Id "$w/startup.jpg"
 if($LASTEXITCODE){$state='capture';continue}
 $state=py "$PSScriptRoot/boot_screen.py" "$w/startup.jpg"
 if($LASTEXITCODE){throw 'Startup recognition unavailable.'}
 Add-Content "$w/startup.log" "$(Get-Date -Format o) $state"
 if($state -eq 'missing'){throw 'Startup paused. Start Career detected. Reopen a complete franchise slot with NAME and sce_sys.'}
 $buttons=@()
 if($state -eq 'offline' -and !$offline -and !$loaded){$buttons=@('cross');$offline=$true}
 if($state -eq 'continue' -and !$loaded){$buttons=@('cross');$loaded=$true}
 if($state -eq 'hub'){Write-Output 'Ready';exit 0}
 if($state -in 'top','play' -and !$moved){
  $buttons=@('down')
  if($state -eq 'play'){$buttons+=@('down')}
  $moved=$true
 }
 if($buttons.Count){
  & "$PSScriptRoot/trial-input.ps1" -Trial $Trial -Keys $buttons -Delay 650|Out-Null
  Start-Sleep -Milliseconds 1000
 }
}
$why=switch($state){
 'aspect' {'Use a 16 by 9 window.'}
 'blank' {'Restore the minimized game window.'}
 'capture' {'The game window could not be captured.'}
 'starting' {'Waiting for a visible game window.'}
 'menu' {'Select Franchise Mode and Continue.'}
 'offline' {'Dismiss Sign In Required.'}
 'continue' {'Select Continue in the isolated game.'}
 default {'Open the isolated franchise and highlight Advance Day.'}
}
Write-Output "PAUSE $why"
exit 0
