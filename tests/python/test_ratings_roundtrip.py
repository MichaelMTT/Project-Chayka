"""Opt-in Windows test. Only writes to a fresh pytest temporary directory."""
import os
from pathlib import Path
import shutil

import pytest
import editor
import slot_write as slots
from adapter import read


@pytest.mark.skipif(not os.getenv("BLUE_TEST_SLOT"), reason="requires disposable manual slot")
def test_two_skater_roundtrip(tmp_path, monkeypatch):
    source = Path(os.environ["BLUE_TEST_SLOT"]).resolve(strict=True)
    slots.safe_tree(source)
    baseline = slots.digest(source)
    slot = shutil.copytree(source, tmp_path / "container" / source.name)
    docs = []
    league = read(slot, capture=docs.append)
    session = editor.Editor()
    session.bind(docs[0], league.version)
    players = [p for p in league.players if p.team == league.controlledTeam
               and p.position != "G" and 50 < p.bio.attributes.get("Speed", 0) < 99][:2]
    assert len(players) == 2
    rows = [editor.Target(offset=p.offset, playerId=p.playerId,
                          values={"active_speed": p.bio.attributes["Speed"] + 1})
            for p in players]
    req = editor.Edit(offset=rows[0].offset, playerId=rows[0].playerId,
                      version=league.version, batch=rows)
    review = session.handle("preview", req, tmp_path)
    assert len(review["changes"]) == 2
    request = req.model_copy(update={"ticket": review["ticket"]})
    if os.getenv("BLUE_EXPECT_SIZE_REFUSAL") == "1":
        with pytest.raises(ValueError, match="increase the save size"):
            session.handle("export", request, tmp_path / "exports")
        assert slots.digest(slot) == slots.digest(source) == baseline
        assert not list((tmp_path / "exports").rglob("audit.json"))
        return
    exported = Path(session.handle("export", request, tmp_path / "exports")["folder"])
    assert slots.digest(slot) == baseline
    updated = read(exported)
    root = tmp_path / "backups"
    if os.getenv("BLUE_MOCK_IDLE") == "1":
        # Fixture only. Keep real file locks, metadata and revision checks.
        assert slot.resolve().is_relative_to(tmp_path.resolve())
        assert exported.resolve().is_relative_to(tmp_path.resolve())
        monkeypatch.setattr(slots, "idle", lambda: None)
    result = slots.replace(slot, exported, league.version, updated.version, root)
    actual = {p.offset: p for p in read(slot).players}
    for row in rows:
        assert actual[row.offset].playerId == row.playerId
        assert actual[row.offset].bio.attributes["Speed"] == row.values["active_speed"]
    backup = root / result["backup"] / slot.name
    assert slots.digest(backup) == baseline
    slots.replace(slot, backup, updated.version, league.version, root)
    assert slots.digest(slot) == slots.digest(source) == baseline
