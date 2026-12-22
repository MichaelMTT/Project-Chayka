"""BlueLine SimLab. Local evidence only. No writes to supplied slots."""
import hashlib, json, shutil, statistics, sys, time, csv, tempfile, traceback
from pathlib import Path
from itertools import zip_longest

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT))
import adapter, editor
from nhl_db_schema import tables

def digest(data):
    return hashlib.sha256(data).hexdigest()

def tree(path):
    if path.is_symlink() or path.is_junction():
        raise ValueError("Linked slot")
    files = {}
    for p in path.rglob("*"):
        if p.is_symlink() or p.is_junction():
            raise ValueError("Linked member")
        if p.is_file():
            files[p.relative_to(path).as_posix()] = digest(p.read_bytes())
    if not {"DATA","INDEX","NAME","sce_sys/param.bin"} <= files.keys():
        raise ValueError("Incomplete slot")
    return files

def clone(source, dest):
    manifest = tree(source)
    if dest.resolve().is_relative_to(source.resolve()):
        raise ValueError("Nested copy")
    shutil.copytree(source, dest)
    if tree(dest) != manifest or tree(source) != manifest:
        raise ValueError("Unstable snapshot")
    return dest

def save(path, data):
    path.write_text(json.dumps(data, indent=2), encoding="utf8")

def variant(source, job, spec):
    backup = clone(source, job/"backup"/source.name)
    save(job/"backup.json",tree(backup))
    working = clone(backup, job/"control"/source.name)
    docs = []
    league = adapter.read(working, capture=docs.append)
    candidates = [p for p in league.players if p.team == league.controlledTeam
                  and p.position != "G" and p.playerId in spec.get("players",[p.playerId])]
    if not candidates:
        raise ValueError("No eligible player")
    selected = sorted(candidates, key=lambda p:p.playerId)[:spec.get("count",1)]
    if not 1 <= len(selected) <= 50 or len(selected) != spec.get("count",1):
        raise ValueError("Invalid group size")
    rows = [editor.Target(offset=p.offset, playerId=p.playerId,
                          values={spec["attribute"]:spec["value"]}) for p in selected]
    session = editor.Editor()
    session.bind(docs[0], league.version)
    req = editor.Edit(offset=rows[0].offset, playerId=rows[0].playerId,
                      version=league.version,batch=rows)
    review = session.handle("preview",req,job)
    save(job/"review.json",review)
    if len(review["changes"]) != len(rows):
        raise ValueError("Unexpected edit count")
    ticket = req.model_copy(update={"ticket":review["ticket"]})
    folder = Path(session.handle("export",ticket,job/"exports")["folder"])
    target = clone(backup,job/"treatment"/source.name)
    for key in ("DATA","INDEX"):
        shutil.copyfile(folder/key,target/key)
    adapter.read(target)
    if tree(backup) != tree(working):
        raise ValueError("Control drift")
    return working,target

def restore(job):
    backup, = (job/"backup").glob("BeAGM*")
    if tree(backup) != json.loads((job/"backup.json").read_text()):
        raise ValueError("Backup drift")
    dest=Path(tempfile.mkdtemp(dir=job,prefix="restored-"))/backup.name
    return clone(backup,dest)

if __name__ == "__main__" and sys.argv[1] == "restore":
    print(restore(Path(sys.argv[2])))

if __name__ == "__main__" and sys.argv[1] == "variant":
    (ROOT/"trials").mkdir(exist_ok=True)
    job = Path(tempfile.mkdtemp(dir=ROOT/"trials",prefix="simlab-"))
    print(job,flush=True)
    spec = json.loads(sys.argv[3]) if len(sys.argv)>3 else dict(attribute="active_offensive_awareness",value=99)
    save(job/"spec.json",spec)
    variant(Path(sys.argv[2]).resolve(),job,spec)
