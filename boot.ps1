param([Parameter(Mandatory)][string]$Trial)
$ErrorActionPreference='Stop'
if($Trial -notmatch '^blueline-[a-f0-9]{32}$'){throw 'Unknown trial'}
$w=Join-Path $PSScriptRoot "trials/$Trial"
$session=Get-Content "$w/session.json"|ConvertFrom-Json
$slots=@(Get-ChildItem "$w/_SaveData/PPSA34063" -Directory | Where-Object Name -match '^BeAGM')
if($slots.Count -ne 1 -or $slots[0].Name -ne $session.slot){throw 'Expected a single isolated slot'}
$offline=$false
$loaded=$false
$moved=$false
$watch=[Diagnostics.Stopwatch]::StartNew()
while($watch.Elapsed.TotalSeconds -lt 105){
 Start-Sleep -Milliseconds 800
 $p=Get-Process -Id $session.pid
 if($session.pipe -ne $Trial -or $p.Path -ne "$w\rc15\kyty_emulator.exe"){throw 'Trial inactive'}
 if(!$p.MainWindowHandle){continue}
 py "$PSScriptRoot/trial_capture.py" $p.MainWindowHandle $p.Id "$w/startup.jpg"
 if($LASTEXITCODE){continue}
 $state=py "$PSScriptRoot/boot_screen.py" "$w/startup.jpg"
 if($LASTEXITCODE){throw 'Startup recognition unavailable.'}
 Add-Content "$w/startup.log" "$(Get-Date -Format o) $state"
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
throw 'Startup paused. Check the isolated window and highlight Advance Day manually.'
