import logging, os, secrets, socket, sqlite3, sys, zlib
from pathlib import Path
from fastapi import FastAPI, Header, HTTPException
from pydantic import BaseModel
import uvicorn
from adapter import League, read

app = FastAPI(openapi_url=None)
token = os.environ.get("ICE_TOKEN")

class Request(BaseModel):
    folder: Path

@app.post("/import")
def load(request: Request, authorization: str = Header("")) -> League:
    if not token or not secrets.compare_digest(authorization,"Bearer "+token):
        raise HTTPException(401)
    try:
        league = read(request.folder)
    except Exception as exc:
        logging.exception("Import rejected")
        raise HTTPException(422, "Cannot verify this slot. "+str(exc)) from exc
    with sqlite3.connect(os.environ["ICE_DB"]) as db:
        db.execute("CREATE TABLE IF NOT EXISTS snapshots(folder TEXT, version TEXT, created TEXT DEFAULT CURRENT_TIMESTAMP, payload BLOB, PRIMARY KEY(folder,version))")
        db.execute("INSERT INTO snapshots(folder,version,payload) VALUES(?,?,?) ON CONFLICT(folder,version) DO UPDATE SET payload=excluded.payload",
            (str(request.folder.resolve()),league.version,zlib.compress(league.model_dump_json().encode())))
    return league

if __name__ == "__main__":
    if not token:
        sys.exit("Launch through Electron")
    import threading
    def watch_parent():
        sys.stdin.buffer.read()
        os._exit(0)
    threading.Thread(target=watch_parent, daemon=True).start()
    sock = socket.socket()
    sock.bind(("127.0.0.1",0))
    sock.listen()
    print(sock.getsockname()[1],flush=True)
    uvicorn.Server(uvicorn.Config(app,log_level="warning")).run(sockets=[sock])



