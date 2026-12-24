"""Read-only calendar and observed roster movement. No inference of trade terms."""
from collections import Counter
from datetime import date
from pydantic import BaseModel
from nhl_db_schema import tables
from nhl27_stats import day_to_date

class Injury(BaseModel):
    kind:int
    severity:int
    start:date|None
    back:date|None
    days:int

def injury(field):
    start,kind=field("injury_date"),field("injury_type")
    if not (start or kind):
        return None
    return Injury(kind=kind,severity=field("injury_severity"),start=day_to_date(start),
                  back=day_to_date(field("injury_return")),days=field("injury_days"))

from events import results, standings, Record, Result

class Game(BaseModel):
    day:date
    teams:tuple[int,int]
    preseason:bool
    result:Result|None=None

class Season(BaseModel):
    games:list[Game]=[]
    records:list[Record]=[]
    openingTeams:list[int]=[]
    regularStart:date|None=None

def game_date(year,month,day):
    # The season starts in the second half of the calendar year.
    return date(year+int(month<6),month+1,day+1)

def calendar(doc, year, today):
    if not year or not today or year not in (today.year,today.year-1):
        return Season()
    found=[t for f in doc.inner if f.decoded.startswith(b'DB\0\x08')
           for t in [tables(f.decoded,{"qnvy"}).get("qnvy")] if t]
    if len(found)!=1:
        return Season()
    table=found[0]
    keys=("KWpX","Kswi","xMjj","JKLp","Yhkq","vMOr","vfEq")
    if any(k not in table.fields or table.fields[k].kind!=3 or table.fields[k].width!=w
           for k,w in zip(keys,(4,5,3,4,8,8,13))):
        return Season()
    scores=results(doc)
    seen=set()
    games=[]
    for i in table.active_indices():
        kind,day,tier,month,a,b,key=(table.fields[k].read_int(table.row(i)) for k in keys)
        if kind not in (0,9) or doc.team_league(a)!=0:
            continue
        if a==b or doc.team_league(b)!=0 or tier!=0:
            return Season()
        try:
            when=game_date(year,month,day)
        except ValueError:
            return Season()
        if key in seen:return Season()
        seen.add(key)
        games.append(Game(result=(scores or {}).get(key),day=when,teams=(a,b),preseason=kind==9))
    return summarize(games,today)

def summarize(games,today):
    regular=[g for g in games if not g.preseason]
    counts=Counter(t for g in regular for t in g.teams)
    if not counts or len(set(counts.values()))!=1 or len(counts)!=32:
        return Season()
    if len({(g.day,t) for g in games for t in g.teams})!=2*len(games):
        return Season()
    start=min(g.day for g in regular)
    return Season(records=standings(games,today),games=sorted(games,key=lambda g:g.day),regularStart=start,
                  openingTeams=sorted(counts) if today<start else [])

class Move(BaseModel):
    name:str
    before:str
    after:str
    observed:date

def changes(previous,current):
    old={p.playerId:p for p in previous.players}
    if len(old)!=len(previous.players) or len({p.playerId for p in current.players})!=len(current.players):
        return []
    result=[]
    for player in current.players:
        prior=old.get(player.playerId)
        if prior and prior.name==player.name and prior.city==player.city and prior.team!=player.team:
            result.append(Move(name=player.name,before=previous.teams[prior.team],
                after=current.teams[player.team],observed=current.overview.simulationDate))
    return result


