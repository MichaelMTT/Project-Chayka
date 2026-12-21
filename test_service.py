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
