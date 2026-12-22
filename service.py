import logging, os, secrets, socket, sqlite3, sys, zlib
from pathlib import Path
from fastapi import FastAPI, Header, HTTPException
from pydantic import BaseModel
import uvicorn
from adapter import League, read
from editor import editor, Edit
from lineup_validation import parse_draft, validate as validate_lines
from season import changes
from progression import compare_ratings
from observed_changes import compare_changes
from pydantic import ValidationError

def compare_snapshot(db,folder,league):
    row=db.execute("SELECT version,payload FROM snapshots JOIN latest USING(folder,version) WHERE folder=?",(folder,)).fetchone()
    if not row:
        return
    try:
        previous=League.model_validate_json(zlib.decompress(row[1]))
    except (ValidationError,zlib.error):
        return
    if row[0]==league.version:
        league.baseline,league.moves=previous.baseline,previous.moves
        league.progression=previous.progression
        league.observedChanges=previous.observedChanges
        return
    old,new=previous.overview.simulationDate,league.overview.simulationDate
    if old and new and old<=new and previous.slot==league.slot and previous.controlledTeam==league.controlledTeam:
        league.baseline=old
        league.moves=changes(previous,league)
        if league.controlledTeam is not None:
            league.progression=compare_ratings(previous,league)
            league.observedChanges=compare_changes(previous,league)


app = FastAPI(openapi_url=None)
token = os.environ.get("ICE_TOKEN")

class Request(BaseModel):
    folder: Path

@app.post("/import")
def load(request: Request, authorization: str = Header("")) -> League:
    if not token or not secrets.compare_digest(authorization,"Bearer "+token):
        raise HTTPException(401)
    try:
        captured=[]
        league = read(request.folder,captured.append)
    except Exception as exc:
        logging.exception("Import rejected")
        raise HTTPException(422, "Cannot verify this slot. "+str(exc)) from exc
    with sqlite3.connect(os.environ["ICE_DB"]) as db:
        db.execute("CREATE TABLE IF NOT EXISTS snapshots(folder TEXT, version TEXT, created TEXT DEFAULT CURRENT_TIMESTAMP, payload BLOB, PRIMARY KEY(folder,version))")
        db.execute("CREATE TABLE IF NOT EXISTS latest(folder TEXT PRIMARY KEY,version TEXT)")
        db.execute("BEGIN IMMEDIATE")
        import catalog
        catalog.remember(db,league)
        compare_snapshot(db,str(request.folder.resolve()),league)
        db.execute("INSERT OR REPLACE INTO latest VALUES(?,?)",(str(request.folder.resolve()),league.version))
        db.execute("INSERT INTO snapshots(folder,version,payload) VALUES(?,?,?) ON CONFLICT(folder,version) DO UPDATE SET payload=excluded.payload",
            (str(request.folder.resolve()),league.version,zlib.compress(league.model_dump_json().encode())))
    editor.bind(captured[0],league.version,league)
    return league

class LineDraft(BaseModel):
    version: str
    raw: str


@app.post("/lineup/review")
def lineup_review(req: LineDraft, authorization: str = Header("")):
    if not token or not secrets.compare_digest(authorization, "Bearer "+token):
        raise HTTPException(401)
    with editor.lock:
        if not editor.source or editor.version != req.version or editor.league is None:
            raise HTTPException(409, "Reload the current franchise.")
        try:
            editor.source.check_source()
        except (ValueError, OSError, RuntimeError):
            raise HTTPException(409, "Save changed or unavailable. Reload results.")
        try:
            draft = parse_draft(req.raw)
            issues = validate_lines(editor.league, draft)
        except ValueError as exc:
            raise HTTPException(422, str(exc)) from exc
        return dict(name=draft["name"], career=draft["career"], issues=issues)


@app.post("/edit/{action}")
def edit(action:str,req:Edit,authorization:str=Header("")):
    if not token or not secrets.compare_digest(authorization,"Bearer "+token):
        raise HTTPException(401)
    try:
        return editor.handle(action,req,Path(os.environ["ICE_DB"]).parent/"exports")
    except Exception as exc:
        logging.exception("Edit rejected")
        raise HTTPException(422,"Edit rejected. "+str(exc)) from exc

class TrialCheck(BaseModel):
    sameDay:bool=False
    folder:Path
    before:str
    team:int
    version:str

