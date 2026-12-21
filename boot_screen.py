import sys
from PIL import Image
from recognize import read
from sim_screen import classify

def screen(im):
    left=round((im.width-im.height*16/9)/2)
    if left<0:return 'wait'
    frame=im.crop((left,0,im.width-left,im.height)).resize((566,318))
    def box(x,y,w,h):
        return frame.crop((x-117,y,x-117+w,y+h))
    def label(x,y,w,h,psm=7):
        return read(box(x,y,w,h).resize((w*6,h*6)),psm)
    def lit(x,y,w,h):
        return sum(min(p)>197 for p in box(x,y,w,h).getdata())>0.6*w*h
    for y in (129,137):
        if lit(321,y+52,158,14) and label(299,y-10,202,20)=='SIGN IN REQUIRED' and label(321,y+52,158,14)=='OK':
            return 'offline'
    if lit(280,248,69,12) and label(134,67,111,17)=='FRANCHISE MODE' and label(290,247,50,14,8)=='CONTINUE':
        return 'continue'
    return classify(im)

if __name__=='__main__':
    print(screen(Image.open(sys.argv[1])))
