# PowerShell 7. Aggregate public reports in the same order as the NHL team stats page.
$ErrorActionPreference = 'Stop'
function Get-NhlTeamRows($report, $sort, $season, $type) {
    $sortBy = [uri]::EscapeDataString('[{"property":"' + $sort + '","direction":"DESC"},{"property":"teamId","direction":"ASC"}]')
    $uri = "https://api.nhle.com/stats/rest/en/team/${report}?isAggregate=false&isGame=false&sort=$sortBy" +
        "&start=0&limit=50&factCayenneExp=gamesPlayed%3E%3D1&cayenneExp=gameTypeId%3D$type" +
        "%20and%20seasonId%3C%3D$season%20and%20seasonId%3E%3D$season"
    (Invoke-RestMethod -Uri $uri -TimeoutSec 30).data
}

$categories = 'minors','benchMinorPenalties','majors','matchPenalties','misconducts','gameMisconducts'
$rows = foreach ($year in 2014..2025) {
    $season = "$year$($year+1)"
    foreach ($type in 2,3) {
        $expected = if ($type -eq 3) {
            if ($year -eq 2019) { 24 } else { 16 }
        } elseif ($year -lt 2017) { 30 } elseif ($year -lt 2021) { 31 } else { 32 }
        $p = @(Get-NhlTeamRows penalties penaltyMinutes $season $type)
        $pp = @(Get-NhlTeamRows powerplay powerPlayPct $season $type)
        foreach ($report in $p,$pp) {
            if ($report.Count -ne $expected -or ($report.teamId | Sort-Object -Unique).Count -ne $expected -or
                ($report | Where-Object { $_.seasonId -ne $season })) { throw "Incomplete report $season $type" }
        }
        $seconds = 0
        foreach ($team in $p) {
            if (($pp | Where-Object teamId -eq $team.teamId).gamesPlayed -ne $team.gamesPlayed) { throw 'Mismatched GP' }
            if ($team.penaltiesTakenPer60 -le 0) { throw 'Missing time denominator' }
            $seconds += [math]::Round(3600 * $team.penalties / $team.penaltiesTakenPer60)
        }
        $row = [ordered]@{season=$season; type=$type; teams=$p.Count; teamSeconds=$seconds}
        foreach ($key in @('gamesPlayed','penalties') + $categories + 'penaltyMinutes') {
            $row[$key] = ($p | Measure-Object $key -Sum).Sum
        }
        if (($categories | ForEach-Object { $row[$_] } | Measure-Object -Sum).Sum -ne $row.penalties) {
            throw "Unreconciled penalty categories $season $type"
        }
        foreach ($key in 'ppOpportunities','powerPlayGoalsFor') {
            $row[$key] = ($pp | Measure-Object $key -Sum).Sum
        }
        [pscustomobject]$row
    }
}
$rows | ConvertTo-Csv -UseQuotes Never
