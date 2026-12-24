"""Compare two manual checkpoints of the same career. JSON output only."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "python"))

from collections import Counter, defaultdict
import argparse
import json
from pathlib import Path

import editor
import front_office
from adapter import read
from nhl27_fields import SKATER_BASE_OFFSETS
import nhl27_growth as growth


def abilities(doc, offset):
    slots = [(doc.original(offset, f"xf_id_{i}"), doc.original(offset, f"xf_tier_{i}")) for i in range(3)]
    return [(front_office.ABILITIES.get(a, f"unknown {a}"), front_office.TIERS.get(t, f"unknown {t}"))
            for a, t in slots if a != front_office.NONE]


def inventory(doc):
    counts = defaultdict(Counter)
    for offset in doc.players:
        if not editor.equipment_layout(doc, offset):
            counts["layout"]["excluded"] += 1
            continue
        counts["layout"]["eligible"] += 1
        for key, field in editor.GEAR.items():
            code = doc.original(offset, key)
            counts[key][("known" if code in field.choices else "unknown") + f" {code}"] += 1
        for ability, tier in abilities(doc, offset):
            counts["x_factors"][f"{ability} {tier}"] += 1
    return counts


def snapshot(folder, ids):
    docs = []
    league = read(folder, capture=docs.append)
    doc = docs[0]
    core = doc.inner[doc.core_frame].decoded if doc.core_frame is not None else None
    rows = growth.find_rows(core, doc.stream, doc.players) if core is not None else {}
    records = defaultdict(list)
    for player in league.players:
        if player.playerId not in ids:
            continue
        off = player.offset
        skater = doc.position(off) != 4
        records[player.playerId].append(dict(
            identity=(player.name, player.bio.birth.isoformat() if player.bio.birth else None),
            offset=off, overall=doc.original(off, "active_overall"),
            active=player.bio.attributes,
            base={key: doc.stream[off + pos] for key, pos in SKATER_BASE_OFFSETS.items()
                  if key in growth.ATTRIBUTE_KEYS} if skater else None,
            growth=growth.row_values(core, rows[off]) if skater and off in rows else None,
            equipment={k: doc.original(off, k) for k in editor.GEAR}
                      if editor.equipment_layout(doc, off) else None,
            abilities=abilities(doc, off),
            salary=player.salary, term=player.term, contractType=player.typeCode))
    doc.check_source()
    return records, inventory(doc)


def compare(left, right):
    if not left or not right:
        return {"status": "missing", "beforeCount": len(left), "afterCount": len(right)}
    a, b = left[0], right[0]
    if len(left) != 1 or len(right) != 1 or a["identity"] != b["identity"] or not all(a["identity"]):
        return {"status": "ambiguous"}
    return dict(status="matched", moved=a["offset"] != b["offset"],
                changes={key: [a[key], b[key]] for key in a if a[key] != b[key]},
                before=a, after=b)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("before", type=Path)
    parser.add_argument("after", type=Path)
    parser.add_argument("ids", nargs="+", type=int, help="Edited IDs followed by controls")
    args = parser.parse_args()
    a, first = snapshot(args.before, args.ids)
    b, second = snapshot(args.after, args.ids)
    print(json.dumps(dict(players={i: compare(a[i], b[i]) for i in args.ids},
                          gear=[first, second]), indent=2))
