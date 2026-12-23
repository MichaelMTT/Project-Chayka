"""Opt-in export check on a disposable manual slot. No game writes."""
import os
from pathlib import Path
import shutil

import pytest

from adapter import read
from editor import Editor, Edit
from slot_write import digest, safe_tree


@pytest.mark.skipif(not os.getenv("BLUE_POTENTIAL_SLOT"), reason="needs a disposable manual slot")
def test_potential_only_export(tmp_path):
    source = Path(os.environ["BLUE_POTENTIAL_SLOT"]).resolve(strict=True)
    safe_tree(source)
    baseline = digest(source)
    slot = shutil.copytree(source, tmp_path / "input" / source.name)
    docs = []
    league = read(slot, capture=docs.append)
    today = league.overview.simulationDate
    player = next(p for p in league.players if p.team == league.controlledTeam
                  and p.bio.birth and 18 <= today.year - p.bio.birth.year < 26
                  and p.bio.potential and p.bio.potential != "Franchise")
    session = Editor()
    session.bind(docs[0], league.version)
    request = Edit(offset=player.offset, playerId=player.playerId, version=league.version,
                   values={"potential": 10})
    preview = session.handle("preview", request, tmp_path)
    approved = request.model_copy(update={"ticket": preview["ticket"]})
    result = session.handle("export", approved, tmp_path)
    reopened = []
    after = read(Path(result["folder"]), capture=reopened.append)
    actual = next(p for p in after.players if p.offset == player.offset)
    assert actual.playerId == player.playerId
    assert actual.bio == player.bio.model_copy(update={"potential": "Franchise"})
    assert reopened[0].original(player.offset, "precision") == docs[0].original(player.offset, "precision")
    assert digest(source) == digest(slot) == baseline
