param([string]$Slot="BeAGM8",[string]$Edited="",[string]$Template="",[string]$Checkpoint="",[string]$SaveRoot="",[string]$GameRoot="",[string]$FaceoffRoot="")
$ErrorActionPreference='Stop'
[Console]::OutputEncoding=[System.Text.UTF8Encoding]::new($false)
if ($Slot -notmatch '^BeAGM[0-9]+$') {throw 'Invalid slot'}
$source=if($FaceoffRoot){$FaceoffRoot}else{Join-Path ([Environment]::GetFolderPath('MyDocuments')) 'CrossCrease/Faceoff'}
if(!$SaveRoot){$SaveRoot="$source/_SaveData/PPSA34063"}
$game=if($GameRoot){$GameRoot}else{(Get-Content -LiteralPath "$source/game_path.txt" -Encoding UTF8 -Raw).Trim()}
if (!(Test-Path -LiteralPath "$game/eboot.bin")) {throw 'Game path unavailable'}
$build=Join-Path $source 'builds/rc15'
$pipe='blueline-'+[guid]::NewGuid().ToString('N')
$work=Join-Path (Split-Path $PSScriptRoot -Parent) "trials/$pipe"
$save=Join-Path $work '_SaveData/PPSA34063'
New-Item -ItemType Directory -Path $save | Out-Null
$franchise=if($Checkpoint){$Checkpoint}else{"$SaveRoot/$Slot"}
if((Split-Path $franchise -Leaf) -ne $Slot){throw 'Checkpoint slot mismatch'}
foreach($folder in @($build,"$SaveRoot/Profile0",$franchise)){
 if ((Get-Item -LiteralPath $folder).LinkType -or (Get-ChildItem -LiteralPath $folder -Recurse -Attributes ReparsePoint)){throw 'Linked source not allowed'}
}
$metadata=if($Edited){$Template}else{$franchise}
if(!(Test-Path -LiteralPath "$metadata/NAME" -PathType Leaf) -or !(Test-Path -LiteralPath "$metadata/sce_sys/param.bin" -PathType Leaf)){
 throw "Startup paused. Open a complete slot with NAME and sce_sys."
}
Copy-Item -LiteralPath $build -Destination "$work/rc15" -Recurse
foreach($slotName in @('Profile0',$Slot)){
 if($Edited -and $slotName -eq $Slot){
  if((Split-Path $Edited -Leaf) -ne $Slot -or (Split-Path $Template -Leaf) -ne $Slot){throw 'Slot identity mismatch'}
  New-Item -ItemType Directory -Path "$save/$Slot" | Out-Null
  foreach($name in 'DATA','INDEX'){
   if((Get-FileHash "$Edited/original/$name").Hash -ne (Get-FileHash "$Template/$name").Hash){throw 'Wrong original'}
   Copy-Item -LiteralPath "$Edited/$name" -Destination "$save/$Slot"
  }
  Copy-Item -LiteralPath "$Template/NAME","$Template/sce_sys" -Destination "$save/$Slot" -Recurse
  continue
 }
 $inputFolder=if($slotName -eq $Slot){$franchise}else{"$SaveRoot/$slotName"}
 Copy-Item -LiteralPath $inputFolder -Destination $save -Recurse
 foreach($name in 'DATA','INDEX'){
  if((Get-FileHash -LiteralPath "$save/$slotName/$name").Hash -ne (Get-FileHash -LiteralPath "$inputFolder/$name").Hash){throw 'Copy changed'}
 }
}
Copy-Item -LiteralPath "$save/$Slot" -Destination "$work/baseline" -Recurse
Get-ChildItem "$SaveRoot/*/*" -File | Get-FileHash | ConvertTo-Json | Set-Content "$work/before.json"
$cfg=(Get-Content "$work/rc15/cfgGlobal.json" -Encoding UTF8 -Raw|ConvertFrom-Json).emu
foreach($v in $cfg.env.PSObject.Properties){[Environment]::SetEnvironmentVariable($v.Name,[string]$v.Value,'Process')}
$env:KYTY_INPUT_PIPE=$pipe
$env:SDL_AUDIO_DRIVER='dummy'
$env:KYTY_FREEZE_DUMP='0'
$proc=Start-Process -FilePath "$work/rc15/kyty_emulator.exe" -WorkingDirectory $work -WindowStyle Hidden -ArgumentList @('--game',('"' + $game + '"'),'--screen-width','1280','--screen-height','720','--redzone') -RedirectStandardOutput "$work/run.log" -RedirectStandardError "$work/error.log" -PassThru
@{pid=$proc.Id;pipe=$pipe;slot=$Slot}|ConvertTo-Json|Set-Content "$work/session.json"
Write-Output $work
