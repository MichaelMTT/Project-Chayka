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

