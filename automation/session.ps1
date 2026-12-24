function Resolve-TrialProcess([string]$TrialId){
 if($TrialId -notmatch '^blueline-[a-f0-9]{32}$'){throw 'SESSION_INVALID'}
 $dir=Join-Path (Split-Path $PSScriptRoot -Parent) "trials/$TrialId"
 $info=Get-Content -LiteralPath "$dir/session.json" -Raw | ConvertFrom-Json
 if($info.pipe -ne $TrialId){throw 'SESSION_INVALID'}
 $expected=Join-Path $dir 'rc15\kyty_emulator.exe'
 $matchesFound=@(Get-Process -Name kyty_emulator -ErrorAction SilentlyContinue | Where-Object {$_.Path -eq $expected -and !$_.HasExited})
 if(!$matchesFound.Count){throw 'SESSION_LOST'}
 if($matchesFound.Count -ne 1){throw 'SESSION_AMBIGUOUS'}
 $process=$matchesFound[0]
 if($process.Id -ne $info.pid){
   $info.pid=$process.Id
   $temp="$dir/session-$([guid]::NewGuid()).tmp"
   $info|ConvertTo-Json|Set-Content -LiteralPath $temp -Encoding UTF8
   [IO.File]::Replace($temp,"$dir/session.json","$dir/session.previous")
 }
 return $process
}
