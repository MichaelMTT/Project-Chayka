"""The save scanners skip work that cannot match. These pin the results they must keep."""
import random
import struct

import pytest

import adapter  # noqa: F401  Puts the vendored editor on the import path.
from nhl27_profile import player_records
from nhl27_teams import save_team_names
from nhl_db_schema import crc32_mpeg2
from nhl_lz4 import Lz4Error, decode_block, xxh32


def test_checksums_match_published_check_values():
    assert crc32_mpeg2(b"123456789") == 0x0376E6E7
    assert xxh32(b"") == 0x02CC5D05
    assert xxh32(b"abc") == 0x32D153FF
    assert xxh32(b"Nobody inspects the spammish repetition") == 0xE2293B2F


def bitwise_crc(data):
    crc = 0xFFFFFFFF
    for byte in data:
        crc ^= byte << 24
        for _ in range(8):
            crc = (crc << 1) ^ (0x104C11DB7 if crc & 0x80000000 else 0)
    return crc


def test_crc_matches_the_bitwise_definition():
    source = random.Random(27)
    for size in (0, 1, 3, 4, 31, 257):
        data = source.randbytes(size)
        assert crc32_mpeg2(data) == crc32_mpeg2(bytearray(data)) == bitwise_crc(data)


@pytest.mark.parametrize("offset,length", [(1, 9), (2, 7), (3, 4), (5, 5), (5, 18)])
def test_lz4_matches_can_overlap_their_own_output(offset, length):
    literals = b"abcde"
    token = (len(literals) << 4) | (length - 4)
    expected = bytearray(literals)
    for _ in range(length):
        expected.append(expected[-offset])
    block = bytes([token]) + literals + struct.pack("<H", offset) + b"\x10!"
    assert decode_block(block) == bytes(expected) + b"!"


def test_lz4_rejects_a_match_before_the_output():
    with pytest.raises(Lz4Error):
        decode_block(b"\x10a" + struct.pack("<H", 2) + b"\x00")


def player(first=b"Tim", last=b"Example", city=b"Ottawa", flag=1, key=7):
    record = bytearray(0x160)
    record[0:len(city)] = city
    record[0x28:0x28 + len(first)] = first
    record[0x41:0x41 + len(last)] = last
    struct.pack_into("<iii", record, 0x74, key, -1, 0)
    record[0x15F] = flag
    return bytes(record)


def test_player_scan_keeps_boundary_names_and_drops_invalid_records():
    longest = player(first=b"F" * 24, last=b"L" * 24, city=b"")
    stream = b"\xff\xfe" + player() + longest + player(flag=2) + player(key=-2) + player(first=b"") + player()
    found = player_records(stream)
    assert list(found) == [2, 2 + 0x160, 2 + 5 * 0x160]
    assert found[2].full_name == "Tim Example"
    assert found[2 + 0x160].first_name == "F" * 24
    assert player_records(player()[:-1]) == {}


def test_team_scan_checks_every_field():
    def team(abbreviation=b"OTT", number=20, year=2026, nickname=b"Senators"):
        return b"".join(part.ljust(40, b"\0") for part in (abbreviation, b"Ottawa", nickname)) + struct.pack("<II", number, year)

    stream = team() + team(b"ott", 21) + team(number=300) + team(number=22, year=1800) + team(number=23, nickname=b"N" * 39)
    assert save_team_names(stream) == {20: "Ottawa Senators", 23: "Ottawa " + "N" * 39}
