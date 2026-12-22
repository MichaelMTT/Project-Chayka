"""One read-only source per desktop session. All edits are copy-only."""
from __future__ import annotations
from copy import copy
from datetime import datetime, timezone
from pathlib import Path
import hashlib, json, secrets, struct, threading
from pydantic import BaseModel, StrictInt, StrictStr, ConfigDict
from adapter import NHL27Document, read
from roster_checks import preflight, verify_clubs, annual_estimate
from franchise import overview
from profiles import GOALIE, COUNTRIES, STYLES, POSITIONS, POTENTIAL
from nhl27_profile import ExportCancelled
from nhl27_fields import FIELD_MAP, NHL27Field
# Per-record fields in the verified 964-byte skater layout only. The editor
# still handles encoding, compressed stream reconstruction and verification.
GEAR={
 "helmet":NHL27Field("helmet","Helmet",0x31C,4,choices={23:"CCM FitLite",32:"Bauer RE-AKT 155"}),
 "jersey_tuck":NHL27Field("jersey_tuck","Jersey tuck",0x300,4,maximum=2,choices={0:"No tuck",1:"Left tuck",2:"Right tuck"}),
 "shoulder_pads":NHL27Field("shoulder_pads","Shoulder pads",0x358,4,maximum=1,choices={0:"Small",1:"Big"}),
}
FIELD_MAP.update(GEAR)
FIELD_MAP["elite_edges_tier"]=NHL27Field("elite_edges_tier","Elite Edges",0x2F8,4,minimum=1,maximum=3,choices={1:"Specialist",2:"All-Star",3:"Elite"})

def known_edges_layout(stream,offset):
    # Only the exact second-slot arrangement observed in controlled skater saves.
    if len(stream)-offset<964:return False
    values=struct.unpack_from("<6I",stream,offset+0x2E8)
    return values[:4]==(9,1,11,2) and values[4] in (1,2,3) and values[5]==2

from nhl27_stats import HEAL_VALUES
from nhl27_payroll import verified_teams
from nhl27_growth import ATTRIBUTE_KEYS

class Target(BaseModel):
    model_config=ConfigDict(extra="forbid")
    offset:StrictInt
    playerId:StrictInt
    values:dict[str,StrictInt|StrictStr]

class Edit(BaseModel):
    model_config=ConfigDict(extra='forbid')
    offset:StrictInt
    playerId:StrictInt
    version:str
    values:dict[str,StrictInt|StrictStr]={}
    ticket:str|None=None
    batch:list[Target]=[]
    mode:StrictStr='ratings'
    year:StrictInt|None=None

GROUPS={
 "Biography":"first_name last_name birthplace birth_year birth_month birth_day nationality height weight shoots jersey",
 "Role":"position secondary_position player_type fighting_tendency potential precision",
 "Contract":"salary term contract_type",
 "Portrait":"portrait_flag portrait_id",
}
LABELS={"elite_edges_tier":"X-Factor - Elite Edges tier (experimental)","jersey":"Preferred jersey number","precision":"Potential accuracy","term":"Remaining years","salary":"Annual salary ($)","portrait_flag":"In-game portrait","portrait_id":"Game portrait ID","shoots":"Hand","active_overall":"Stored overall"}
OPTIONS={"shoots":{0:"Left",1:"Right"},"nationality":COUNTRIES,"portrait_flag":{0:"Disabled",1:"Enabled"},
 "contract_type":{0:"One-way",1:"Two-way"},"fighting_tendency":dict(enumerate(["Never","Rarely","Sometimes","Often"])),
 "precision":dict(enumerate(["High","Medium 1","Medium 2","Medium 3","Low 4","Low 5"]))}

def equipment_layout(doc, offset):
    return (offset >= 0 and offset + 964 <= len(doc.stream)
            and doc.position(offset) != 4 and len(doc.inner) == 11
            and all(i in doc.players for i in (offset - 964, offset, offset + 964)))


