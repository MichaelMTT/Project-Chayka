"""Read local BC3 portrait chunks. No game files are changed."""
from concurrent.futures import ThreadPoolExecutor
import hashlib, json, mmap, os, re, sys
from pathlib import Path

from PIL import Image

HEADER = bytes.fromhex("0003000000730000")
SIZE = 196616
NAME = re.compile(rb"ui/textures/common/playerportraits/p([0-9]{1,7})[\x00_]")
BITS = [4, 8, 32, 128, 256, 512, 1024, 1, 2, 16, 64, 2048, 4096, 8192]
ORDER = [16 * sum(b for i, b in enumerate(BITS) if n & (1 << i)) for n in range(128 * 85)]
ARCHIVES = {"cas_06", "cas_07", "cas_08", "cas_09", "cas_10"}


def decode(block):
    raw = b"".join(block[i + 8:i + 24] for i in ORDER)
    return Image.frombytes("RGBA", (512, 340), raw, "bcn", 3)


def locate(archive, wanted):
    """Yield (portrait ID, offset) for every verified texture in one archive."""
    start = 0
    while (i := archive.find(HEADER, start)) >= 0:
        start = i + 8
        if i + SIZE > len(archive):
            return
        digest = None
        for j in (i + SIZE + 116, i - 1637):
            # The asset name is cheap to test, so hash only textures we need.
            match = NAME.match(archive, j + 104) if j >= 0 else None
            if not match or int(match[1]) not in wanted:
                continue
            digest = digest or hashlib.sha1(archive[i:i + SIZE]).digest()
            if archive[j:j + 20] == digest:
                yield int(match[1]), i


def export(pid, copies, out):
    """Write the first copy that is not fully transparent."""
    for archive, offset in copies:
        image = decode(archive[offset:offset + SIZE])
        if image.getbbox() is None:
            continue
        image.thumbnail((360, 240))
        image.save(out / f"{pid}.png", compress_level=1)
        return True
    return False


def scan(game, out, wanted):
    out.mkdir(parents=True, exist_ok=True)
    copies, opened = {}, []
    try:
        for sub in ("Patch", "Data"):
            base = game / sub / "Ps5" / "superbundlelayout" / "nhl_installpackage_00"
            for path in sorted(base.glob("cas_*.cas")):
                if path.stem not in ARCHIVES or path.stat().st_size < SIZE:
                    continue
                with path.open("rb") as file:
                    archive = mmap.mmap(file.fileno(), 0, access=mmap.ACCESS_READ)
                opened.append(archive)
                for pid, offset in locate(archive, wanted):
                    copies.setdefault(pid, []).append((archive, offset))
        # Pillow releases the interpreter lock while it decodes, scales and saves.
        with ThreadPoolExecutor(min(8, os.cpu_count() or 2)) as pool:
            return sum(pool.map(lambda item: export(*item, out), copies.items()))
    finally:
        for archive in opened:
            archive.close()


if __name__ == "__main__":
    print(scan(Path(sys.argv[1]), Path(sys.argv[2]), set(json.load(sys.stdin))))
