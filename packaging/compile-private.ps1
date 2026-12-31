$ErrorActionPreference = 'Stop'
$out = 'trials\private-tester'
$games = @(Get-Item "$out\runtime\Project-Chayka-*-portable.zip")
if ($games.Count -ne 1) { throw 'Build exactly one private test runtime first' }
$game = $games[0].FullName
Add-Type -AssemblyName System.IO.Compression.FileSystem
$archive = [IO.Compression.ZipFile]::OpenRead($game)
try {
    $entries = @($archive.Entries | Where-Object { $_.FullName.Replace('\','/') -eq 'resources/app/package.json' })
    if ($entries.Count -ne 1) { throw 'Missing or ambiguous app manifest' }
    $reader = [IO.StreamReader]::new($entries[0].Open())
    try { $manifest = $reader.ReadToEnd() | ConvertFrom-Json } finally { $reader.Dispose() }
    if ($manifest.chaykaPrivate -isnot [bool] -or !$manifest.chaykaPrivate -or $manifest.productName -cne 'Project Chayka Private Test') {
        throw 'Refusing a runtime without an isolated private profile'
    }
} finally { $archive.Dispose() }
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