def fields(doc,offset):
    role=doc.position(offset)
    goalie=role==4
    levels=POTENTIAL["G" if goalie else "D" if role==3 else "F"]+["Elite","Franchise"]
    positions={i:v for i,v in enumerate(POSITIONS) if (i==5)==goalie}
    styles={0:"Stand-up",1:"Hybrid",2:"Butterfly"} if goalie else {k:v for k,v in STYLES.items() if (k<=4)==(role==3)}
    options={**OPTIONS,"player_type":styles,"position":positions,"secondary_position":{**positions,255:"None"},
             "potential":dict(enumerate(levels,1))}
    groups={k:v.split() for k,v in GROUPS.items()}
    groups["Attributes"]=[k for k in FIELD_MAP if k.startswith("active_") and doc.field_enabled(offset,k)]
    if equipment_layout(doc, offset):
        if known_edges_layout(doc.stream,offset):
            groups["Role"].append("elite_edges_tier")
        groups["Equipment"]=[k for k,f in GEAR.items() if doc.original(offset,k) in f.choices]
    result={}
    if doc.team_frame is not None and doc.contract_status(offset)==0:
        assignment=doc.assignment(offset)
        if assignment and assignment[2]==doc.roster_number(offset) and 1<=assignment[2]<=98:
            result["roster_number"]=dict(group="Biography",label="Assigned jersey number (experimental)",value=assignment[2],choices=None,min=1,max=98,step=1)
    for group,keys in groups.items():
        if group=="Contract" and (doc.contract_status(offset)!=0 or doc.team_ids(offset)[1] not in verified_teams(doc)):
            continue
        for key in keys:
            f=doc.field_for(offset,key)
            value=doc.original(offset,key)
            label=LABELS.get(key) or (GOALIE.get(key[7:]) if goalie and key.startswith("active_") else None) or key.removeprefix("active_").replace("_"," ").capitalize()
            choices=options.get(key,f.choices)
            if choices and value not in choices:
                continue
            result[key]=dict(group=group,label=label,value=value,choices=choices,
                min=max(1,f.minimum) if key.startswith("active_") or key in ("term","salary") else f.minimum,
                max=f.maximum,step=5000 if key=="salary" else 1)
    if doc.original(offset,"injury_type") or doc.original(offset,"injury_date"):
        result["heal"]=dict(group="Health",label="Injury",value=0,choices={0:"Keep injury",1:"Heal injury"},min=0,max=1,step=1)
    return result

def stage(doc,offset,values):
    if "active_overall" in values:
        raise ValueError("Stored overall is read-only.")
    spec=fields(doc,offset)
    changes={}
    review=[]
    for k,v in values.items():
        if k not in spec:raise ValueError("Unsupported edit: "+k)
        f=spec[k]
        if v==f["value"]:continue
        if type(v)!=type(f["value"]):raise ValueError("Wrong type for "+f["label"])
        if type(v)==int:
            if not f["min"]<=v<=f["max"] or v%f["step"] or (f["choices"] and v not in f["choices"]):
                raise ValueError("Invalid value for "+f["label"])
        elif k=="birthplace":
            v=v.strip().upper()
        options=f["choices"] or {}
        review.append(dict(label=f["label"],before=options.get(f["value"],f["value"]),after=options.get(v,v)))
        if k=="heal":changes.update(HEAL_VALUES)
        else:changes[k]=v
    if not changes:raise ValueError("Change at least one field.")
    number=changes.pop("roster_number",None)
    if number is not None:
        doc.ensure_number(offset,number)
        for (other,key),pending in doc.pending.items():
            if (key=="roster_number" and other!=offset and pending==number
                    and doc.registered_team(other)==doc.registered_team(offset)):
                raise ValueError("Jersey number already proposed for a teammate.")
    doc.stage(offset,changes)
    if number is not None:doc._set_pending({**doc.pending,(offset,"roster_number"):number})
    if not doc.pending:raise ValueError("No changes.")
    if doc.position(offset)!=4 and any(k in ATTRIBUTE_KEYS for k in changes):
        doc.growth_shifts()
        if offset not in (getattr(doc,"_growth_rows",None) or {}):
            raise ValueError("No verified growth record for this player. Attribute export blocked.")
    return dict(changes=review,base=len(doc.base_shifts()),growth=len(doc.growth_shifts()),
                mirrors=len(doc.shown_overall_mirrors()),payroll=len(doc.payroll_plan()))

