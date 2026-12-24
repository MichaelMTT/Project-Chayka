import sys
from PIL import Image
from recognize import read
from sim_screen import classify

def screen(im):
    from sim_screen import viewport
    frame=viewport(im)
    if frame is None:return "aspect"
    if max(b for a,b in frame.getextrema())<14:return "blank"
    def box(x,y,w,h):
        return frame.crop((x-117,y,x-117+w,y+h))
    def label(x,y,w,h,psm=7):
        return read(box(x,y,w,h).resize((w*6,h*6)),psm)
    def lit(x,y,w,h):
        return sum(min(p)>197 for p in box(x,y,w,h).getdata())>0.6*w*h
    for y in (129,137):
        if lit(321,y+52,158,14) and label(299,y-10,202,20)=='SIGN IN REQUIRED' and label(321,y+52,158,14)=='OK':
            return 'offline'
    if lit(280,248,69,12) and label(134,67,111,17)=='FRANCHISE MODE':
        action=label(290,247,50,14,8)
        if action=='CONTINUE':return 'continue'
        if 'START CAREER' in label(275,245,90,18):return 'missing'
        return 'menu'
    return classify(im)

if __name__=='__main__':
    print(screen(Image.open(sys.argv[1])))
