"""Read-only slot discovery. Metadata is cached by exact DATA and INDEX content."""
from pathlib import Path
import hashlib,json,re,sqlite3,os
from adapter import read

def describe(league):
    team=league.controlledTeam
    overview=league.overview
    record=next((r for r in overview.season.records if r.team==team),None)
    meta=dict(team=league.teams.get(team),art=league.artwork.get(team),date=str(overview.simulationDate or ''),year=overview.year)
    if record:
        meta.update(record=f"{record.wins}-{record.losses}-{record.otl}",points=record.points,games=record.wins+record.losses+record.otl)
    return meta

def remember(db,league):
    db.execute('CREATE TABLE IF NOT EXISTS cards(id TEXT PRIMARY KEY,meta TEXT)')
    db.execute('INSERT OR REPLACE INTO cards VALUES (?,?)',(league.version,json.dumps(describe(league))))

def scan(container,inspect=None):
    with sqlite3.connect(os.environ["ICE_DB"]) as db:
        db.execute('CREATE TABLE IF NOT EXISTS cards(id TEXT PRIMARY KEY,meta TEXT)')
        for slot in container.iterdir():
            if not re.fullmatch(r"BeAGM[0-9]+",slot.name) or not slot.is_dir():continue
            item=dict(slot=slot.name,modified=0,state="Unverified")
            try:
                if slot.is_symlink() or getattr(slot,'is_junction',lambda:False)():raise ValueError()
                files=[slot/k for k in ("DATA","INDEX")]
                item["modified"]=max(f.stat().st_mtime*1000 for f in files)
                if any(f.is_symlink() or not 0<f.stat().st_size<100_000_000 for f in files):raise ValueError()
                version='.'.join(hashlib.sha256(f.read_bytes()).hexdigest() for f in files)
                known=db.execute('SELECT meta FROM cards WHERE id=?',(version,)).fetchone()
                if inspect==slot.name:
                    league=read(slot)
                    if league.slot!=slot.name or league.version!=version:raise ValueError()
                    remember(db,league)
                    item.update(describe(league),state="Verified")
                elif known:item.update(json.loads(known[0]),state="Verified pair")
                if not (slot/'sce_sys/param.bin').is_file() or (slot/'NAME').read_bytes().rstrip(bytes([0]))!=slot.name.encode():item["state"]="Check slot metadata"
            except Exception:item["state"]="Incomplete or unsupported"
            yield item
