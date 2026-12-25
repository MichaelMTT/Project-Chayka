"""X-Factors, contract clauses, extensions, morale, lines, picks and trades.

Every offset here was checked against native saves (docs/companion/DATA_MAPPING.md).
The trade and extension footprints copy what the game itself changed between two
saves of the same franchise. Readers return None when a layout does not match.
"""
from __future__ import annotations
from collections import defaultdict
import struct

from pydantic import BaseModel, ConfigDict, StrictInt

from nhl27_fields import FIELD_MAP, NHL27Field
from nhl27_rosters import live_rows, raw_owner, raw_team, roster_tables, system
from nhl27_team_records import set_bits
from nhl_db_schema import tables

NONE = 0xFFFFFFFF
SKATER_ABILITIES = {
    0: "Wheels", 1: "Elite Edges", 2: "Second Wind", 3: "Rocket", 4: "Quick Release", 5: "One T",
    6: "Pressure+", 7: "Backhand Beauty", 8: "Send It", 9: "Tape to Tape", 11: "Ankle Breaker",
    12: "Big Rig", 13: "Unstoppable", 15: "Big Tipper", 16: "Quick Draw",
    17: "Born Leader", 18: "Truculence", 19: "Spark Plug", 21: "Hipster",
    22: "Stick 'Em Up", 23: "Quick Pick", 24: "No Contest", 25: "Warrior"}
GOALIE_ABILITIES = {26: "Post to Post", 27: "Sponge", 28: "Dialed In", 29: "Show Stopper", 30: "Recharge"}
UNUSED_ABILITIES = {10: "Third Eye", 14: "Magnetic", 20: "Jacked Up"}
ABILITIES = {**SKATER_ABILITIES, **GOALIE_ABILITIES, **UNUSED_ABILITIES}
TIERS = {0: "None", 1: "Specialist", 2: "All-Star", 3: "Elite"}
CLAUSES = {0: "No clause", 1: "M-NTC", 2: "M-NTC + NMC", 3: "NTC", 4: "NMC"}
MODIFIED = (1, 2)          # clause codes that carry a trade-list size
DEFAULT_LIST = 10
SKATER_XF, GOALIE_XF = 0x2E8, 0x264
YEARS = 10

XF_KEYS = [f"xf_id_{i}" for i in range(3)] + [f"xf_tier_{i}" for i in range(3)]
CLAUSE_KEYS = [f"clause_{i}" for i in range(YEARS)]
LIST_KEYS = [f"clause_teams_{i}" for i in range(YEARS)]
MORALE = {"morale_overall": "Overall morale", "morale_team": "Team performance",
          "morale_individual": "Individual performance", "morale_teammates": "Teammates",
          "morale_management": "Management"}

for _i in range(3):
    FIELD_MAP[f"xf_id_{_i}"] = NHL27Field(f"xf_id_{_i}", f"X-Factor {_i+1}", SKATER_XF+4*_i, 4, maximum=NONE)
    FIELD_MAP[f"xf_tier_{_i}"] = NHL27Field(f"xf_tier_{_i}", f"X-Factor {_i+1} tier", SKATER_XF+12+4*_i, 4, maximum=3)
for _i in range(YEARS):
    FIELD_MAP[f"clause_{_i}"] = NHL27Field(f"clause_{_i}", f"Clause year {_i+1}", 0x137+_i, maximum=4)
    FIELD_MAP[f"clause_teams_{_i}"] = NHL27Field(f"clause_teams_{_i}", f"List size year {_i+1}", 0x141+_i, maximum=31)
