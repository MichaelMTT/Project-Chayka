param([string]$Trial,[switch]$Screen)
$ErrorActionPreference='Stop'
. "$PSScriptRoot/session.ps1"
try {
 $p=Resolve-TrialProcess $Trial
 if(!$p.MainWindowHandle){'starting';return}
 & "$PSScriptRoot/trial-input.ps1" -Trial $Trial |Out-Null
 if($Screen){
   $jpg=Join-Path $PSScriptRoot "../trials/$Trial/connection.jpg"
   py "$PSScriptRoot/trial_capture.py" $p.MainWindowHandle $p.Id $jpg
   if($LASTEXITCODE){throw 'SESSION_LOST'}
   $state=py "$PSScriptRoot/sim_screen.py" $jpg
   if($state -eq 'hub'){'ready';return}
 }
 'connected'
} catch {if($_.Exception.Message -eq 'SESSION_LOST'){'lost'}else{throw}}
