"""Read-only save diagnostics. Never approve expansion or write game files."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "python"))

import argparse
from copy import copy
import json
from pathlib import Path

import editor
from adapter import read
from nhl27_profile import ExportCancelled


def frame_size(doc, delta, reason=None):
    before = doc.outer.end - doc.outer.offset
    return dict(frameOffset=doc.outer.offset, originalBytes=before,
                proposedBytes=before + delta if delta is not None else None,
                delta=delta, refusal=reason)


def probe(source, players):
    doc = copy(source)
    doc.pending = {}
    growth = []
    try:
        for player in players:
            editor.stage(doc, player.offset, {"active_speed": player.bio.attributes["Speed"] + 1})
        _, _, report = doc.build(confirm_expand=lambda size: growth.append(size) or False)
        return dict(frame_size(doc, report["outer_compressed_growth"]),
                    innerFrames=sorted(report["inner_encoding_by_stream"]))
    except ExportCancelled:
        return frame_size(doc, growth[-1], "Expansion refused")
    except ValueError as error:
        return frame_size(doc, None, str(error))


def sizes(folder):
    docs = []
    league = read(folder, capture=docs.append)
    players = [p for p in league.players if p.team == league.controlledTeam
               and p.position != "G" and 50 < p.bio.attributes.get("Speed", 0) < 99][:2]
    if len(players) != 2:
        raise ValueError("Need two eligible skaters")
    for count in (1, 2):
        print(json.dumps(dict(slot=folder.name, skaters=count,
                              **probe(docs[0], players[:count]))), flush=True)
    docs[0].check_source()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("folders", nargs="+", type=Path)
    for folder in parser.parse_args().folders:
        sizes(folder)
