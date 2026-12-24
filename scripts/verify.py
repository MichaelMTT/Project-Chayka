"""Explicit read-only integration check. Run with a slot path."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "python"))

import os, sys, tempfile, sqlite3, zlib
from pathlib import Path
from fastapi.testclient import TestClient
import service

def verify(folder):
    with tempfile.TemporaryDirectory() as tmp:
        service.token = "local-test"
        os.environ["ICE_DB"] = str(Path(tmp)/"check.db")
        response = TestClient(service.app).post("/import",json={"folder":str(folder)},
            headers={"Authorization":"Bearer local-test"})
        response.raise_for_status()
        league = service.League.model_validate_json(response.content)
        with sqlite3.connect(os.environ["ICE_DB"]) as db:
            payload = db.execute("SELECT payload FROM snapshots").fetchone()[0]
        db.close()
        assert service.League.model_validate_json(zlib.decompress(payload)) == league
        out = Path("exports")
        out.mkdir(exist_ok=True)
        file = out / (folder.name+"-profiles-"+league.version[:12]+".json")
        if not file.exists():
            with file.open("x", encoding="utf8") as stream:
                stream.write(league.model_dump_json(indent=2))
        assert service.League.model_validate_json(file.read_bytes()) == league
        print(len(league.overview.season.games),league.overview.season.regularStart,file,league.teams.get(league.controlledTeam),len(league.players),league.checksums,flush=True)

if __name__ == "__main__":
    for arg in sys.argv[1:]:
        verify(Path(arg))



