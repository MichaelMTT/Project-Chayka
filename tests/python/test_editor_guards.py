from types import SimpleNamespace
import pytest
import editor


def test_stored_overall_is_read_only():
    with pytest.raises(ValueError, match="read-only"):
        editor.stage(None, 1, {"active_overall": 99})


def test_pending_teammate_number(monkeypatch):
    doc = SimpleNamespace(pending={(1, "roster_number"): 77},
                          registered_team=lambda offset: 24,
                          ensure_number=lambda *args: None)
    field = dict(label="Number", value=17, min=1, max=98, step=1, choices=None)
    monkeypatch.setattr(editor, "fields", lambda *args: {"roster_number": field})
    with pytest.raises(ValueError, match="teammate"):
        editor.stage(doc, 2, {"roster_number": 77})


@pytest.mark.parametrize("role,values,reason", [
    (4, {"active_speed": 85}, "goalies"),
    (1, {"active_overall": 99}, "individual ratings"),
    (1, {"active_unknown": 80}, "individual ratings"),
    (1, {}, "individual ratings"),
])
def test_batch_rejects_unsafe_ratings_and_invalidates_previous_review(role, values, reason):
    doc = SimpleNamespace(players={0: SimpleNamespace(full_name="Test")},
                          stream=bytes(150), position=lambda _: role, check_source=lambda: None)
    session = editor.Editor()
    session.bind(doc, "v")
    req = editor.Edit(offset=0, playerId=0, version="v",
                      batch=[editor.Target(offset=0, playerId=0, values=values)])
    session.preview = ("old", req, doc, {})
    with pytest.raises(ValueError, match=reason):
        session.handle("preview", req, None)
    with pytest.raises(ValueError, match="Review"):
        session.handle("export", req.model_copy(update={"ticket": "old"}), None)
