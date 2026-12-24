"""One-piece rewrite of DATA and INDEX, on synthetic saves that use the game's split layout."""
import struct

import pytest

import adapter  # noqa: F401  (adds the vendored parser to the path)
from nhl27_layout import is_split, repack
from nhl27_profile import index_records


def record(body):
    return struct.pack("<Q", len(body)) + b"\1" * 8 + body


INFO, VERSION, MAIN = record(b"i" * 20), record(b"v" * 72), record(bytes(range(256)) * 4)
NEXT, PREVIOUS = 0x10B25F65E0, 0x10B1C3CD60


def entry(name, size, spans):
    head = name.encode().ljust(32, b"\0") + struct.pack("<QQ", len(spans), size)
    return head + b"".join(struct.pack("<QQQQ", *span) for span in spans)


def split_save(gap=0, tail=0):
    """INFO, first part of MAIN, optional gap, VERSION, rest of MAIN, optional tail."""
    a = len(INFO)
    b = a + 700
    c = b + gap
    d = c + len(VERSION)
    e = d + len(MAIN) - 700
    data = INFO + MAIN[:700] + b"\xee" * gap + VERSION + MAIN[700:] + b"\xee" * tail
    index = (entry("__SaveLoadFileInfo", a, [(0, a, 0, 0)]) + entry("__SaveloadVer", len(VERSION), [(c, d, 0, 0)])
             + entry("BeAGM3", len(MAIN), [(a, b, NEXT, 0), (d, e, 0, PREVIOUS)]))
    return data, index


def logical(data, index):
    return [(r["name"], r["data"]) for r in index_records(data, index)]


@pytest.mark.parametrize("gap,tail", [(0, 0), (1, 842)])
def test_split_record_becomes_one_piece(gap, tail):
    data, index = split_save(gap, tail)
    assert is_split(index)
    new_data, new_index = repack(data, index)
    assert logical(new_data, new_index) == logical(data, index)
    assert not is_split(new_index)
    assert len(new_index) == len(index) - 32
    # No unused bytes, one span each, and the 16 extra bytes are zero.
    assert len(new_data) == len(INFO) + len(VERSION) + len(MAIN)
    pos = 0
    while pos < len(new_index):
        assert struct.unpack_from("<Q", new_index, pos + 32)[0] == 1
        assert new_index[pos + 64:pos + 80] == bytes(16)
        pos += 80
    # Physical order is kept.
    assert new_data == INFO + MAIN + VERSION


def test_replacement_may_change_size():
    data, index = split_save()
    bigger = record(b"n" * 5000)
    new_data, new_index = repack(data, index, {"BeAGM3": bigger})
    assert dict(logical(new_data, new_index)) == {"__SaveLoadFileInfo": INFO, "__SaveloadVer": VERSION, "BeAGM3": bigger}


def test_repacking_twice_changes_nothing():
    once = repack(*split_save(3, 9))
    assert repack(*once) == once


def test_refusals():
    data, index = split_save()
    with pytest.raises(ValueError):
        repack(data, index, {"BeAGM4": MAIN})
    with pytest.raises(ValueError):
        repack(data, index, {"BeAGM3": MAIN[:-1]})
    with pytest.raises(ValueError):
        repack(data, index + index[-112:])
    with pytest.raises(ValueError):
        repack(data[:-1], index)


