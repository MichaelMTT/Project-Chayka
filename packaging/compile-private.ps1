$ErrorActionPreference = 'Stop'
$out = 'trials\private-tester'
$game = (Get-Item release\Project-Chayka-*-portable.zip).FullName
$art = "$out\art.zip"
$exe = "$out\Project-Chayka-Private-Setup.exe"
if (Test-Path $exe) { throw 'Use a fresh testing directory' }
$gameHash = (Get-FileHash $game).Hash.ToLowerInvariant()
$artHash = (Get-FileHash $art).Hash.ToLowerInvariant()
"class Payload { public const string Art = ""$artHash"", Game = ""$gameHash""; }" | Set-Content "$out\Payload.cs" -Encoding ascii
& "$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319\csc.exe" /nologo /target:winexe /platform:x64 /r:System.IO.Compression.dll /r:System.IO.Compression.FileSystem.dll /r:Microsoft.CSharp.dll "/resource:$game,app.zip" "/resource:$art,art.zip" "/out:$exe" packaging\PrivateSetup.cs "$out\Payload.cs"
if ($LASTEXITCODE) {throw 'Compilation failed'}
$sha = (Get-FileHash $exe).Hash.ToLowerInvariant()
"$sha  Project-Chayka-Private-Setup.exe" | Set-Content "$exe.sha256" -Encoding ascii
Get-Item $exe | Select-Object Length
$sha
