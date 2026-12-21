param([string]$Trial)
$ErrorActionPreference='Stop'
. "$PSScriptRoot/session.ps1"
try {
 $p=Resolve-TrialProcess $Trial
 if(!$p.MainWindowHandle){'starting';return}
 & "$PSScriptRoot/trial-input.ps1" -Trial $Trial |Out-Null
 'connected'
} catch {if($_.Exception.Message -eq 'SESSION_LOST'){'lost'}else{throw}}
