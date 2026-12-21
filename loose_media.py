"""Build a preview manifest for loose images in the chosen game installation."""
from pathlib import Path
from PIL import Image
import json,sys,hashlib,os
def build(game,out):
 out.mkdir(parents=True,exist_ok=True)
 entries=[]
 for directory,dirs,names in os.walk(game):
  dirs[:]=[n for n in dirs if not (Path(directory)/n).is_symlink() and not os.path.isjunction(Path(directory)/n)]
  for name in names:
   p=Path(directory)/name
   if p.suffix.lower() not in ('.dds','.jpg','.png','.jpeg','.webp','.bmp','.tga','.gif') or p.is_symlink():continue
   try:
    if p.stat().st_size>128*1024**2:continue
    with Image.open(p) as image:
     if image.width*image.height>32000000:continue
     item=dict(name=p.relative_to(game).as_posix(),width=image.width,height=image.height,id=hashlib.sha256(p.read_bytes()).hexdigest())
     image.thumbnail((1280,720))
     image.convert('RGBA').save(out/(item['id']+'.png'))
     entries.append(item)
   except (OSError,ValueError,NotImplementedError):continue
 (out/'index.json').write_text(json.dumps(entries),encoding='utf8')
 print(len(entries))
if __name__=='__main__':build(Path(sys.argv[1]),Path(sys.argv[2]))
