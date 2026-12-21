import struct
import pytest
from PIL import Image
from editor import known_edges_layout, FIELD_MAP
from sim_screen import league_selected

@pytest.mark.parametrize("tier",[1,2,3])
def test_tier(tier):
    record=bytearray(964)
    struct.pack_into("<6I",record,0x2e8,9,1,11,2,1,2)
    field=FIELD_MAP["elite_edges_tier"]
    original=bytes(record)
    record[0x2f8:0x2fc]=field.encode(tier)
    assert known_edges_layout(record,0) and field.read(record,0)==tier
    assert record[:0x2f8]==original[:0x2f8] and record[0x2f9:]==original[0x2f9:]
    for pos in range(6):
        changed=bytearray(record)
        changed[0x2e8+4*pos]=0xff
        assert not known_edges_layout(changed,0)
    assert not known_edges_layout(record[:-1],0)

def test_adjacent_menu_highlight():
    def sample(start):
        return lambda x,y,w,h: Image.new("RGB",(w,h),(209,18,46) if y>=start else (110,8,13))
    assert not league_selected(sample(66))
    assert league_selected(sample(54))
