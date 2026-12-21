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