@app.post("/trial")
def trial(req:TrialCheck,authorization:str=Header("")):
    from datetime import date,timedelta
    if not token or not secrets.compare_digest(authorization,"Bearer "+token):
        raise HTTPException(401)
    try:
        if not editor.source or editor.version!=req.version:
            raise ValueError("Source snapshot changed.")
        league=read(req.folder)
        if league.slot!=req.folder.name or league.controlledTeam!=req.team or league.overview.simulationDate!=date.fromisoformat(req.before)+timedelta(days=0 if req.sameDay else 1):
            raise ValueError("The test result does not match the requested team, slot and date.")
        return league
    except Exception as exc:
        raise HTTPException(422,str(exc)) from exc

class Scan(Request):
    inspect:str|None=None

@app.post("/slots")
def slots(req:Scan,authorization:str=Header("")):
    import catalog
    if not token or not secrets.compare_digest(authorization,"Bearer "+token):raise HTTPException(401)
    return list(catalog.scan(req.folder,req.inspect))

@app.post("/recover")
def recover_slots(req:Request,authorization:str=Header("")):
    import slot_write
    if not token or not secrets.compare_digest(authorization,"Bearer "+token):raise HTTPException(401)
    try:
        with editor.lock:
            return slot_write.recover(req.folder,Path(os.environ["ICE_DB"]).parent/"slot-backups")
    except Exception as exc:raise HTTPException(422,"Interrupted write detected. Close Faceoff and restart Blue Line. Keep the backup intact.") from exc

class SlotOperation(BaseModel):
    version:str
    folder:Path
    action:str
    job:str=""

@app.post("/slot")
def slot_operation(req:SlotOperation,authorization:str=Header("")):
    import slot_write,json
    if not token or not secrets.compare_digest(authorization,"Bearer "+token):raise HTTPException(401)
    base=Path(os.environ["ICE_DB"]).parent
    backups=base/"slot-backups"
    slot=req.folder
    try:
        with editor.lock:
            if not editor.source or req.version!=editor.version or slot.resolve()!=editor.source.source.parent:
                raise ValueError("Reopen the active save first.")
            if req.action=="list":return [name for name in slot_write.jobs(backups,slot.name) if json.loads((backups/name/"backup.json").read_text(encoding="utf8")).get("path")==str(slot.resolve())]
            editor.source.check_source()
            if req.action=="apply":
                job=base/"exports"/req.job
                if job.parent!=base/"exports" or job.resolve()!=job:raise ValueError("Invalid export.")
                audit=json.loads((job/"audit.json").read_text(encoding="utf8"))
                if audit["source"]!=req.version or audit["slot"]!=slot.name:raise ValueError("Export source changed.")
                target=audit["output"]
            elif req.action=="restore" and req.job in slot_write.jobs(backups,slot.name):
                job=backups/req.job
                audit=json.loads((job/"backup.json").read_text(encoding="utf8"))
                if audit.get("path")!=str(slot.resolve()):raise ValueError("Backup belongs to another installation.")
                if slot_write.digest(job/slot.name)!=audit["manifest"]:raise ValueError("Backup changed.")
                target=audit["original"]
            else:raise ValueError("Unknown backup or action.")
            result=slot_write.replace(slot,job/slot.name,req.version,target,backups)
            editor.source=None
            editor.preview=None
            return result
    except OSError as exc:
        raise HTTPException(422,"Save access failed. Close the game, check permissions and verify the slot before retrying.") from exc
    except Exception as exc:raise HTTPException(422,str(exc)) from exc

if __name__ == "__main__":
    if not token:
        sys.exit("Launch through Electron")
    import threading
    def watch_parent():
        if os.name == "nt":
            # A blocking read can stall Windows workers inheriting stdin.
            import ctypes, msvcrt, time
            handle = ctypes.c_void_p(msvcrt.get_osfhandle(sys.stdin.fileno()))
            while ctypes.windll.kernel32.PeekNamedPipe(handle, None, 0, None, None, None):
                time.sleep(0.5)
        else:
            sys.stdin.buffer.read()
        with editor.lock:os._exit(0)
    threading.Thread(target=watch_parent, daemon=True).start()
    sock = socket.socket()
    sock.bind(("127.0.0.1",0))
    sock.listen()
    print(sock.getsockname()[1],flush=True)
    uvicorn.Server(uvicorn.Config(app,log_level="warning")).run(sockets=[sock])
