"""Verified subset of DB08 game results and player activity."""
from collections import defaultdict
from fractions import Fraction
from itertools import groupby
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

class Side(BaseModel):
    """One club's line in a box score. Goals exclude a shootout award."""
    goals:tuple[int,int,int]
    overtime:int
    shots:int
    shotPeriods:tuple[int,int,int]|None
    faceoffs:int
    ppGoals:int
    ppChances:int
    shGoals:int
    emptyNet:int
    pim:int
    shootout:int
    goalie:int|None

class Box(BaseModel):
    home:Side
    away:Side
    attempts:int
    winner:int|None
    stars:list[int]

class Result(BaseModel):
    home:int
    away:int
    finish:str
    box:Box|None=None

# Matched to season totals of every club. See docs/companion/DATA_MAPPING.md, Box scores.
SIDES=dict(
    home=dict(goals=('bNTK','lBTs','Beae'),ot='MowE',total='zmTO',shots='LBSP',shot_periods=('wtEU','OFkm','SWNs'),
        shot_ot='tQYM',faceoffs=('ZxnE','zmuE','NaGq','qELJ'),ppg='iAkM',chances='XkDe',shg='jTvt',empty='EidG',
        pim='VZCx',shootout='qmNJ',goalie='PQJS'),
    away=dict(goals=('wcFL','iQZt','WvYf'),ot='vJCF',total='kHFP',shots='MQYO',shot_periods=('XMmV','JYmn','BrHt'),
        shot_ot='aBSN',faceoffs=('UTEF','uclF','KHMr','dlNI'),ppg='plmN',chances='wBpf',shg='kids',empty='fPrH',
        pim='CEQw',shootout='tTfI',goalie='sBrT'))
WIDTHS={**dict.fromkeys(('dlNI','qELJ','tQYM','aBSN','MQYO','LBSP'),8),
    **dict.fromkeys(('PQJS','sBrT','AgWW','TLPM','Yzmf','zOdh'),14),**dict.fromkeys(('CEQw','VZCx'),10),
    **dict.fromkeys(('CBgE','MowE','vJCF','hZcU'),1),'vfEq':13,
    **dict.fromkeys(('ZxnE','zmuE','UTEF','uclF','zmTO','kHFP','wtEU','XMmV','OFkm','JYmn','NaGq','KHMr','SWNs','BrHt'),7),
    **dict.fromkeys(('EidG','fPrH','tTfI','MHrI','qmNJ','bNTK','wcFL','iAkM','plmN','XkDe','Beae','WvYf','wBpf','lBTs',
        'kids','iQZt','jTvt'),6)}

def person(value):
    # Player references are stored one above the player ID. Zero means nobody.
    return value-1 if value else None

def box(row):
    """A box score, or None when its parts do not add up to the final score."""
    sides={}
    won=row['zmTO']>row['kHFP']
    for name,f in SIDES.items():
        goals=tuple(row[k] for k in f['goals'])
        award=int(row['CBgE'] and won==(name=='home'))
        if sum(goals)+row[f['ot']]+award!=row[f['total']]:return None
        periods=tuple(row[k] for k in f['shot_periods'])
        sides[name]=Side(goals=goals,overtime=row[f['ot']],shots=row[f['shots']],
            shotPeriods=periods if sum(periods)+row[f['shot_ot']]==row[f['shots']] else None,
            faceoffs=sum(row[k] for k in f['faceoffs']),ppGoals=row[f['ppg']],ppChances=row[f['chances']],
            shGoals=row[f['shg']],emptyNet=row[f['empty']],pim=row[f['pim']],shootout=row[f['shootout']],
            goalie=person(row[f['goalie']]))
    stars=[p for p in (person(row[k]) for k in ('TLPM','Yzmf','zOdh')) if p is not None]
    return Box(**sides,attempts=row['MHrI'],winner=person(row['AgWW']),stars=stars)

def boxes(doc):
    data=rows(doc,'OYPk',WIDTHS)
    return {} if data is None else {r['vfEq']:box(r) for r in (dict(zip(WIDTHS,values)) for values in data)}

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
    details=boxes(doc)
    for key,result in out.items():
        result.box=details.get(key)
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

def _primary(r):
    return -r.points, r.wins + r.losses + r.otl, -r.rw, -r.row, -r.wins


def _break_tie(group, games):
    # https://www.nhl.com/info/standings-info/tie-breaking-procedure
    clubs = {r.team for r in group}
    pairs = defaultdict(list)
    differential = defaultdict(int)
    goals = defaultdict(int)
    for g in games:
        if g.preseason or not g.result:
            continue
        home, away = g.teams
        a, b = g.result.home, g.result.away
        # Ranking includes shootout awards even where team stats omit them.
        goals[home] += a
        goals[away] += b
        differential[home] += a - b
        differential[away] += b - a
        if home in clubs and away in clubs:
            pairs[tuple(sorted(g.teams))].append(g)

    points = defaultdict(int)
    played = defaultdict(int)
    for (a, b), series in pairs.items():
        if len(series) % 2:
            extra = a if sum(g.teams[0] == a for g in series) > len(series) // 2 else b
            series.remove(min((g for g in series if g.teams[0] == extra), key=lambda g: g.day))
        for g in series:
            winner, loser = g.teams if g.result.home > g.result.away else reversed(g.teams)
            points[winner] += 2
            points[loser] += int(g.result.finish != "REG")
            played[a] += 1
            played[b] += 1

    # Early in the season some clubs have no comparable head-to-head games.
    comparable = all(played[t] for t in clubs)
    def rank(r):
        t = r.team
        pct = Fraction(points[t], 2 * played[t]) if comparable else 0
        return -pct, -differential[t], -goals[t], t
    return sorted(group, key=rank)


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
    ranked = []
    for _, tied in groupby(sorted(records.values(), key=_primary), key=_primary):
        group = list(tied)
        ranked.extend(_break_tie(group, games) if len(group) > 1 else group)
    return ranked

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

