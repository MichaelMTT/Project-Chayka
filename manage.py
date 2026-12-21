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
        self.folder=Path(__file__).parent/'trials'/key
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

    def category(self,key):
        self.command('down '+key)
        try:
            time.sleep(.5)
            self.tap('down')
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
        require(self.text(141,25,330,47)=='CONFIRMPLAYERMOVEMENT' and self.text(330,237,475,257)=='CONFIRM' and self.bright(320,237,480,257)>2000,'Confirm movement unavailable')
        name=self.text(141,76,265,94) if up else self.text(400,77,530,94)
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
        for team in ('AHL','NHL'):
            if self.text(296,120,510,140)==team+'LINESERROR':
                self.tap('up')
                self.capture()
                require(self.text(317,180,480,194)=='BEST'+team+'LINES' and self.bright(317,180,480,194)>1400,'Line repair needs review')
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
        return self.text(319,26,630,55)

    def deploy(self,goals,rows,cols):
        self.at=(0,0)
        self.cursor(0,0)
        cells=[(r,c) for r in range(rows) for c in range(cols)]
        for pos,wanted in goals.items():
            self.navigate(pos)
            if self.surname()==wanted:continue
            def hint(cell):
                r,c=cell
                x,y=155+78*c,116+42*r
                return self.text(x,y,x+73,y+13).endswith(wanted)
            source=next((cell for cell in cells if cell!=pos and hint(cell)),None)
            if source is not None:self.navigate(source)
            if source is None or self.surname()!=wanted:
                for cell in cells:
                    self.navigate(cell)
                    if self.surname()==wanted:break
                else:raise ValueError(wanted+' is not recognized among dressed skaters')
            self.tap('square')
            self.navigate(pos)
            self.tap('square')
            time.sleep(.65)
            self.capture()
            self.cursor(*pos)
            require(self.surname()==wanted,'Quick Swap mismatch for '+wanted)
        for pos,wanted in goals.items():
            self.navigate(pos)
            require(self.surname()==wanted,'Line verification failed for '+wanted)

    def lines(self,plan):
        self.tap('cross')
        time.sleep(2.4)
        self.capture()
        self.cursor(0,0)
        for start,rows,cols in ((0,4,3),(4,3,2)):
            goals={(r-start,c):name for r,c,name in plan['lines'] if start<=r<start+rows}
            if not goals:continue
            if start:
                self.category('r2')
                self.capture()
            self.deploy(goals,rows,cols)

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

