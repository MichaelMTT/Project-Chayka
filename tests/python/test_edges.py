import pytest
from PIL import Image
from sim_screen import selected_row,viewport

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