FIELD_MAP.update({f.key: f for f in (
    NHL27Field("extension_salary", "Extension salary", 0xA6, 2, maximum=327675000, kind="salary"),
    NHL27Field("extension_term", "Extension years", 0x157, maximum=8),
    NHL27Field("extension_day", "Extension signed", 0xAC, 2, maximum=65535),
    NHL27Field("ask_salary", "Asking price", 0xA8, 2, maximum=327675000, kind="salary"),
    NHL27Field("ask_term", "Asking years", 0x156, maximum=8),
    NHL27Field("talks_left", "Talks left", 0x158, maximum=255),
    NHL27Field("trade_team", "Club", 0x11A, 2, maximum=511),
    NHL27Field("trade_owner", "Contract owner", 0x1AF, maximum=127),
    NHL27Field("trade_day", "Acquired", 0x11C, 2, maximum=65535),
    NHL27Field("trade_number", "Jersey number", 0x176, maximum=99),
    NHL27Field("trade_how", "Acquisition", 0x177, maximum=255),
    NHL27Field("trade_from", "Previous club", 0x1B6, maximum=127),
)})


class Ability(BaseModel):
    id: int
    name: str
    tier: int


class Deal(BaseModel):
    salary: int
    term: int


class Dossier(BaseModel):
    abilities: list[Ability] | None = None
    clauses: list[int] = []
    clauseTeams: list[int] = []
    extension: Deal | None = None
    extensionClauses: list[int] = []
    ask: Deal | None = None
    talksLeft: int = 0
    morale: dict[str, int] | None = None
    acquired: int | None = None


def dossier(doc, offset) -> Dossier:
    get = lambda key: doc.original(offset, key)
    ids, tiers = [[get(k) for k in keys] for keys in (XF_KEYS[:3], XF_KEYS[3:])]
    pool = GOALIE_ABILITIES if doc.position(offset) == 4 else SKATER_ABILITIES
    valid = all((a == NONE and t == 0) or ((a in pool or a in UNUSED_ABILITIES) and 1 <= t <= 3)
                for a, t in zip(ids, tiers))
    abilities = [Ability(id=a, name=ABILITIES[a], tier=t) for a, t in zip(ids, tiers) if a != NONE] if valid else None
    codes, sizes = [get(k) for k in CLAUSE_KEYS], [get(k) for k in LIST_KEYS]
    if any(c not in CLAUSES for c in codes):
        codes = sizes = []
    signed = doc.contract_status(offset) == 0
    term = min(get("term"), YEARS) if signed else 0
    ext = Deal(salary=get("extension_salary"), term=get("extension_term")) if signed and get("extension_salary") else None
    ask = Deal(salary=get("ask_salary"), term=get("ask_term")) if get("ask_salary") else None
    morale = {k.removeprefix("morale_"): get(k) for k in MORALE}
    return Dossier(abilities=abilities, clauses=codes[:term], clauseTeams=sizes[:term], extension=ext,
                   extensionClauses=codes[term:term+ext.term] if ext else [], ask=ask, talksLeft=get("talks_left"),
                   morale=morale if any(morale.values()) else None, acquired=get("trade_day") or None)


# --- League tables -----------------------------------------------------------
class Pick(BaseModel):
    row: int
    year: int
    round: int
    original: int
    owner: int
    overall: int


class BlockItem(BaseModel):
    team: int
    kind: str                       # "wants", "shopping" (a type of asset) or "offers" (one named asset)
    value: int
    role: int | None = None
    position: str | None = None
    ages: tuple[int, int] | None = None
    rounds: tuple[int, int] | None = None
    draft: int | None = None        # draft year offset: 1 next draft, 2 the one after
    playerId: int | None = None
    pick: tuple[int, int, int] | None = None   # draft offset, round, original club


class LineRow(BaseModel):
    playerId: int
    team: int
    number: int
    letter: int
    slots: list[str]


class FrontOffice(BaseModel):
    picks: list[Pick] = []
    block: list[BlockItem] = []
    lines: list[LineRow] = []


