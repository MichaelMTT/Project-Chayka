# PowerShell 7. Cache only clocks, scores, team codes and infraction metadata outside Git.
$ErrorActionPreference = 'Stop'
$base = 'https://api-web.nhle.com/v1'
$dir = Join-Path $env:TEMP 'chayka-199-close-v1'
New-Item -ItemType Directory -Force -Path $dir | Out-Null
foreach ($year in 2024..2026) {
    $bracket = Invoke-RestMethod "$base/playoff-bracket/$year" -TimeoutSec 20
    if ($bracket.series.Count -ne 15) { throw "Incomplete bracket $year" }
    foreach ($series in $bracket.series) {
        $round = $series.playoffRound
        $slot = [int][char]$series.seriesLetter - [int][char]('AIMO'[$round-1]) + 1
        foreach ($n in 1..($series.topSeedWins + $series.bottomSeedWins)) {
            $id = "$($year-1)030$round$slot$n"
            $file = Join-Path $dir "$id.json"
            if (Test-Path $file) { continue }
            $g = Invoke-RestMethod "$base/gamecenter/$id/landing" -TimeoutSec 20 -MaximumRetryCount 2 -RetryIntervalSec 1
            if ($g.id -ne $id -or $g.gameState -ne 'OFF') { throw "Incomplete game $id" }
            $goals = foreach ($period in $g.summary.scoring) {
                foreach ($e in $period.goals) {
                    @{p=$period.periodDescriptor.number; t=$e.timeInPeriod; h=$e.homeScore; a=$e.awayScore}
                }
            }
            $pens = foreach ($period in $g.summary.penalties) {
                foreach ($e in $period.penalties) {
                    @{p=$period.periodDescriptor.number; t=$e.timeInPeriod; d=$e.duration; k=$e.descKey; ty=$e.type; s=$e.teamAbbrev.default}
                }
            }
            @{id=$id; goals=@($goals); pens=@($pens); h=$g.homeTeam.score; a=$g.awayTeam.score; end=$g.periodDescriptor.number} |
                ConvertTo-Json -Depth 5 -Compress | Set-Content $file
            Start-Sleep -Milliseconds 150
        }
    }
    Write-Output "Cached $year"
}
