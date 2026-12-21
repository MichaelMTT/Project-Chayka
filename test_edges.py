import struct
import pytest
from PIL import Image
from editor import known_edges_layout, FIELD_MAP
from sim_screen import selected_row,viewport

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

@pytest.mark.parametrize("color",[(210,17,43),(6,63,151),(0,98,48),(30,30,30)])
def test_adjacent_menu_highlight(color):
    row=Image.new("RGB",(120,16),color)
    assert not selected_row(row)
    row.paste("white",(4,12,84,16))
    assert not selected_row(row)
    row.paste("white",(4,3,64,13))
    assert selected_row(row)

def test_viewport():
    frame=Image.new("RGB",(640,480),"black")
    frame.paste("green",(0,60,640,420))
    assert viewport(frame).size==(566,318)
    assert viewport(Image.new("RGB",(640,480),"white")) is None
