"""Read local 256px BC3 UI textures with a matching asset record."""
import re,sys,hashlib,mmap
from pathlib import Path
from PIL import Image
MARK=bytes.fromhex('0001000000710000')
BITS=[4,8,32,128,256,512,1,2,16,64,1024,2048]
ORDER=[8+16*sum(v for i,v in enumerate(BITS) if n&(1<<i)) for n in range(4096)]
def scan(game,out):
 out.mkdir(parents=True,exist_ok=True)
 found=set()
 for package,n in [('00',4),('00',3),('02',1),('02',2)]:
  p=game/'Data'/'Ps5'/'superbundlelayout'/('nhl_installpackage_'+package)/f'cas_{n:02}.cas'
  if not p.exists():continue
  with p.open('rb') as f,mmap.mmap(f.fileno(),0,access=mmap.ACCESS_READ) as a:
   names={}
   for m in re.finditer(rb'ui/textures/common/teamlogos/medium/t([0-9]{1,6})[\x00_]',a):
    i=m.start()
    if a[i-4:i]==b'\x00\x00\x01\x00':names[a[i-104:i-84]]=int(m[1])
   if not names:continue
   i=0
   while (i:=a.find(MARK,i))!=-1:
    b=a[i:i+65544];i+=8
    pid=names.get(hashlib.sha1(b).digest())
    if pid is None or pid in found:continue
    image=Image.frombytes('RGBA',(256,256),b''.join(b[j:j+16] for j in ORDER),'bcn',3)
    image.save(out/f'{pid}.png');found.add(pid)
 print(len(found),sorted(set(range(32))-found))
if __name__=='__main__':scan(Path(sys.argv[1]),Path(sys.argv[2]))
