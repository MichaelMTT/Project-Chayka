param([Parameter(Mandatory)][string]$Checkpoint,[ValidateRange(1,11)][int]$Days=1)
$ErrorActionPreference='Stop'
$root=(Resolve-Path "$PSScriptRoot/../..").Path
$slot=Get-Item -LiteralPath $Checkpoint
if(!$slot.FullName.StartsWith("$root\trials\simlab-") -or $slot.Name -notmatch '^BeAGM\d+$'){throw 'Expected lab clone'}
$work=& "$root/trial.ps1" -Checkpoint $slot.FullName -Slot $slot.Name
$id=Split-Path $work -Leaf
Write-Output $work
$ready=& pwsh -NoProfile -File "$root/boot.ps1" -Trial $id
if($LASTEXITCODE -or $ready -notcontains 'Ready'){throw "Boot paused $ready"}
$previous="$work/baseline"
foreach($day in 1..$Days){
 $clock=[Diagnostics.Stopwatch]::StartNew()
 $existing=@(Get-ChildItem "$work/_SaveData/PPSA34063/BeAGM*" -Directory).Name
 & "$root/advance.ps1" -Trial $id
 & "$root/autosave.ps1" -Trial $id -PauseOffers -PauseLines
 $new=@(Get-ChildItem "$work/_SaveData/PPSA34063/BeAGM*" -Directory | Where-Object {$_.Name -notin $existing -and $_.Name -match '^BeAGM(?:[0-9]|1[01])$'})
 if($new.Count -ne 1){throw 'Ambiguous save'}
 $elapsed=$clock.Elapsed.TotalSeconds
 & "$root/.venv/Scripts/python.exe" "$PSScriptRoot/verify_day.py" $previous $new[0].FullName
 if($LASTEXITCODE){throw 'Unverified advance'}
 Rename-Item -LiteralPath "$work/advance.lock" -NewName "verified-$day.lock"
 Add-Content "$work/verified.log" "$day $elapsed $($new[0].Name)"
 $previous=$new[0].FullName
}
