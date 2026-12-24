"""The installed app must contain every helper the desktop process starts."""
import re
from pathlib import Path

from package_windows import APP_FOLDERS, stage_app

ROOT = Path(__file__).resolve().parents[2]


def staged(tmp_path):
    source = tmp_path / "source"
    source.mkdir()
    for name in ("package.json", "README.md"):
        (source / name).write_bytes((ROOT / name).read_bytes())
    for folder in APP_FOLDERS:
        target = source / folder
        target.parent.mkdir(parents=True, exist_ok=True)
        if folder == "dist":
            target.mkdir()
            (target / "index.html").touch()
        else:
            target.symlink_to(ROOT / folder, target_is_directory=True)
    app = tmp_path / "app"
    stage_app(app, source)
    return app


def test_staged_app_keeps_relative_helpers(tmp_path):
    app = staged(tmp_path)
    main = app / "src/main"
    for script in main.glob("*.cjs"):
        for required in re.findall(r'require\("(\.[^"]+)"\)', script.read_text(encoding="utf8")):
            assert (script.parent / required).resolve().is_file(), (script.name, required)
    for helper in ("python/service.py", "python/portraits.py", "python/logos.py", "python/loose_media.py",
                   "automation/trial.ps1", "automation/session.ps1", "automation/sim_screen.py",
                   "vendor/editor/nhl27_profile.py", "dist/index.html"):
        assert (app / helper).is_file(), helper
    assert not (app / "automation/advance.ps1").exists()
