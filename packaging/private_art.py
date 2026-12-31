"""Local, offline only. Never place the output under release/."""
import csv, hashlib, io, json, re, sys, zipfile
from pathlib import Path
from PIL import Image

ref = Path(sys.argv[1]).resolve(strict=True)
root = (ref / "Chayka Assets").resolve(strict=True)
report = json.loads((ref / "coverage.json").read_text(encoding="utf8"))
out = Path("trials/private-tester")
if root != Path(report["source"]).resolve(strict=True):
    raise ValueError("Unexpected reference folder")

def read(name):
    f = root / name
    if f.resolve(strict=True) != f or not f.is_file():
        raise ValueError(name)
    return f.read_bytes()

# Restrict to columns used for local identity, roster setup and artwork.
tables = {
    "players": ("portraits/players", "game_id first_name last_name portrait_id portrait_file team league position jersey birth_date country_id legend"),
    "coaches": ("portraits/coaches", "first_name last_name team portrait_file"),
    "clubs": ("logos/teams", "city nickname short field trim division logo_file"),
    "teams": ("logos/teams", "team_id name nickname city abbreviation league logo_file primary secondary tertiary"),
    "leagues": ("logos/leagues", "league_id name key logo_file primary secondary"),
    "nations": ("flags", "nation flag_file")
}
paths = {}
stats = {}
with zipfile.ZipFile(out / "art.zip", "x", compression=zipfile.ZIP_DEFLATED, compresslevel=1) as z:
    for key, (folder, fields) in tables.items():
        name = key + ".csv"
        raw = read("data/" + name)
        if name in report["indexSha256"] and hashlib.sha256(raw).hexdigest() != report["indexSha256"][name]:
            raise ValueError("Stale index " + name)
        buf = io.StringIO(newline="")
        rows = csv.DictReader(io.StringIO(raw.decode("utf-8-sig")))
        # Keep provenance alongside restrictions. Older tables must not imply eligibility.
        if key == "players":
            for optional in ("source_table", "status", "contract", "rights", "rights_team"):
                if optional in (rows.fieldnames or []):
                    fields += " " + optional
        writer = csv.DictWriter(buf, fields.split())
        writer.writeheader()
        for row in rows:
            for field in fields.split():
                file = row[field]
                if field.endswith("_file") and file:
                    if not re.fullmatch(folder + r'/[^/\\:*?"<>|\x00-\x1f]+\.(?:png|jpe?g)', file, re.I):
                        raise ValueError(file)
                    if paths.setdefault(file.casefold(), file) != file:
                        raise ValueError("Filename collision")
            writer.writerow({k:row[k] for k in fields.split()})
        z.writestr("data/" + name, buf.getvalue().encode())
    meta = out / "identity.json"
    data = meta.read_bytes()
    stamp = json.loads(data)["manifest"]
    z.writestr("NHL Metadata/nhl-pack-v1-" + re.sub(r"\D", "", stamp["createdAt"]) + "-" + stamp["sha256"] + ".json", data)
    for file in sorted(paths.values()):
        img = read(file)
        with Image.open(io.BytesIO(img), formats=["PNG","JPEG"]) as picture:
            picture.verify()
        z.writestr(file, img, compress_type=zipfile.ZIP_STORED)
    for entry in z.infolist():
        group = entry.filename.rpartition("/")[0]
        s = stats.setdefault(group, [0, 0])
        s[0] += 1
        s[1] += entry.file_size
print(stats)
