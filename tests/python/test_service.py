import pytest
from fastapi.testclient import TestClient
import service

@pytest.mark.parametrize("index",[None,b"",b"broken"])
def test_reject(tmp_path,monkeypatch,index):
    monkeypatch.setattr(service,"token","test")
    (tmp_path/"DATA").write_bytes(b"fiction")
    if index is not None:
        (tmp_path/"INDEX").write_bytes(index)
    before={p:p.read_bytes() for p in tmp_path.iterdir()}
    client=TestClient(service.app)
    body={"folder":str(tmp_path)}
    assert client.post("/import",json=body).status_code==401
    assert client.post("/import",json=body,headers={"Authorization":"Bearer test"}).status_code==422
    assert before=={p:p.read_bytes() for p in tmp_path.iterdir()}


def test_state_descriptors():
    from types import SimpleNamespace
    from nhl_db_schema import DBField
    from franchise import league_values
    fields = {key: DBField(key,3,bit,size) for key,bit,size in [
        ("SbfX",0,32),("ZpXz",32,8),("ZBjI",40,3),("toWX",43,11)]}
    def pack(kind,tier,key,value):
        return (value+2**31 | kind<<32 | tier<<40 | key<<43).to_bytes(7,"little")
    rows = [pack(5,1,36,55),pack(5,0,35,11),pack(0,0,0,47001),pack(5,0,99,8)]
    table = SimpleNamespace(fields=fields,row=rows.__getitem__,active_indices=lambda:range(len(rows)))
    assert league_values(table)=={(0,5):11,(1,5):55,(0,0):47001}
    rows.append(pack(5,0,35,7))
    assert league_values(table)[0,5] is None
    del fields["SbfX"]
    assert league_values(table)=={}

def test_calendar_and_opening_records():
    from season import game_date, Game, summarize
    from datetime import date
    assert game_date(2026,11,30)==date(2026,12,31)
    assert game_date(2026,0,0)==date(2027,1,1)
    start=date(2026,10,2)
    games=[Game(day=start,teams=(i,i+1),preseason=False) for i in range(0,32,2)]
    assert len(summarize(games,date(2026,9,7)).openingTeams)==32
    assert not summarize(games,start).openingTeams
    assert not summarize(games+games,start).games

def test_injury_flags():
    from season import injury
    assert injury(lambda key:0) is None
    values=dict(injury_type=17,injury_date=46401,injury_return=46405,injury_days=4,injury_severity=2)
    flag=injury(values.get)
    assert str(flag.start)=="2027-01-16" and flag.days==4

def test_snapshot_moves():
    from types import SimpleNamespace as NS
    from datetime import date
    from season import changes
    def snapshot(team,name):
        return NS(players=[NS(playerId=3,city="Test",name=name,team=team)],
                  teams={1:"North",2:"South"},overview=NS(simulationDate=date.today()))
    before=snapshot(1,"Sample")
    after=snapshot(2,"Sample")
    assert changes(before,after)[0].after=="South"
    assert changes(before,snapshot(2,"Other"))==[]
    assert changes(before,before)==[]

def test_result_accounting():
    from datetime import date
    from events import standings,Result
    from season import Game
    day=date(2030,10,1)
    def fixture(h,a,finish,pre=False):
        return Game(day=day,teams=(0,1),preseason=pre,result=Result(home=h,away=a,finish=finish))
    games=[fixture(1,3,'REG',True),fixture(4,1,'REG'),fixture(2,3,'SO'),fixture(2,1,'OT')]
    home,away=standings(games,day)
    assert (home.wins,home.otl,home.points,home.gf,home.ga,home.rw,home.row)==(2,1,5,8,4,1,2)
    assert (away.wins,away.losses,away.otl,away.row,away.gf)==(1,1,1,0,4)
    games[1].result=None
    assert not standings(games,date(2030,10,2))

def test_feed(monkeypatch):
    import events
    from types import SimpleNamespace as NS
    doc=NS(team_records={0,1,33},team_league=lambda team:int(team==33))
    players=[NS(playerId=4,name='Sample')]
    monkeypatch.setattr(events,'rows',lambda *_:[(47000,0,32772,1,2,0),(47000,6,32772,1,34,1),(47000,16,32772,1,2,2)])
    assert [(a.kind,a.source,a.destination) for a in events.activity(doc,players)]==[('Trade',1,0),('Call-up',33,0)]

def test_profile_position_and_missing_fields():
    from types import SimpleNamespace
    from profiles import profile
    doc=SimpleNamespace(position=lambda _:4,roster_number=lambda _:30,
                        field_enabled=lambda _,k:k in {"active_deking","active_agility"})
    fields={"active_deking":82,"active_agility":91,"potential":8,"active_overall":85,
            "secondary_position":255,"birth_year":2003,"birth_month":2,"birth_day":30}
    bio=profile(doc,0,lambda k:fields.get(k,0))
    assert bio.attributes=={"Glove low":82,"Agility":91}
    assert bio.potential=="Starter" and bio.birth is None and bio.draft is None
    assert bio.secondary is None and bio.overall==85

