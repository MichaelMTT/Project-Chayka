"""Read league state using DB08 descriptors. No row or frame order assumptions."""
from datetime import date
from pydantic import BaseModel
from nhl_db_schema import tables
from nhl27_stats import day_to_date
from nhl27_payroll import stored_totals

from season import Season, calendar

class Overview(BaseModel):
    minimum: int|None=None
    year: int|None=None
    season: Season = Season()
    simulationDate: date | None = None
    affiliate: int | None = None
    payroll: int | None = None
    cap: int | None = None
    floor: int | None = None
    capEnabled: bool | None = None

def league_values(table):
    names = ('ZBjI','toWX','SbfX','ZpXz')
    if any(n not in table.fields or table.fields[n].kind != 3 or
           table.fields[n].width != width for n,width in zip(names,(3,11,32,8))):
        return {}
    result = {}
    for index in table.active_indices():
        row = table.row(index)
        tier,key,value,kind = (table.fields[n].read_int(row) for n in names)
        if key != kind*7+tier:
            continue
        pair = (tier,kind)
        result[pair] = None if pair in result else value - 2**31
    return result

def overview(doc):
    found = [t for frame in doc.inner if frame.decoded.startswith(b'DB\0\x08')
             for t in [tables(frame.decoded,{'IGRW'}).get('IGRW')] if t]
    if len(found)!=1:
        return None, Overview()
    values = league_values(found[0])
    team = values.get((0,5))
    if team not in doc.team_records or doc.team_league(team)!=0 or doc.user_team not in (None,team):
        return None, Overview()
    farm = values.get((1,5))
    day = values.get((0,0))
    cap, floor = values.get((0,31)), values.get((0,30))
    active = values.get((0,120))
    stored = stored_totals(doc).get(team)
    valid = cap and floor and 0 < floor < cap
    today=day_to_date(day) if day and 40000 < day < 80000 else None
    return team, Overview(
        minimum=values.get((0,27)),year=values.get((0,25)),
        season=calendar(doc,values.get((0,25)),today),
        simulationDate=day_to_date(day) if day and 40000 < day < 80000 else None,
        affiliate=farm if farm in doc.team_records and doc.team_league(farm)==1 else None,
        cap=cap if valid else None, floor=floor if valid else None,
        capEnabled=bool(active) if active in (0,1) else None,
        payroll=stored[1] if stored and stored[1]==stored[3] else None)