# --- The full export path, on a synthetic split save ----------------------------
def synthetic_document(one_piece):
    """A small document whose only edit cannot fit the space its split record has."""
    import random
    from nhl27_profile import NHL27Document
    from nhl_lz4 import decode_frame, encode_frame, find_frames, xxh32

    noise = random.Random(7)
    text = b"".join(b"player %05d of the franchise;" % (n % 9) for n in range(200))
    # The inner stream is stored, so it takes any edit. The outer one then packs worse and grows.
    inner = (encode_frame(b"")[:7] + struct.pack("<I", len(text) | 0x80000000) + text
             + bytes(4) + struct.pack("<I", xxh32(text)))
    payload = noise.randbytes(400) + inner + noise.randbytes(200)
    outer = encode_frame(payload)
    main = b"\1" * 8 + b"\1" + outer + struct.pack("<I", len(payload))
    main = struct.pack("<Q", len(main) - 8) + main
    cut, info = len(main) - 40, len(INFO)
    data = INFO + main[:cut] + VERSION + main[cut:]
    index = (entry("__SaveLoadFileInfo", info, [(0, info, 0, 0)])
             + entry("__SaveloadVer", len(VERSION), [(info + cut, info + cut + len(VERSION), 0, 0)])
             + entry("BeAGM3", len(main), [(info, info + cut, NEXT, 0), (info + cut + len(VERSION), len(data), 0, PREVIOUS)]))

    class Synthetic(NHL27Document):
        one_piece_writes = one_piece

        def __init__(self):
            self.source, self.source_file_hash, self.index_source = "synthetic", "", None
            self.data, self.index, self.records = data, index, index_records(data, index)
            self.slot_name, self.main_record = "BeAGM3", self.records[-1]
            self.logical = self.main_record["data"]
            self.outer = decode_frame(self.logical, 17)
            self.inner = find_frames(self.outer.decoded)
            self.stream, self.player_frame, self.core_frame = self.inner[0].decoded, 0, None
            self.frame_roles, self.players, self.pending = {"players": 0}, {}, {(-1, "test"): 1}

        def check_source(self):
            pass

        def nothing(self, *_):
            return []

        base_shifts = shown_overall_mirrors = growth_shifts = payroll_plan = changes = nothing
        apply_staff_changes = apply_strategy_changes = apply_draft_changes = apply_league_changes = nothing

        def effective_pending(self):
            return {}

        def apply_team_changes(self, streams):
            for at in range(500, 4500, 100):
                streams[0][at:at + 4] = noise.randbytes(4)
            self.wanted = bytes(streams[0])

    return Synthetic()


def test_split_save_was_refused_before_one_piece_writing():
    with pytest.raises(ValueError, match="INDEX-Abschnittsmetadaten"):
        synthetic_document(False).build()


def test_split_save_exports_in_one_piece():
    from nhl_lz4 import decode_frame, find_frames
    doc = synthetic_document(True)
    data, index, report = doc.build()
    assert report["outer_encoding"] == "one_piece" and not is_split(index)
    saved = dict(logical(data, index))
    assert (saved["__SaveLoadFileInfo"], saved["__SaveloadVer"]) == (INFO, VERSION)
    assert find_frames(decode_frame(saved["BeAGM3"], 17).decoded)[0].decoded == doc.wanted


def test_growth_can_be_declined():
    from nhl27_profile import ExportCancelled
    asked = []
    doc = synthetic_document(True)
    with pytest.raises(ExportCancelled):
        doc.build(confirm_expand=lambda size: asked.append(size) and False)
    assert len(asked) == 1 and asked[0] > 0


# --- What the app says when it refuses -------------------------------------------
@pytest.mark.parametrize("frames,size,error,expected", [
    (11, 40000, None, "grow the save by 40,000 bytes"),
    (8, 100, None, "layout that has not been tested"),
    (11, 0, "no same-size representation", "fixed size"),
])
def test_refusals_give_the_real_reason(tmp_path, frames, size, error, expected):
    from types import SimpleNamespace
    import editor
    from nhl27_profile import ExportCancelled
    from nhl_lz4 import Lz4Error

    def export(folder, confirm_expand):
        if error:
            raise Lz4Error(error)
        if not confirm_expand(size):
            raise ExportCancelled("declined")

    doc = SimpleNamespace(source=tmp_path / "slot/DATA", slot_name="BeAGM3", inner=[None] * frames, export=export)
    with pytest.raises(ValueError, match=expected) as refused:
        editor.export_copy(doc, tmp_path / "exports", {}, "v")
    assert "another" not in str(refused.value) and "Nothing was exported" in str(refused.value)
