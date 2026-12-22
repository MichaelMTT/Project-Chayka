from datetime import date
from types import SimpleNamespace as NS
import sqlite3
import zlib

import pytest
from adapter import League
from franchise import Overview
from progression import compare_ratings, Progression
from service import compare_snapshot


def player(pid=1, speed=80, overall=81, birth=date(2001,1,1), position="C", team=20):
    return NS(playerId=pid, name="Player", position=position, team=team,
              bio=NS(birth=birth, attributes={"Speed":speed}, overall=overall))


def test_rating_changes_include_traded_players_and_skip_missing_values():
    old = NS(players=[player(),player(2),player(3)])
    new = NS(players=[player(speed=84,team=34),player(2,overall=79),player(3,overall=None)])
    new.players[0].bio.attributes["New"] = 99
    report = compare_ratings(old,new)
    assert report.compared == 3
    assert [(x.playerId,x.field,x.before,x.after) for x in report.deltas] == [
        (1,"Speed",80,84),(2,"Stored overall",81,79)]


@pytest.mark.parametrize("variant",["duplicate", "birth", "missing", "goalie", "name", "zero"])
def test_uncertain_identity(variant):
    old = NS(players=[player()])
    new = NS(players=[player(speed=90)])
    if variant=="duplicate": old.players.append(player())
    if variant=="birth": new.players[0].bio.birth = None
    if variant=="missing": old.players.clear()
    if variant=="goalie": new.players[0].position = "G"
    if variant=="name": new.players[0].name = "Other"
    if variant=="zero": old.players[0].playerId = new.players[0].playerId = 0
    result = compare_ratings(old,new)
    assert not result.deltas and result.unmatched == 1


def test_reload_preserves_last_comparison_and_rewind_clears():
    db = sqlite3.connect(":memory:")
    db.executescript("CREATE TABLE snapshots(folder,version,payload); CREATE TABLE latest(folder,version);")
    previous = League(slot="BeAGM0",version="a",overview=Overview(simulationDate=date(2026,11,1)),
                      controlledTeam=20,teams={},players=[],frames=1,headers=0,checksums=0,statsError=None,
                      progression=Progression(compared=5,unmatched=0,deltas=[]))
    previous.observedChanges = []
    db.execute("INSERT INTO snapshots VALUES ('test','a',?)",(zlib.compress(previous.model_dump_json().encode()),))
    db.execute("INSERT INTO latest VALUES ('test','a')")
    current = previous.model_copy(deep=True)
    current.observedChanges = None
    current.progression = None
    compare_snapshot(db,"test",current)
    assert current.progression.compared == 5
    assert current.observedChanges == []
    current.version = "b"
    current.observedChanges = None
    current.progression = None
    current.overview.simulationDate = date(2026,10,1)
    compare_snapshot(db,"test",current)
    assert current.progression is None
    assert current.observedChanges is None
    db.close()