def validate_contract_batch(doc, rows):
    if len({r.playerId for r in rows}) != len(rows):
        raise ValueError("Duplicate contract player.")
    _, rules = overview(doc)
    owner = None
    for row in rows:
        if row.offset not in doc.players or not row.values or not set(row.values) <= {"salary", "term", "contract_type"}:
            raise ValueError("Use only salary, remaining years and contract type.")
        team, club = doc.team_ids(row.offset)
        if owner is None:
            owner = club
        if club != owner or club < 0 or team != club or doc.contract_status(row.offset) != 0:
            raise ValueError("Select signed players on one NHL roster.")
        if doc.team_league(club) != 0 or any(type(value) is not int for value in row.values.values()):
            raise ValueError("Expected an NHL team and whole contract values.")
        if not 1 <= row.values.get("term", 1) <= 8 or row.values.get("contract_type", 0) not in (0, 1):
            raise ValueError("Use one to eight years and a one-way or two-way contract.")
        salary = row.values.get("salary")
        if salary is not None and (salary % 5000 or salary < max(5000, rules.minimum or 0)
                                    or salary > (rules.cap or 327675000)):
            raise ValueError(f"{doc.players[row.offset].full_name} needs a salary in $5,000 steps within league limits.")
    return owner, rules


def contract_limits(doc, owner, rules):
    if rules.capEnabled is False:
        return []
    amount = annual_estimate(doc, owner)
    if rules.capEnabled is None or None in (amount, rules.floor, rules.cap):
        return ["Annual payroll could not be verified."]
    if not rules.floor <= amount <= rules.cap:
        return ["Estimated annual commitments fall outside the stored cap range."]
    return []


class Editor:
    def __init__(self):
        self.lock=threading.RLock()
        self.source=None
        self.preview=None

    def bind(self,doc,version,league=None):
        with self.lock:
            self.league=league
            self.source=doc
            self.version=version
            self.preview=None

    def handle(self,action,req,root):
        with self.lock:
            # A failed replacement review must not leave an earlier ticket usable.
            if action=="preview":
                self.preview=None
            if not self.source or self.version!=req.version:
                raise ValueError("Snapshot changed. Reload the save.")
            doc=copy(self.source)
            doc.pending={}
            doc.check_source()
            if req.offset not in doc.players or struct.unpack_from("<H",doc.stream,req.offset+0x8C)[0]!=req.playerId:
                raise ValueError("Player no longer matches this snapshot.")
            if action=="fields":return fields(doc,req.offset)
            if action=="preview":
                if req.batch:
                    if len(req.batch)>50 or req.values or len({row.offset for row in req.batch})!=len(req.batch):
                        raise ValueError("Choose 1 to 50 distinct players.")
                    if req.mode=="roster":
                        doc,review=preflight(doc,req.batch)
                        if review["reviewOnly"]:
                            return dict(**review,ticket=None)
                    else:
                        changes=[]
                        if req.mode=="contracts":
                            owner,rules=validate_contract_batch(doc,req.batch)
                        for row in req.batch:
                            if row.offset not in doc.players or struct.unpack_from("<H",doc.stream,row.offset+0x8C)[0]!=row.playerId:
                                raise ValueError("Batch player no longer matches this snapshot.")
                            name=doc.players[row.offset].full_name
                            if req.mode=="prospects":
                                if not req.year or doc.original(row.offset,"draft_year")!=req.year or doc.original(row.offset,"draft_round") or doc.team_ids(row.offset)[1]!=-1 or doc.contract_status(row.offset)!=1:
                                    raise ValueError("Only undrafted players from the chosen year are eligible.")
                                if set(row.values)!={"first_name","last_name","shoots","portrait_flag"} or row.values["portrait_flag"]!=0:
                                    raise ValueError("Invalid prospect profile.")
                            elif req.mode!="contracts" and (req.mode!="ratings" or not row.values or any(key not in ATTRIBUTE_KEYS for key in row.values)):
                                raise ValueError("Only individual ratings are allowed in bulk.")
                            elif req.mode=="ratings" and doc.position(row.offset)==4:
                                raise ValueError("Edit goalies individually in their player profiles.")
                            try:
                                review=stage(doc,row.offset,row.values)
                            except ValueError as exc:
                                raise ValueError(f"{name} - {exc}") from exc
                            changes.extend({**item,"player":name} for item in review["changes"])
                        review["changes"]=changes
                        if req.mode=="contracts":
                            notices=contract_limits(doc,owner,rules)
                            if notices:
                                return dict(**review,ticket=None,reviewOnly=notices)
                else:
                    review=stage(doc,req.offset,req.values)
                ticket=secrets.token_hex(24)
                self.preview=(ticket,req,doc,review)
                return dict(**review,ticket=ticket)
            if action!="export" or not self.preview or req.ticket!=self.preview[0] or req.model_copy(update={"ticket":None})!=self.preview[1]:
                raise ValueError("Review the current changes first.")
            _,_,staged,review=self.preview
            self.preview=None
            return export_copy(staged,root,review,self.version)

