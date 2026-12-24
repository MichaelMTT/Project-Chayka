"""Apply a reviewed roster move or line plan inside an isolated RC15 session."""
import json,re,subprocess,sys,time,unicodedata
from pathlib import Path
from PIL import Image
from recognize import read
from sim_screen import classify

def norm(s):
    return re.sub('[^A-Z]','',unicodedata.normalize('NFKD',s.upper()))

def require(ok,message):
    if not ok:raise ValueError(message)

class Trial:
    def __init__(self,key,hwnd,pid):
        require(re.fullmatch('blueline-[a-f0-9]{32}',key),'Invalid trial')
        self.folder=Path(__file__).resolve().parents[1]/'trials'/key
        self.args=[sys.executable,str(Path(__file__).with_name('trial_capture.py')),hwnd,pid,str(self.folder/'management.jpg')]
        self.pipe=open(r'\\.\pipe'+'\\'+key,'r+b',buffering=0)
        self.command('ping')

    def command(self,s):
        self.pipe.write((s+'\n').encode())
        require(self.pipe.read(128).strip() in (b'ok',b'pong'),'Controller disconnected')

    def tap(self,*buttons):
        for key in buttons:
            self.command('tap '+key+' 110')
            time.sleep(.38)

    def category(self,key,count=1):
        self.command('down '+key)
        try:
            time.sleep(.5)
            self.tap(*(['down' if count>0 else 'up']*abs(count)))
        finally:self.command('up '+key)
        time.sleep(.65)

    def capture(self):
        subprocess.run(self.args,check=True,timeout=6)
        with Image.open(self.args[-1]) as im:
            left=round((im.width-im.height*16/9)/2)
            require(left>=0,'Unsupported size')
            self.im=im.crop((left,0,im.width-left,im.height)).resize((566,318))

    def box(self,x,y,r,b):
        return self.im.crop((x-117,y,r-117,b))

    def text(self,*box):
        im=self.box(*box)
        return norm(read(im.resize((im.width*6,im.height*6))))

    def bright(self,*box):
        return sum(min(p)>185 for p in self.box(*box).getdata())

    def move(self,plan):
        self.tap('down','down')
        self.capture()
        require(self.text(137,78,257,94)=='ROSTERMOVES','Roster Moves unavailable')
        self.tap('cross')
        time.sleep(2)
        up=plan['up']
        if up:self.category('l2')
        target=plan['short']
        for i in range(40):
            self.capture()
            y=round(82.5+min(i,9)*17.1)
            require(self.bright(146,y-6,306,y+6)>1100,'Unexpected roster selection')
            if self.text(178,y-6,281,y+8)==target:break
            self.tap('down')
        else:raise ValueError('Player not recognized in skater list')
        self.tap('cross')
        time.sleep(.5)
        self.capture()
        self.confirm(up,target)

    def confirm(self,up,target):
        require(self.text(141,25,330,47)=='CONFIRMPLAYERMOVEMENT' and self.text(330,237,475,257)=='CONFIRM' and self.bright(320,237,480,257)>2000,'Confirm movement unavailable')
        name=self.text(141,76,265,94) if up else self.text(397,76,515,94)
        detail=self.text(267,76,395,94) if up else self.text(530,76,652,94)
        require(name.endswith(target) and name[:-len(target)] in ['C','LW','RW','LD','RD','D'],'Movement identity mismatch')
        require(detail.endswith('NOWAIVERS'),'Waivers or unreadable status. Review manually.')
        require(self.bright(*( (400,77,651,94) if up else (142,77,390,94)))<22,'Multiple players selected')
        self.tap('cross')
        time.sleep(1.4)
        self.capture()
        require(self.bright(146,76,306,88)>1100,'Game requires a roster decision')
        self.tap('triangle')
        time.sleep(2)
        self.capture()
        self.repair()

    def repair(self):
        for _ in range(2):
            for dy in (0,-8,8):
                title=self.text(296,120+dy,510,140+dy)
                if title in ('AHLLINESERROR','NHLLINESERROR'):break
            else:break
            team=title[:3]
            if self.text(317,195+dy,480,210+dy)=='MAKEMOREROSTERMOVES':
                self.tap('up')
                self.capture()
                require(self.text(317,180+dy,480,194+dy)=='BEST'+team+'LINES' and self.bright(317,180+dy,480,194+dy)>1400,'Line repair needs review')
                self.tap('cross')
                time.sleep(2.4)
                self.capture()
        self.cursor(0,0)

    def cursor(self,row,col):
        x,y=156+78*col,150+42*row
        require(sum(min(p)>155 for p in self.box(x,y-2,x+72,y+4).getdata())>55,'Unexpected lineup cursor')

    def navigate(self,target):
        r,c=self.at
        y,x=target
        self.tap(*(['down' if y>r else 'up']*abs(y-r)+['right' if x>c else 'left']*abs(x-c)))
        self.at=target
        time.sleep(.26)
        self.capture()
        self.cursor(y,x)

    def surname(self):
        return self.text(319,25,620,53)

    def deploy(self,goals,rows,cols):
        self.at=(0,0)
        self.cursor(0,0)
        cells=[(r,c) for r in range(rows) for c in range(cols)]
        for pos,wanted in goals.items():
            self.navigate(pos)
            if self.check_name(wanted):continue
            def hint(cell):
                r,c=cell
                x,y=155+78*c,116+42*r
                return self.text(x,y,x+73,y+13).endswith(wanted)
            source=next((cell for cell in cells if cell!=pos and hint(cell)),None)
            if source is not None:self.navigate(source)
            if source is None or not self.check_name(wanted):
                for cell in cells:
                    self.navigate(cell)
                    if self.check_name(wanted):break
                else:raise ValueError(wanted+' is not recognized among dressed skaters')
            self.tap('square')
            self.navigate(pos)
            self.tap('square')
            time.sleep(.65)
            self.capture()
            self.cursor(*pos)
            require(self.check_name(wanted),'Quick Swap mismatch for '+wanted)
        for pos,wanted in goals.items():
            self.navigate(pos)
            require(self.check_name(wanted),'Line verification failed for '+wanted)

    def substitute(self,outgoing,incoming,category):
        require(self.check_name(outgoing),'Check the outgoing skater and line slot')
        self.tap('cross')
        time.sleep(.65)
        self.category('l2',category)
        for i in range(5):
            self.capture()
            y=83+17*i
            require(self.bright(147,y-6,270,y+6)>850,'Replacement unavailable')
            if self.text(197,y-7,270,y+7)==incoming:break
            self.tap('down')
        else:raise ValueError('Replacement is not a healthy scratch')
        self.tap('cross')
        time.sleep(.45)
        self.capture()
        require(self.text(180,114,620,137)=='SUBSTITUTEWITHSCRATCHEDPLAYER','Expected a scratch substitution')
        self.tap('up')
        self.capture()
        require(self.text(379,169,422,182)=='YES' and self.bright(320,169,480,182)>1500,'Substitution needs review')
        self.tap('cross')
        time.sleep(1)
        self.capture()

    def check_name(self,expected):
        from PIL import ImageOps
        im=self.box(318,25,640,53).getchannel('G')
        bounds=im.point(lambda a:255 if a>170 else 0).getbbox()
        if bounds:
            im=im.crop((0,0,bounds[2]+6,28))
            if norm(read(ImageOps.expand(im.resize((im.width*3,im.height*6)),20),8))==expected:return True
        for box in [(319,25,620,53),(320,26,615,52),(319,26,630,55)]:
            if self.text(*box)==expected:return True
        return False

    def special(self,unit,goals):
        # Start from the leftmost skater on the English 5v4 or 4v5 rink.
        paths=[['up'],['right'],[],['right','right'],['up','right']] if unit<10 else [['up'],[],['down'],['up','right']]
        def select(index):
            self.tap('left','left','left',*paths[index])
            time.sleep(.65)
            self.capture()
        for slot,wanted in goals.items():
            select(slot)
            if self.check_name(wanted):continue
            for i in range(len(paths)):
                if i==slot:continue
                select(i)
                if self.check_name(wanted):break
            else:raise ValueError(wanted+' not found on this special team')
            self.tap('square')
            select(slot)
            self.tap('square')
            time.sleep(1.65)
            self.capture()
            select(slot)
            require(self.check_name(wanted),'Special team swap needs review')
        for slot,wanted in goals.items():
            select(slot)
            require(self.check_name(wanted),'Special team verification failed')

    def lines(self,plan):
        self.tap('cross')
        time.sleep(2.4)
        self.capture()
        self.cursor(0,0)
        if plan.get('ahl'):
            self.tap('options')
            time.sleep(2)
            self.capture()
            self.cursor(0,0)
        if 'scratch' in plan:
            r,c,outgoing,incoming,name=plan['scratch']
            if r>=4:self.category('r2')
            self.at=(0,0)
            self.navigate((r%4,c))
            self.substitute(outgoing,incoming,[-2,-3,3,2,1][c+(3 if r>=4 else 0)])
            self.cursor(r%4,c)
            require(self.check_name(name),'Scratch substitution needs review')
            return
        for start,rows,cols in ((0,4,3),(4,3,2)):
            goals={(r-start,c):name for r,c,name in plan['lines'] if start<=r<start+rows}
            if not goals:continue
            if start:
                self.category('r2')
                self.capture()
            self.deploy(goals,rows,cols)
        current=0
        for unit in [8,9,10,11,7]:
            goals={c:name for r,c,name in plan['lines'] if r==unit}
            if not goals:continue
            category=4 if unit==7 else (1 if unit<10 else 2)
            if current!=category:self.category('l2',category-current)
            current=category
            if unit in [9,11]:self.category('r2')
            self.capture()
            if unit==7:self.deploy({(c,0):v for c,v in goals.items()},2,1)
            else:self.special(unit,goals)

    def run(self,plan):
        self.capture()
        require(classify(self.im)=='hub','Highlight Advance Day first')
        self.tap('r1','r1')
        self.capture()
        require(self.text(138,54,209,71)=='EDITLINES','Expected Edit Lines')
        if 'up' in plan:self.move(plan)
        else:self.lines(plan)
        self.finish()

    def finish(self):
        self.tap('circle')
        time.sleep(2)
        self.capture()
        require(self.text(137,78,257,94)=='ROSTERMOVES' or self.text(138,54,209,71)=='EDITLINES','Finish lineup decisions manually')
        self.tap('l1','l1','l1')
        time.sleep(.5)
        self.pipe.close()

if __name__=='__main__':
    try:
        trial=Trial(*sys.argv[1:])
        trial.run(json.loads((trial.folder/'management.json').read_text(encoding='utf-8-sig')))
    except Exception as exc:
        sys.exit(str(exc))

