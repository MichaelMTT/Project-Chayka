import pytest
import adapter
from nhl27_fields import FIELD_MAP

@pytest.mark.parametrize("level",range(1,11))
@pytest.mark.parametrize("precision",range(6))
def test_role_roundtrip(level,precision):
    buf=bytearray(964)
    for key,value in (("potential",level),("precision",precision)):
        field=FIELD_MAP[key]
        before=bytes(buf)
        buf[field.offset:field.offset+field.size]=field.encode(value)
        assert field.read(buf,0)==value
        assert buf[:field.offset]==before[:field.offset] and buf[field.offset+field.size:]==before[field.offset+field.size:]
    assert FIELD_MAP["potential"].read(buf,0)==level

@pytest.mark.parametrize("value",range(4))
def test_fighting(value):
    f=FIELD_MAP["fighting_tendency"]
    assert f.read(bytes(f.offset)+f.encode(value),0)==value

@pytest.mark.parametrize("key,value",[("potential",0),("potential",11),("fighting_tendency",4),("fighting_tendency",-1)])
def test_invalid_role(key,value):
    with pytest.raises(ValueError):FIELD_MAP[key].encode(value)