def export_copy(doc,root,review,version):
    root=Path(root).resolve()
    if root.is_relative_to(doc.source.parent):raise ValueError("Output must be outside the source slot.")
    root.mkdir(parents=True,exist_ok=True)
    stamp=datetime.now(timezone.utc).strftime("%Y%m%d-%H%M%S-%f")
    job=root/(stamp+"-"+secrets.token_hex(4))
    job.mkdir()
    stage_dir=job/"pending"
    if not doc.slot_name.startswith("BeAGM") or not doc.slot_name[5:].isdigit():raise ValueError("Unexpected slot name.")
    # Allow only the verified single-number case. Never opt into unknown INDEX extras.
    jersey_only=len(doc.pending)==1 and next(iter(doc.pending))[1]=="roster_number"
    requested = []
    def approve_growth(size):
        requested.append(size)
        return (jersey_only and len(doc.inner)==11 and 0<size<4096
                and not getattr(doc,"index_extras_preserved",False))
    try:output,report=doc.export(stage_dir,confirm_expand=approve_growth)
    except ExportCancelled as exc:
        detail = f" by {requested[-1]:,} bytes" if requested else ""
        raise ValueError(f"Changes would increase the save size{detail}. Try one player or another checkpoint. No copy was exported.") from exc
    checked=[]
    league=read(stage_dir,capture=checked.append)
    decoded=checked[0]
    if league.slot!=doc.slot_name or any(decoded.original(off,k)!=v for (off,k),v in doc.pending.items()):
        raise ValueError("Independent field validation failed.")
    for (off,key),value in doc.pending.items():
        if key=="roster_number" and decoded.assignment(off)[2]!=value:raise ValueError("Jersey registration did not persist.")
    if any(k=="roster_team" for _,k in doc.pending):
        verify_clubs(doc,decoded)
        for off,values in doc.roster_plan().player_values.items():
            if decoded.registered_team(off)!=values["roster_team"] or decoded.roster_number(off)!=values["roster_number"] or decoded.team_ids(off)[1]!=doc.team_ids(off)[1]:
                raise ValueError("Native roster registration validation failed.")
    for name,expected in (("DATA",doc.data),("INDEX",doc.index)):
        if (stage_dir/"original"/name).read_bytes()!=expected:raise ValueError("Backup mismatch")
    doc.check_source()
    audit=dict(slot=league.slot,source=version,output=league.version,checksums=league.checksums,
               timestamp=stamp,review=review,inGameVerified=False)
    (job/"audit.json").write_text(json.dumps(audit,indent=2),encoding="utf8")
    stage_dir.rename(job/league.slot)
    return dict(folder=str(job/league.slot),checksums=league.checksums,slot=league.slot)

editor=Editor()