PICK_FIELDS = {"year": ("qFnd", 0), "round": ("KWpX", 0), "original": ("GFcg", -1), "owner": ("Uwdb", -1), "overall": ("oCey", 0)}
LINES = {
    "XvAa": "l1lw", "PKtc": "l1c", "vifp": "l1rw", "ZhGP": "l2lw", "EfuP": "l2c", "xsdA": "l2rw",
    "YTkI": "l3lw", "NELC": "l3c", "wGbT": "l3rw", "VUOp": "l4lw", "CRxl": "l4c", "Bhxm": "l4rw",
    "rNpo": "l1ld", "bASb": "l1rd", "tDvB": "l2ld", "dOQO": "l2rd", "spxS": "l3ld", "ccmJ": "l3rd",
    "fGPW": "g1", "yzmI": "g2",
    "tefb": "pp_1lw", "OIYo": "pp_1c", "RTAo": "pp_1rw", "VcSp": "pp_1ld", "pRpa": "pp_1rd",
    "rQdG": "pp_2lw", "dpTD": "pp_2c", "PdGJ": "pp_2rw", "TSQI": "pp_2ld", "nfvH": "pp_2rd",
    "bkMF": "pp4_1lw", "WkPp": "pp4_1c", "zWBX": "pp4_1ld", "XLGE": "pp4_1rd",
    "dauA": "pp4_2lw", "BNoy": "pp4_2c", "BIja": "pp4_2ld", "ZVcB": "pp4_2rd",
    "KVWB": "pk4_1lw", "NgRa": "pk4_1c", "injb": "pk4_1ld", "iaAA": "pk4_1rd",
    "MLME": "pk4_2lw", "mxmt": "pk4_2c", "kZZW": "pk4_2ld", "kkGF": "pk4_2rd",
    "Nxuj": "pk4_3lw", "vmXE": "pk4_3c", "lLjh": "pk4_3ld", "lyYi": "pk4_3rd",
    "EDNb": "pk3_1c", "MTrr": "pk3_1ld", "wGQk": "pk3_1rd", "PKOo": "pk3_2c", "KFtG": "pk3_2ld", "uQSV": "pk3_2rd",
    "GlfB": "pk3_3c", "Lrrx": "pk3_3ld", "vesS": "pk3_3rd",
    "wXQZ": "ev4_1lw", "CDhV": "ev4_1c", "Qldr": "ev4_1ld", "UYCY": "ev4_1rd",
    "uJSM": "ev4_2lw", "Ruai": "ev4_2c", "ObfC": "ev4_2ld", "SmEN": "ev4_2rd",
    "vvsL": "ev4_3lw", "oZLv": "ev4_3c", "PNhR": "ev4_3ld", "TAeK": "ev4_3rd",
    "jEdk": "ev3_1c", "uFpH": "ev3_1ld", "asWI": "ev3_1rd", "MpCv": "ev3_2c", "wvvm": "ev3_2ld", "cGMd": "ev3_2rd",
    "puTG": "ev3_3c", "xhlh": "ev3_3ld", "dUuu": "ev3_3rd",
    "RMUX": "s1", "UVxp": "s2", "vOBv": "s3", "JykA": "s4", "SxAu": "s5", "ycNs": "x1", "zlku": "x2",
    "wVhZ": "three_c", "WLFw": "three_w", "qxQe": "three_d", "bxyH": "three_g1", "GobF": "three_g2",
    "tbJa": "three_s1", "oigE": "three_s2"}
SLOT_FIELD = {name: field for field, name in LINES.items()}
DRESSED, CAPTAIN, NUMBER, TEAM, PLAYER, ORDER = "hSZj", "mCcl", "sVRt", "dXSB", "XSWT", "toWX"


def _table(doc, name):
    found = [t for f in doc.inner if f.decoded.startswith(b"DB\0\x08")
             for t in [tables(f.decoded, {name}).get(name)] if t]
    return found[0] if len(found) == 1 else None


def read_picks(doc):
    table = _table(doc, "JbDs")
    if table is None or any(f not in table.fields or table.fields[f].kind != 3 for f, _ in PICK_FIELDS.values()):
        return []
    result = []
    for index in table.active_indices():
        row = table.row(index)
        v = {k: table.fields[f].read_int(row)+low for k, (f, low) in PICK_FIELDS.items()}
        result.append(Pick(row=index, **{**v, "year": v["year"]+1900}))
    return result