def test_goalie_rates_and_empty_denominators():
    from nhl27_stats import derive
    line=dict(gp=3,losses=1,otl=1,goals_against=6,shots_against=60,toi=7200)
    v=derive(line,True)
    assert (v["wins"],v["save_pct"],v["gaa"])==(1,0.9,3.0)
    line.update(goals_against=0,shots_against=0,toi=0)
    v=derive(line,True)
    assert v["save_pct"] is None and v["gaa"] is None

def test_editor_rejects_unreviewed_or_stale(tmp_path):
    from types import SimpleNamespace
    from editor import Edit,Editor
    instance=Editor()
    request=Edit(version='v1',offset=0,playerId=11)
    source=SimpleNamespace(players={0:object()},stream=bytes(140)+bytes([11,0]),check_source=lambda:None)
    instance.bind(source,'v1')
    with pytest.raises(ValueError,match='Review'):
        instance.handle('export',request,tmp_path)
    with pytest.raises(ValueError,match='Snapshot changed'):
        instance.handle('preview',request.model_copy(update={'version':'v2'}),tmp_path)
    with pytest.raises(ValueError,match='no longer matches'):
        instance.handle('fields',request.model_copy(update={'playerId':12}),tmp_path)
    assert not list(tmp_path.iterdir())

def test_editor_rejects_unknown_and_invalid_changes(monkeypatch):
    import editor
    monkeypatch.setattr(editor,'fields',lambda *_:dict(jersey_tuck=dict(
        min=0,max=2,value=0,step=1,label='Tuck',choices={0:'None',1:'Left',2:'Right'})))
    for changes in [{'helmet':1},{'jersey_tuck':3},{'jersey_tuck':'1'},{}]:
        with pytest.raises(ValueError):
            editor.stage(None,0,changes)

def test_gear_requires_recognized_skater_layout():
    from editor import GEAR
    for key,values in [('jersey_tuck',[0,1,2]),('shoulder_pads',[0,1])]:
        field=GEAR[key]
        assert list(field.choices)==values
        for v in values:
            assert field.read(bytes(field.offset)+field.encode(v),0)==v
        with pytest.raises(ValueError):
            field.encode(99)

@pytest.mark.parametrize("same_day,delta,team,accepted",[
    (True,0,20,True),(True,1,20,False),(True,0,21,False),
    (False,0,20,False),(False,1,20,True),(False,2,20,False),
])
def test_trial_interval(tmp_path,monkeypatch,same_day,delta,team,accepted):
    from types import SimpleNamespace
    from datetime import date,timedelta
    monkeypatch.setattr(service,"token","test")
    monkeypatch.setattr(service.editor,"source",tmp_path)
    monkeypatch.setattr(service.editor,"version","base",raising=False)
    day=date(2026,11,2)
    league=SimpleNamespace(slot="BeAGM0",controlledTeam=team,
        overview=SimpleNamespace(simulationDate=day+timedelta(days=delta)))
    monkeypatch.setattr(service,"read",lambda folder:league)
    req=service.TrialCheck(folder=tmp_path/"BeAGM0",team=20,before=day.isoformat(),
        version="base",sameDay=same_day)
    if accepted:
        assert service.trial(req,"Bearer test") is league
    else:
        with pytest.raises(service.HTTPException) as error:
            service.trial(req,"Bearer test")
        assert error.value.status_code==422

def box_row(**changes):
    import events
    row=dict.fromkeys(events.WIDTHS,0)
    # Home wins 3-2: 1-0, 0-2, 2-0.
    row.update(zmTO=3,kHFP=2,bNTK=1,Beae=2,iQZt=2,LBSP=30,MQYO=25,wtEU=10,OFkm=8,SWNs=12,XMmV=9,JYmn=9,BrHt=7,
        ZxnE=9,zmuE=10,NaGq=11,UTEF=8,PQJS=41,sBrT=52,AgWW=8,TLPM=8,Yzmf=41)
    row.update(changes)
    return row

def test_box_score_reads_periods_and_people():
    import events
    b=events.box(box_row())
    assert (b.home.goals,b.away.goals,b.home.shots,b.home.shotPeriods)==((1,0,2),(0,2,0),30,(10,8,12))
    assert (b.home.faceoffs,b.away.faceoffs)==(30,8)
    # References are stored one above the player ID, and zero is nobody.
    assert (b.home.goalie,b.away.goalie,b.winner,b.stars)==(40,51,7,[7,40])

def test_box_score_shootout_award_belongs_to_no_period():
    import events
    b=events.box(box_row(zmTO=3,kHFP=2,Beae=1,CBgE=1,qmNJ=1,MHrI=3))
    assert (sum(b.home.goals),b.home.shootout,b.attempts)==(2,1,3)

def test_box_score_is_dropped_when_parts_do_not_add_up():
    import events
    assert events.box(box_row(Beae=1)) is None
    assert events.box(box_row(SWNs=11)).home.shotPeriods is None
