import pytest
from fastapi.testclient import TestClient
import service

@pytest.mark.parametrize("index",[None,b"",b"broken"])
def test_reject(tmp_path,monkeypatch,index):
    monkeypatch.setattr(service,"token","test")
    (tmp_path/"DATA").write_bytes(b"fiction")
    if index is not None:
        (tmp_path/"INDEX").write_bytes(index)
    before={p:p.read_bytes() for p in tmp_path.iterdir()}
    client=TestClient(service.app)
    body={"folder":str(tmp_path)}
    assert client.post("/import",json=body).status_code==401
    assert client.post("/import",json=body,headers={"Authorization":"Bearer test"}).status_code==422
    assert before=={p:p.read_bytes() for p in tmp_path.iterdir()}


def test_state_descriptors():
    from types import SimpleNamespace
    from nhl_db_schema import DBField
    from franchise import league_values
    fields = {key: DBField(key,3,bit,size) for key,bit,size in [
        ("SbfX",0,32),("ZpXz",32,8),("ZBjI",40,3),("toWX",43,11)]}
    def pack(kind,tier,key,value):
        return (value+2**31 | kind<<32 | tier<<40 | key<<43).to_bytes(7,"little")
    rows = [pack(5,1,36,55),pack(5,0,35,11),pack(0,0,0,47001),pack(5,0,99,8)]
    table = SimpleNamespace(fields=fields,row=rows.__getitem__,active_indices=lambda:range(len(rows)))
    assert league_values(table)=={(0,5):11,(1,5):55,(0,0):47001}
    rows.append(pack(5,0,35,7))
    assert league_values(table)[0,5] is None
    del fields["SbfX"]
    assert league_values(table)=={}