def read_block(doc):
    table = _table(doc, "hxCI")
    names = ("mCXg", "BrLe", "WJYw", "SbfX")
    if table is None or any(n not in table.fields for n in names):
        return []
    items = defaultdict(dict)
    for index in table.active_indices():
        row = table.row(index)
        team, item, kind, value = (table.fields[n].read_int(row) for n in names)
        items[team, item][kind] = value-32768
    result = []
    for (team, _), v in sorted(items.items()):
        if v.get(0) not in (0, 1, 2) or 2 not in v:
            continue
        role = v.get(4)
        future = {25: 1, 26: 2}.get(role)
        item = BlockItem(team=team, kind=("wants", "shopping", "offers")[v[0]], value=v[2], role=None if future else role,
                         position={0: "F", 1: "D", 2: "G"}.get(v.get(5)), draft=future)
        if v[0] == 2:
            asset = v.get(1)
            if asset is None:
                continue
            if future:
                code = -asset
                item.pick = (code//1000, code//100 % 10, code % 100)
            else:
                item.playerId = asset
        elif 6 in v and 7 in v:
            setattr(item, "rounds" if future else "ages", (v[6], v[7]))
        result.append(item)
    return result


def read_lines(doc, clubs):
    if doc.team_frame is None or not (set(LINES) | {DRESSED, CAPTAIN}) <= doc.roster_table().fields.keys():
        return []
    t = doc.roster_table()
    result = []
    for pid, (_, row) in live_rows(doc, strict=False).items():
        team = t.fields[TEAM].read_int(row)
        if team in clubs:
            result.append(LineRow(playerId=pid, team=team, number=t.fields[NUMBER].read_int(row),
                                  letter=t.fields[CAPTAIN].read_int(row),
                                  slots=[n for f, n in LINES.items() if t.fields[f].read_int(row)]))
    return result


def read_league(doc, clubs):
    return FrontOffice(picks=read_picks(doc), block=read_block(doc), lines=read_lines(doc, clubs))


# --- Staging -----------------------------------------------------------------
def _pid(doc, offset):
    return struct.unpack_from("<H", doc.stream, offset+0x8C)[0]


def _set(row, table, field, value):
    f = table.fields[field]
    return bytearray(set_bits(bytes(row), f.bit, f.width, value))


def check_abilities(doc, offset, values):
    get = lambda key: values.get(key, doc.original(offset, key))
    ids, tiers = [get(k) for k in XF_KEYS[:3]], [get(k) for k in XF_KEYS[3:]]
    chosen = [a for a in ids if a != NONE]
    if len(chosen) != len(set(chosen)):
        raise ValueError("Each X-Factor can be used once.")
    for a, t in zip(ids, tiers):
        if (a == NONE) != (t == 0):
            raise ValueError("Every X-Factor needs a tier, and an empty slot has none.")


def clause_values(doc, offset, codes, start, sizes=None):
    """Clause bytes for consecutive years. A modified clause always stores a list size, as in every native record."""
    if start+len(codes) > YEARS or any(type(c) is not int or c not in CLAUSES for c in codes):
        raise ValueError("Choose a valid clause for each contract year.")
    result = {}
    for i, code in enumerate(codes):
        old = doc.original(offset, f"clause_teams_{start+i}")
        size = (sizes[i] if sizes else 0) or old or DEFAULT_LIST
        result[f"clause_{start+i}"] = code
        result[f"clause_teams_{start+i}"] = size if code in MODIFIED else 0
    return result


class ExtensionOffer(BaseModel):
    model_config = ConfigDict(extra="forbid")
    salary: StrictInt
    term: StrictInt
    clauses: list[StrictInt] = []


def extension_values(doc, offset, offer, day, rules):
    if doc.contract_status(offset) != 0 or doc.original(offset, "term") != 1:
        raise ValueError("Extensions are available in the final year of a signed contract.")
    if doc.original(offset, "extension_salary"):
        raise ValueError("This player has already signed an extension.")
    if not day:
        raise ValueError("The franchise date is unavailable.")
    if not 1 <= offer.term <= 8:
        raise ValueError("Use one to eight extension years.")
    if offer.salary % 5000 or not max(5000, rules.minimum or 0) <= offer.salary <= (rules.cap or 327675000):
        raise ValueError("Use a salary in $5,000 steps within league limits.")
    codes = offer.clauses or [0]*offer.term
    if len(codes) != offer.term:
        raise ValueError("Set one clause per extension year.")
    # Same bytes the game changed when players signed between two native saves.
    return {"extension_salary": offer.salary, "extension_term": offer.term, "extension_day": day, "talks_left": 0,
            **clause_values(doc, offset, codes, 1)}


class Trade(BaseModel):
    model_config = ConfigDict(extra="forbid")
    clubs: tuple[StrictInt, StrictInt]
    players: tuple[list[StrictInt], list[StrictInt]]     # record offsets each club sends
    picks: tuple[list[StrictInt], list[StrictInt]] = ([], [])   # pick rows each club sends


class LinePlan(BaseModel):
    model_config = ConfigDict(extra="forbid")
    team: StrictInt
    slots: dict[str, StrictInt]     # slot name -> player id


def _group(doc, offset):
    group = doc.position(offset)
    return "G" if group == 4 else "D" if group == 3 else "F"


def _flags(row, table):
    return [f for f in (*LINES, DRESSED) if table.fields[f].read_int(bytes(row))]


def _renumber(table, working, native, arrivals):
    """Give arrivals the places departures left, touching as few rows as possible."""
    order = lambda row: table.fields[ORDER].read_int(bytes(row))
    clubs = {table.fields[TEAM].read_int(bytes(working[pid][1])) for pid in arrivals}
    clubs |= {table.fields[TEAM].read_int(native[pid][1]) for pid in arrivals}
    for team in clubs:
        members = [pid for pid, r in working.items() if table.fields[TEAM].read_int(bytes(r[1])) == team]
        if len(members) > 40:
            raise ValueError("A club would exceed the 40 stored roster places.")
        settled = {order(working[pid][1]): pid for pid in members if pid not in arrivals}
        waiting = [pid for pid in members if pid in arrivals]
        wanted = range(team*40, team*40+len(members))
        # Keep the list gap free, as in native saves: fill holes with arrivals, then with the last rows.
        spare = waiting+[pid for key, pid in sorted(settled.items(), reverse=True) if key not in wanted]
        for key in (k for k in wanted if k not in settled):
            pid = spare.pop(0)
            working[pid][1] = _set(working[pid][1], table, ORDER, key)


def _changed_rows(native, working):
    return {pid: (index, bytes(row)) for pid, (index, row) in working.items() if bytes(row) != bytes(native[pid][1])}


def plan_trade(doc, trade, day):
    """Player fields, roster rows and pick owners for one trade."""
    home, away = trade.clubs
    if home == away or any(doc.team_league(t) != 0 for t in trade.clubs):
        raise ValueError("Choose two different NHL clubs.")
    if not any(trade.players):
        raise ValueError("Include at least one player. Pick-only trades cannot be written yet.")
    if not day:
        raise ValueError("The franchise date is unavailable.")
    sent = [*trade.players[0], *trade.players[1]]
    if len(sent) != len(set(sent)) or len(sent) > 10:
        raise ValueError("Use up to ten different players.")
    table = roster_tables(doc)["YQgr"]
    native = live_rows(doc)
    working = {pid: [i, bytearray(row)] for pid, (i, row) in native.items()}
    systems = {t: system(doc, t) for t in trade.clubs}
    fields, moves = {}, []
    for side, offsets in enumerate(trade.players):
        source, target = trade.clubs[side], trade.clubs[1-side]
        for offset in offsets:
            if offset not in doc.players:
                raise ValueError("Player no longer matches this snapshot.")
            name = doc.players[offset].full_name
            team, pid = raw_team(doc, offset), _pid(doc, offset)
            if raw_owner(doc, offset) != source or team not in systems[source] or doc.contract_status(offset) != 0:
                raise ValueError(f"{name} is not signed by {doc.team_name(source)}.")
            if pid not in native or table.fields[TEAM].read_int(native[pid][1]) != team:
                raise ValueError(f"{name} has no matching roster registration.")
            level = systems[source].index(team)
            moves.append((offset, pid, team, systems[target][level], target))
    moving = {pid for _, pid, *_ in moves}
    used = defaultdict(set)
    for pid, (_, row) in native.items():
        if pid not in moving:
            used[table.fields[TEAM].read_int(row)].add(table.fields[NUMBER].read_int(row))
    vacated = defaultdict(list)
    for offset, pid, team, destination, owner in moves:
        row = bytearray(native[pid][1])
        flags = _flags(row, table)
        if flags:
            vacated[team].append((offset, flags))
        for field in (*flags, CAPTAIN):
            row = _set(row, table, field, 0)
        current = table.fields[NUMBER].read_int(bytes(row))
        number = next((n for n in (current, doc.original(offset, "jersey"), *range(1, 99))
                       if 1 <= n <= 98 and n not in used[destination]), None)
        if number is None:
            raise ValueError("No free jersey number at the new club.")
        used[destination].add(number)
        # A large order value keeps arrivals behind the existing roster until rows are renumbered.
        for field, value in ((TEAM, destination), (NUMBER, number), (ORDER, 65535)):
            row = _set(row, table, field, value)
        working[pid][1] = row
        fields[offset] = {"trade_team": destination, "trade_owner": owner, "trade_day": day, "trade_how": 1,
                          "trade_number": number, "trade_from": raw_owner(doc, offset)}
    at = {_pid(doc, o): o for o in doc.players}
    promoted = []
    for team, holes in vacated.items():
        bench = [at[pid] for pid, (_, row) in working.items() if pid in at
                 and table.fields[TEAM].read_int(bytes(row)) == team and not _flags(row, table)
                 and doc.contract_status(at[pid]) == 0
                 and not (doc.original(at[pid], "injury_type") or doc.original(at[pid], "injury_date"))]
        for offset, flags in sorted(holes, key=lambda h: -doc.original(h[0], "active_overall")):
            options = [o for o in bench if _group(doc, o) == _group(doc, offset)]
            if not options:
                raise ValueError(f"{doc.team_name(team)} would have nobody to replace {doc.players[offset].full_name} "
                                 "in the lineup. Add a player at that position or call one up first.")
            fit = max(options, key=lambda o: (doc.original(o, "position") == doc.original(offset, "position"),
                                              doc.original(o, "active_overall")))
            bench.remove(fit)
            row = working[_pid(doc, fit)][1]
            for field in flags:
                row = _set(row, table, field, 1)
            working[_pid(doc, fit)][1] = row
            promoted.append((doc.players[fit].full_name, doc.players[offset].full_name, doc.team_name(team)))
    _renumber(table, working, native, moving)
    owners, picks = {}, {p.row: p for p in read_picks(doc)}
    for side, rows in enumerate(trade.picks):
        for row in rows:
            if row not in picks or row in owners or picks[row].owner != trade.clubs[side]:
                raise ValueError("A draft pick no longer belongs to that club.")
            owners[row] = trade.clubs[1-side]
    return fields, _changed_rows(native, working), owners, promoted


def plan_lines(doc, plan):
    table = roster_tables(doc)["YQgr"]
    native = live_rows(doc)
    members = {pid for pid, (_, row) in native.items() if table.fields[TEAM].read_int(row) == plan.team}
    at = {_pid(doc, o): o for o in doc.players}
    working = {pid: [i, bytearray(row)] for pid, (i, row) in native.items()}
    before = {n: pid for pid in members for f, n in LINES.items() if table.fields[f].read_int(native[pid][1])}
    if not plan.slots or not set(plan.slots) <= before.keys():
        raise ValueError("Only filled lineup places can be changed.")
    after = {**before, **plan.slots}
    for slot, pid in plan.slots.items():
        if pid not in members or pid not in at:
            raise ValueError("A selected player is not on this roster.")
        if (_group(doc, at[pid]) == "G") != (slot in ("g1", "g2", "three_g1", "three_g2")):
            raise ValueError(f"{doc.players[at[pid]].full_name} cannot play that place.")
        if doc.original(at[pid], "injury_type") or doc.original(at[pid], "injury_date"):
            raise ValueError(f"{doc.players[at[pid]].full_name} is injured.")
    even = [s for s in after if s[0] == "l" or s in ("g1", "g2")]
    if len({after[s] for s in even}) != len(even):
        raise ValueError("A player appears twice in the even-strength lineup.")
    # A player leaving the dressed roster hands special-teams places to whoever replaces them.
    dressed = {after[s] for s in even}
    swap = {before[s]: after[s] for s in even if before[s] != after[s] and before[s] not in dressed}
    for slot, pid in list(after.items()):
        if slot not in even and slot not in plan.slots and pid in swap:
            after[slot] = swap[pid]
    for slot, pid in after.items():
        if pid not in dressed:
            raise ValueError("Special teams can only use dressed players.")
    groups = defaultdict(list)
    for slot, pid in after.items():
        if "_" in slot:
            head, tail = slot.rsplit("_", 1)
            groups[head, tail[0] if head != "three" else tail[0] == "s"].append(pid)
    if any(len(v) != len(set(v)) for v in groups.values()):
        raise ValueError("A player appears twice on the same special-teams unit.")
    for pid in members:
        row = working[pid][1]
        mine = {s for s, p in after.items() if p == pid}
        for field, slot in LINES.items():
            row = _set(row, table, field, int(slot in mine))
        if table.fields[DRESSED].read_int(bytes(row)) or pid in dressed:
            row = _set(row, table, DRESSED, int(pid in dressed))
        working[pid][1] = row
    changes = [(s, doc.players[at[before[s]]].full_name, doc.players[at[after[s]]].full_name)
               for s in after if after[s] != before[s]]
    if not changes:
        raise ValueError("Change at least one lineup place.")
    return _changed_rows(native, working), changes


def apply_rows(doc, streams):
    """Write staged roster rows and pick owners. Table CRCs are refreshed by the exporter."""
    rows, owners = getattr(doc, "roster_rows", None), getattr(doc, "pick_owners", None)
    for name, changes in (("YQgr", rows), ("JbDs", owners)):
        if not changes:
            continue
        frame = next(i for i, f in enumerate(doc.inner) if f.decoded.startswith(b"DB\0\x08") and name in tables(f.decoded, {name}))
        table = tables(doc.inner[frame].decoded, {name})[name]
        data = streams.setdefault(frame, bytearray(doc.inner[frame].decoded))
        for key, value in changes.items():
            index, row = value if name == "YQgr" else (key, None)
            start = table.offset+table.row_start+index*table.row_size
            if row is None:
                field, low = PICK_FIELDS["owner"]
                row = _set(table.row(index), table, field, value-low)
            data[start:start+table.row_size] = row


def verify_rows(doc, decoded):
    rows, owners = getattr(doc, "roster_rows", None) or {}, getattr(doc, "pick_owners", None) or {}
    if rows:
        table = roster_tables(decoded)["YQgr"]
        if any(bytes(table.row(index)) != row for index, row in rows.values()):
            raise ValueError("Reopened roster rows differ from the plan.")
        orders = [table.fields[ORDER].read_int(table.row(i)) for i in table.active_indices()]
        if len(orders) != len(set(orders)):
            raise ValueError("Roster order values are no longer unique.")
    if owners:
        saved = {p.row: p.owner for p in read_picks(decoded)}
        if any(saved.get(row) != owner for row, owner in owners.items()):
            raise ValueError("Reopened draft pick owners differ from the plan.")
