from types import SimpleNamespace
import pytest

import editor
from save_diagnostics import frame_size
from compare_players import compare, inventory


def test_refusal_reports_outer_bytes():
    doc = SimpleNamespace(outer=SimpleNamespace(offset=17, end=117))
    assert frame_size(doc, 5, "blocked") == dict(frameOffset=17, originalBytes=100,
        proposedBytes=105, delta=5, refusal="blocked")
    assert frame_size(doc, None)["proposedBytes"] is None


def test_identity_and_unchanged_control():
    a = dict(identity=("Name", "2000-01-01"), offset=5, overall=82)
    assert compare([a], [a])["changes"] == {}
    assert compare([a], [{**a, "offset": 7}])["moved"]
    assert compare([a], [])["status"] == "missing"
    for records in [[a,a], [{**a, "identity": ("Other", "2000-01-01")}]]:
        assert compare([a], records)["status"] == "ambiguous"


@pytest.mark.parametrize("goalie,length,players,frames,eligible", [
    (False, 2892, [0,964,1928], 11, True),
    (True, 2892, [0,964,1928], 11, False),
    (False, 1927, [0,964,1928], 11, False),
    (False, 2892, [0,964], 11, False),
    (False, 2892, [0,964,1928], 10, False)])
def test_equipment_eligibility(goalie, length, players, frames, eligible):
    doc = SimpleNamespace(position=lambda _: 4 if goalie else 1, players=players,
          stream=bytes(length), inner=range(frames), original=lambda *_: 987)
    assert editor.equipment_layout(doc, 964) == eligible
    assert inventory(doc)["helmet"]["unknown 987"] == int(eligible)
