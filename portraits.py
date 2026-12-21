"""Read local BC3 portrait chunks. No game files are changed."""
import hashlib, mmap, re, sys, json
from pathlib import Path
from PIL import Image

HEADER = bytes.fromhex("0003000000730000")
SIZE = 196616
NAME = re.compile(rb"ui/textures/common/playerportraits/p([0-9]{1,7})[\x00_]")
BITS = [4,8,32,128,256,512,1024,1,2,16,64,2048,4096,8192]
ORDER = [16*sum(b for i,b in enumerate(BITS) if n & (1<<i)) for n in range(128*85)]

def decode(block):
    raw = b"".join(block[i+8:i+24] for i in ORDER)
    return Image.frombytes("RGBA",(512,340),raw,"bcn",3)

def scan(game, out, wanted):
    out.mkdir(parents=True,exist_ok=True)
    found=set()
    for sub in ('Patch','Data'):
        base=game/sub/'Ps5'/'superbundlelayout'/'nhl_installpackage_00'
        for p in sorted(base.glob("cas_*.cas")):
            if p.stem not in {"cas_06","cas_07","cas_08","cas_09","cas_10"} or p.stat().st_size<SIZE: continue
            with p.open("rb") as f, mmap.mmap(f.fileno(),0,access=mmap.ACCESS_READ) as a:
                start=0
                while (i:=a.find(HEADER,start))>=0:
                    start=i+8
                    block=a[i:i+SIZE]
                    if len(block)!=SIZE:break
                    digest=hashlib.sha1(block).digest()
                    for j in (i+SIZE+116,i-1637):
                        if j<0 or a[j:j+20]!=digest:continue
                        m=NAME.match(a,j+104)
                        if not m:continue
                        pid=int(m[1])
                        if pid in found or pid not in wanted:continue
                        image=decode(block)
                        if image.getbbox() is None:continue
                        image.thumbnail((360,240))
                        image.save(out/f"{pid}.png")
                        found.add(pid)
    return len(found)

if __name__=="__main__":
    print(scan(Path(sys.argv[1]),Path(sys.argv[2]),set(json.load(sys.stdin))))
