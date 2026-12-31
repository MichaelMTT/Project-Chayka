param([Parameter(Mandatory)][string]$OutputFolder,[switch]$Directories,[int[]]$Games=@(),[int[]]$Standings=@())
$ErrorActionPreference="Stop"
$dir=[IO.Path]::GetFullPath($OutputFolder)
for($p=[IO.DirectoryInfo]::new($dir);$null -ne $p;$p=$p.Parent){if(Test-Path (Join-Path $p.FullName '.git')){throw "Choose a private folder outside Git"}}
[void][IO.Directory]::CreateDirectory($dir)
$journal=Join-Path $dir "attempts.txt"
$script:gap=950
function Read-HockeyFeed([string]$route,[string]$name){
  $file=Join-Path $dir "$name.json"
  if($name -ne 'status' -and (Test-Path $file)){return}
  for($attempt=0;$attempt -lt 2;$attempt++){
    if($name -ne 'status'){
      if((Test-Path $journal) -and @(Get-Content $journal).Count -ge 345){throw 'Local budget exhausted'}
      Add-Content -LiteralPath $journal -Value "$([DateTime]::UtcNow.ToString('o')) $name"
    }
    Start-Sleep -Milliseconds $script:gap
    $s=Get-Content -LiteralPath (Join-Path $env:LOCALAPPDATA 'ChaykaAssetLab\Credentials\api-sports-hockey.dpapi') | ConvertTo-SecureString
    $headers=@{'x-apisports-key'=[System.Net.NetworkCredential]::new('', $s).Password}
    try{
      $r=Invoke-WebRequest -Uri ("https://v1.hockey.api-sports.io/"+$route) -Headers $headers -MaximumRedirection 0 -SkipHttpErrorCheck -TimeoutSec 35
    }catch{throw "Transport failed for $name"}finally{$headers.Clear();$s.Dispose()}
    if($r.StatusCode -eq 429 -or $r.StatusCode -ge 500){Start-Sleep -Seconds ([Math]::Max(65,[int]($r.Headers['Retry-After'] -join '')));continue}
    if($r.StatusCode -ne 200){throw "HTTP $($r.StatusCode) for $name"}
    $v=$r.Content|ConvertFrom-Json -AsHashtable -DateKind String
    if($v.errors.Count){throw "Provider error for $name"}
    $minute=[int]($r.Headers['x-ratelimit-limit'] -join '')
    if($minute -gt 0){$script:gap=[Math]::Max(950,[int](64000/$minute))}
    if($name -eq 'status'){
      $used=$v.response.requests.current
      $limit=$v.response.requests.limit_day
      Write-Output "Status used=$used daily=$limit perMinute=$minute"
      if(!$v.response.subscription.active -or ($limit-$used) -lt 350){throw 'Insufficient allowance'}
    }else{
      if($v.results -ne $v.response.Count){throw "Unexpected count $name"}
      [IO.File]::WriteAllText($file+'.tmp',$r.Content)
      [IO.File]::Move($file+'.tmp',$file)
    }
    if($r.Headers['x-ratelimit-remaining'] -and [int]($r.Headers['x-ratelimit-remaining'] -join '') -lt 5){Start-Sleep -Seconds 65}
    if($r.Headers['x-ratelimit-requests-remaining'] -and [int]($r.Headers['x-ratelimit-requests-remaining'] -join '') -lt 10){throw 'Daily reserve'}
    return
  }
  throw "Retry exhausted $name"
}
$guard=[IO.File]::Open((Join-Path $dir 'fetch.lock'),'OpenOrCreate','ReadWrite','None')
try{
Read-HockeyFeed 'status' 'status'
Read-HockeyFeed 'leagues?season=2026' 'leagues'
$ids=(Get-Content -Raw (Join-Path $dir 'leagues.json') | ConvertFrom-Json -DateKind String).response.id
if($Directories){foreach($id in (@(256,62,14,57,58)+$ids | Select-Object -Unique)){if($id -in $ids){Read-HockeyFeed "teams?league=$id&season=2026" "teams-$id"}}}
foreach($id in $Games){if($id -in $ids){Read-HockeyFeed "games?league=$id&season=2026" "games-$id"}}
foreach($id in $Standings){if($id -in $ids){Read-HockeyFeed "standings?league=$id&season=2026" "standings-$id"}}
Read-HockeyFeed 'status' 'status'
}finally{$guard.Dispose()}
