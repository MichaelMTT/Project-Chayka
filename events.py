"""Verified subset of DB08 game results and player activity."""
from datetime import date
from pydantic import BaseModel
from nhl_db_schema import tables
from nhl27_stats import day_to_date

def rows(doc, name, fields):
    matches=[table for f in doc.inner if f.decoded.startswith(b'DB\0\x08')
             for table in [tables(f.decoded,{name}).get(name)] if table]
    if len(matches)!=1:
        return None
    table=matches[0]
    if any(k not in table.fields or table.fields[k].kind!=3 or table.fields[k].width!=w
           for k,w in fields.items()):
        return None
    return [tuple(table.fields[k].read_int(table.row(i)) for k in fields)
            for i in table.active_indices()]

class Result(BaseModel):
    home:int
    away:int
    finish:str

def results(doc):
    data=rows(doc,'OYPk',dict(vfEq=13,zmTO=7,kHFP=7,hZcU=1,CBgE=1,MHrI=6))
    if data is None:
        return None
    out={}
    for key,home,away,extra,shootout,attempts in data:
        if (key in out or home==away or (extra and abs(home-away)!=1)
            or shootout>extra or bool(shootout)!=bool(attempts)):
            return None
        out[key]=Result(home=home,away=away,finish='SO' if shootout else 'OT' if extra else 'REG')
    return out

class Record(BaseModel):
    team:int
    wins:int=0
    losses:int=0
    otl:int=0
    rw:int=0
    row:int=0
    gf:int=0
    ga:int=0
    points:int=0

def standings(games,today):
    records={}
    for game in games:
        if game.preseason:
            continue
        r=game.result
        if (game.day<today and not r) or (game.day>today and r):
            return []
        for i,team in enumerate(game.teams):
            rec=records.setdefault(team,Record(team=team))
            if not r:
                continue
            gf,ga=(r.home,r.away) if i==0 else (r.away,r.home)
            rec.gf+=gf-int(r.finish=="SO" and gf>ga)
            rec.ga+=ga-int(r.finish=="SO" and ga>gf)
            if gf>ga:
                rec.wins+=1
                rec.points+=2
                rec.rw+=int(r.finish=='REG')
                rec.row+=int(r.finish!='SO')
            elif r.finish=='REG':
                rec.losses+=1
            else:
                rec.otl+=1
                rec.points+=1
    return sorted(records.values(),key=lambda r:(-r.points,r.wins+r.losses+r.otl,-r.rw,-r.row,-r.wins,r.team))

class Activity(BaseModel):
    day:date
    name:str
    source:int
    destination:int
    kind:str

def activity(doc,players):
    data=rows(doc,'jnbu',dict(HBfc=16,SxMf=5,YGzl=16,dXSB=8,khYJ=8,vfEq=9))
    if data is None:
        return None
    by_id={p.playerId:p for p in players}
    if len(by_id)!=len(players):
        return None
    feed=[]
    for serial,code,pid,dest,source,index in sorted(data,key=lambda r:r[-1]):
        if code not in (0,6) or not serial:
            continue
        player=by_id.get(pid-32768)
        src,dst=source-1,dest-1
        if not player or src not in doc.team_records or dst not in doc.team_records or src==dst:
            continue
        if doc.team_league(dst)!=0 or doc.team_league(src)!=(1 if code==6 else 0):
            continue
        feed.append(Activity(day=day_to_date(serial),name=player.name,source=src,destination=dst,
                             kind='Trade' if code==0 else 'Call-up'))
    return feed

