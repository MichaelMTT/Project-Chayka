# Separate fighting from other majors in the latest complete playoff field.
$ErrorActionPreference = 'Stop'
$bracket = Invoke-RestMethod 'https://api-web.nhle.com/v1/playoff-bracket/2026' -TimeoutSec 20
$games = 0
$majors = foreach ($series in $bracket.series) {
    $round = $series.playoffRound
    $slot = [int][char]$series.seriesLetter - [int][char]('AIMO'[$round-1]) + 1
    foreach ($number in 1..($series.topSeedWins + $series.bottomSeedWins)) {
        $id = "2025030$round$slot$number"
        $sheet = Invoke-RestMethod "https://api-web.nhle.com/v1/gamecenter/$id/landing" -TimeoutSec 20
        if ($sheet.id -ne $id -or $sheet.gameState -ne 'OFF') { throw "Incomplete game $id" }
        $games++
        foreach ($period in $sheet.summary.penalties) {
            foreach ($call in $period.penalties) {
                if ($call.duration -eq 5) {
                    [pscustomobject]@{game=$id; type=$call.type; reason=$call.descKey}
                }
            }
        }
        Start-Sleep -Milliseconds 150
    }
}
if ($games -ne 82 -or $majors.Count -ne 11) { throw "Check $games games and $($majors.Count) majors against team report" }
$majors | ConvertTo-Csv -UseQuotes Never
