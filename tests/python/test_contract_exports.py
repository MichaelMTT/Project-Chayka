"""Opt-in export and reparse of real manual slots. No game process or replacement."""
from pathlib import Path
import os
import shutil

import pytest

import editor
from adapter import read
from roster_checks import registrations
from slot_write import digest, safe_tree


@pytest.mark.skipif(not os.getenv("BLUE_CONTRACT_SLOT"), reason="needs a disposable signed roster")
def test_contract_exports(tmp_path):
    source = Path(os.environ["BLUE_CONTRACT_SLOT"]).resolve(strict=True)
    safe_tree(source)
    baseline = digest(source)
    slot = shutil.copytree(source, tmp_path / "input" / source.name)
    docs = []
    league = read(slot, docs.append)
    session = editor.Editor()
    session.bind(docs[0], league.version)
    players = [p for p in league.players if p.team == p.owner == league.controlledTeam
               and p.statusCode == 0 and 1 <= p.term < 8 and p.typeCode in (0, 1)]
    first, second = players[:2]
    clubs = (league.controlledTeam, league.overview.affiliate)
    roster = registrations(docs[0], clubs)
    keys = ("salary", "term", "contract_type")
    def values(doc):
        return {off: {key: doc.original(off, key) for key in keys} for off in doc.players}
    trials = {
        "salary": [(first, {"salary": first.salary + 5000})],
        "term": [(first, {"term": first.term + 1})],
        "type": [(first, {"contract_type": 1 - first.typeCode})],
        "combined": [(first, {"salary": first.salary + 5000, "term": first.term + 1}),
                     (second, {"contract_type": 1 - second.typeCode})],
    }
    failures = []
    for label, case in trials.items():
        rows = [editor.Target(offset=p.offset, playerId=p.playerId, values=fields) for p, fields in case]
        req = editor.Edit(offset=first.offset, playerId=first.playerId, version=league.version,
                          batch=rows, mode="contracts")
        root = tmp_path / label
        try:
            review = session.handle("preview", req, root)
            assert review["ticket"], review.get("reviewOnly")
            approved = req.model_copy(update={"ticket": review["ticket"]})
            result = session.handle("export", approved, root)
            reopened = []
            actual = read(Path(result["folder"]), reopened.append)
            assert actual.version != league.version
            expected = values(docs[0])
            for row in rows:
                expected[row.offset].update(row.values)
            assert values(reopened[0]) == expected
            assert registrations(reopened[0], clubs) == roster
            with pytest.raises(ValueError, match="Review"):
                session.handle("export", approved, root)
            print(label, actual.checksums, "checksums verified", flush=True)
        except (ValueError, AssertionError) as exc:
            failures.append((label, str(exc)[:180]))
            print(label, failures[-1][1], flush=True)
        finally:
            assert digest(slot) == digest(source) == baseline
    assert not failures
