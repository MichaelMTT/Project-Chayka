"""Read-only adapter for the pinned Bobic1983 profile."""
from datetime import date
import hashlib
import sys
from pathlib import Path
from dataclasses import asdict
from pydantic import BaseModel

sys.path.insert(0, str(Path(__file__).parent / "vendor/editor"))
from nhl27_profile import NHL27Document, check_header_crcs, check_data_crcs
from nhl27_stats import stat_table, player_offset, derive
from profiles import Bio,profile

from franchise import Overview, overview

from season import Injury, Move, injury
import struct

class Player(BaseModel):
    bio: Bio
    prospectYear: int|None=None
    portraitId: int
    portraitEnabled: bool
    playerId: int
    injury: Injury | None
    offset: int
    name: str
    city: str
    team: int
    owner: int
    position: str
    salary: int
    term: int
    statusCode: int
    typeCode: int
    stats: list[dict] = []

from events import Activity, activity

class League(BaseModel):
    activity:list[Activity]|None=None
    moves: list[Move] = []
    baseline: date | None = None
    overview: Overview
    controlledTeam: int | None
    slot: str
    version: str
    artwork: dict[int,int]={}
    teams: dict[int,str]
    players: list[Player]
    frames: int
    headers: int
    checksums: int
    statsError: str | None

def read(folder: Path,capture=None) -> League:
    for name in ("DATA","INDEX"):
        path = folder / name
        if not path.is_file() or not path.stat().st_size:
            raise ValueError("Select a slot containing nonempty DATA and INDEX files.")
    doc = NHL27Document(folder / "DATA")
    headers = checksums = 0
    for frame in doc.inner:
        if frame.decoded.startswith(b"DB\0\x08"):
            headers += check_header_crcs(frame.decoded)
            checksums += check_data_crcs(frame.decoded)
    if not headers or not checksums or not doc.players:
        raise ValueError("Missing database checksums or player records.")
    players = {}
    teams = set(doc.team_records) | set(doc.franchise_teams)
    for offset, p in doc.players.items():
        team, owner = doc.team_ids(offset)
        teams.add(team)
        def field(key):
            return doc.original(offset, key)
        players[offset] = Player(prospectYear=field("draft_year") if owner==-1 and doc.contract_status(offset)==1 and field("draft_round")==0 and 2026<=field("draft_year")<2155 else None,portraitId=p.portrait_id,portraitEnabled=bool(p.portrait_flag),bio=profile(doc,offset,field),playerId=struct.unpack_from('<H',doc.stream,offset+0x8C)[0],injury=injury(field),offset=offset, name=p.full_name, city=p.city,
            team=team, owner=owner, position=dict(enumerate(["C","LW","RW","LD","RD","G"])).get(field("position"),"—"),
            salary=field("salary"), term=field("term"), statusCode=doc.contract_status(offset),
            typeCode=field("contract_type"))
    lines, error = stat_table(doc)
    for line in lines:
        try:
            key = player_offset(doc,line)
        except ValueError:
            continue
        players[key].stats.append({**asdict(line),'values':derive(line.values,line.goalie)})
    team, summary = overview(doc)
    feed=activity(doc,list(players.values()))
    doc.check_source()
    if capture:capture(doc)
    return League(activity=feed,overview=summary, controlledTeam=team, slot=doc.slot_name, frames=len(doc.inner), headers=headers, checksums=checksums,
        version=doc.source_file_hash+"."+hashlib.sha256(doc.index).hexdigest(),
        artwork={k:r.art for k,r in doc.team_records.items() if r.render_art<10000 and r.art==r.render_art},
        teams={k:doc.team_name(k) if k>=0 else "Unassigned" for k in sorted(teams)},
        players=list(players.values()), statsError=error)
