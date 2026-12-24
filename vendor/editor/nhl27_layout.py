"""Blue Line addition: write every INDEX record as one contiguous DATA span.

NHL 27 sometimes splits a record across two spans. Only then are the last 16
bytes of a span entry nonzero. The game also writes one-piece saves, with those
bytes zero and no unused DATA between records. This module produces that form.
"""
import struct

from nhl27_profile import index_records

ENTRY = 48
SPAN = 32


def is_split(index):
    """True when a record uses several spans or any span entry holds extra bytes."""
    pos = 0
    while pos < len(index):
        count = struct.unpack_from('<Q', index, pos+32)[0]
        spans = index[pos+ENTRY:pos+ENTRY+count*SPAN]
        if count != 1 or any(any(spans[i+16:i+SPAN]) for i in range(0, len(spans), SPAN)):
            return True
        pos += ENTRY+count*SPAN
    return False


def repack(data, index, replacements=None):
    """Return (DATA, INDEX) in one piece, optionally with new logical bytes by record name.

    INDEX order and names stay the same. DATA keeps the physical order of each
    record's first span. Unused bytes between or after records are dropped.
    """
    replacements = dict(replacements or {})
    records = index_records(data, index)
    names = [r['name'] for r in records]
    if len(set(names)) != len(names) or not replacements.keys() <= set(names):
        raise ValueError('Save records are duplicated or unknown.')
    wanted = [bytes(replacements.get(r['name'], r['data'])) for r in records]
    new_data = bytearray()
    spans = {}
    for i in sorted(range(len(records)), key=lambda i: records[i]['spans'][0][0]):
        start = len(new_data)
        new_data += wanted[i]
        spans[i] = start, len(new_data)
    new_index = bytearray()
    for i, record in enumerate(records):
        at = record['index_offset']
        new_index += index[at:at+32]+struct.pack('<QQ', 1, len(wanted[i]))+struct.pack('<QQQQ', *spans[i], 0, 0)
    # index_records also rechecks bounds, overlaps, sizes and each record's own length field.
    if [(r['name'], r['data']) for r in index_records(new_data, new_index)] != list(zip(names, wanted)):
        raise ValueError('Rewritten save records do not match.')
    return bytes(new_data), bytes(new_index)
