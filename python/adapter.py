"""Read-only adapter for the pinned Bobic1983 profile."""
from datetime import date
import hashlib
import sys
from pathlib import Path
from dataclasses import asdict
from pydantic import BaseModel

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "vendor/editor"))
from nhl27_profile import NHL27Document as BaseDocument, check_header_crcs, check_data_crcs
from nhl27_stats import stat_table, player_offset, derive, STATS_FRAME
from profiles import Bio,profile

from franchise import Overview, overview

from season import Injury, Move, injury
from progression import Progression
from observed_changes import ObservedChange
import struct

from nhl27_team_records import set_bits
from nhl27_payroll import PayrollChange,payroll_check,stored_totals,totals,original_state
from dataclasses import replace
import front_office
from front_office import Dossier,FrontOffice

class NHL27Document(BaseDocument):
    # Rewritten saves loaded, saved and reloaded in NHL 27. See docs/companion/SAVE_FORMAT.md.
    one_piece_writes=True

    def field_for(self,offset,key,position=None):
        field=super().field_for(offset,key,position)
        if key.startswith("xf_") and (self.position(offset) if position is None else position)==4:
            return replace(field,offset=field.offset-front_office.SKATER_XF+front_office.GOALIE_XF)
        return field

    def payroll_plan(self):
        plan=list(super().payroll_plan())
        moves={o:v for (o,k),v in self.pending.items() if k=="trade_owner"}
        if not moves:return plan
        # In season the game recomputes totals itself, and writing them made a save unloadable.
        if payroll_check(self)[2] is not None:return plan
        def after(doc,offset):
            _,_,status,salary,kind=original_state(doc,offset)
            return self.pending[offset,"trade_team"],self.pending[offset,"trade_owner"],status,salary,kind
        old,new=totals(self,original_state,moves),totals(self,after,moves)
        stored=stored_totals(self)
        for team in sorted(set(old)|set(new)):
            delta=new.get(team,0)-old.get(team,0)
            if not delta:continue
            if team not in stored or team not in payroll_check(self)[1]:raise ValueError("Payroll of "+self.team_name(team)+" could not be verified.")
            index,value,at,core=stored[team]
            plan.append(PayrollChange(team,value,value+delta,index,at,core,core+delta))
        return plan

    def assignment(self,offset):
        team=self.team_ids(offset)[0]
        if self.registered_team(offset)!=team:return None
        pid=struct.unpack_from("<H",self.stream,offset+0x8C)[0]
        index,row=self._registered_rows[pid]
        table=self.roster_table()
        return team,index,table.fields["sVRt"].read_int(row)

    def ensure_number(self,offset,value):
        assignment=self.assignment(offset)
        if not assignment or self.roster_number(offset)!=assignment[2]:
            raise ValueError("No unambiguous matching jersey assignment.")
        if type(value)!=int or not 1<=value<=98:raise ValueError("Select a number from 1 to 98.")
        team,index,_=assignment
        t=self.roster_table()
        for i in t.active_indices():
            if i==index:continue
            row=t.row(i)
            if t.fields["dXSB"].read_int(row)==team and t.fields["sVRt"].read_int(row)==value:
                raise ValueError("This number is already assigned on this team.")
        return index

    def apply_team_changes(self,streams):
        super().apply_team_changes(streams)
        front_office.apply_rows(self,streams)
        for (offset,key),value in self.pending.items():
            if key!="roster_number":continue
            index=self.ensure_number(offset,value)
            t=self.roster_table()
            f=t.fields["sVRt"]
            data=streams.setdefault(self.team_frame,bytearray(self.inner[self.team_frame].decoded))
            start=t.offset+t.row_start+index*t.row_size
            data[start:start+t.row_size]=set_bits(data[start:start+t.row_size],f.bit,f.width,value)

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
    file: Dossier = Dossier()

from events import Activity, activity

def stat_values(line, frame):
    values = derive(line.values, line.goalie)
    if not line.goalie:
        return values
    # The playoff and simulated league layouts differ. Never turn relief
    # appearances into decisions when no verified win counters are available.
    values["wins"] = None
    if line.game_type not in (0, 9) or line.league not in (0, 1):
        return values
    raw = frame[line.at:line.at + line.size]
    if len(raw) != 48:
        raise ValueError("Incomplete goalie season record.")
    ot_wins = struct.unpack_from("<H", raw, 22)[0]
    so_wins = struct.unpack_from("<H", raw, 34)[0]
    so_losses = struct.unpack_from("<H", raw, 20)[0]
    wins = raw[46] + ot_wins + so_wins
    otl = values["otl"] + so_losses
    if wins + values["losses"] + otl > values["gp"]:
        values.update(wins=None, losses=None, otl=None)
    else:
        values.update(wins=wins, otl=otl)
    return values


class League(BaseModel):
    office: FrontOffice = FrontOffice()
    progression: Progression | None = None
    observedChanges: list[ObservedChange] | None = None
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
            typeCode=field("contract_type"),file=front_office.dossier(doc,offset))
    lines, error = stat_table(doc)
    for line in lines:
        try:
            key = player_offset(doc,line)
        except ValueError:
            continue
        players[key].stats.append({**asdict(line),'values':stat_values(line, doc.inner[STATS_FRAME].decoded)})
    team, summary = overview(doc)
    feed=activity(doc,list(players.values()))
    doc.check_source()
    if capture:capture(doc)
    clubs={r.id for r in doc.team_records.values() if r.league in (0,1)}
    return League(office=front_office.read_league(doc,clubs),activity=feed,overview=summary, controlledTeam=team, slot=doc.slot_name, frames=len(doc.inner), headers=headers, checksums=checksums,
        version=doc.source_file_hash+"."+hashlib.sha256(doc.index).hexdigest(),
        artwork={k:r.art for k,r in doc.team_records.items() if r.render_art<10000 and r.art==r.render_art},
        teams={k:doc.team_name(k) if k>=0 else "Unassigned" for k in sorted(teams)},
        players=list(players.values()), statsError=error)
