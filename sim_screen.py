"""Recognize only the selected action in the English RC15 franchise hub."""
import io, subprocess, sys
from PIL import Image

def viewport(im):
    w,h=im.size
    if w<320 or h<180:return None
    if w/h<1.76:
        top=round((h-w*9/16)/2)
        edge=max(1,top-2)
        if top<1 or any(max(b for a,b in band.getextrema())>35 for band in
                        [im.crop((0,0,w,edge)),im.crop((0,h-edge,w,h))]):
            return None
        im=im.crop((0,top,w,h-top))
    left=max(0,round((im.width-im.height*16/9)/2))
    return im.crop((left,0,im.width-left,im.height)).resize((566,318))

def selected_row(row):
    # Require large bright centered letters, then check exact OCR.
    # Team colours vary. Inactive menu labels are small and dim.
    mask=row.convert("L").point(lambda v:255 if v>187 else 0)
    area=mask.getbbox()
    if not area:return False
    x,y,right,bottom=area
    return (x<12 and right-x>=36 and bottom-y>=8 and y<=5 and bottom>=11
            and 95<=mask.histogram()[255]<=1050)

def classify(im):
    im=viewport(im)
    if im is None:return "unknown"
    def crop(x,y,w,h):
        return im.crop((x-117,y-h//2,x-117+w,y+h//2))
    def text(img,sx=6,sy=6):
        from recognize import read
        return read(img.resize((img.width*sx,img.height*sy)))
    trade=crop(321,256,158,14)
    if sum(min(p)>190 for p in trade.getdata())>1500 and text(crop(340,256,120,14),4,5)=='DECLINE TRADE' and text(crop(340,239,120,14),4,5)=='ACCEPT TRADE':
        return 'trade'
    rows=[y for y in range(148,239) if min(im.getpixel((201,y)))>195 and min(im.getpixel((363,y)))>195]
    if 12<=len(rows)<=19 and rows[-1]-rows[0]<=19:
        y=round(sum(rows)/len(rows))
        action=text(crop(320,y,160,14))
        options={'EDIT LINES MANUALLY':'lineup','HEAD COACH REPLACES PLAYER':'coach','BEST LINES':'best'}
        if action in options and any(text(crop(271,h,258,16))=='ROSTER MANAGEMENT' for h in [114,118,122,126,110]):
            return options[action]
    for y,word,status in [(168,'CREATE NEW FILE','create'),(200,'CANCEL','cancel'),(187,'OK','saved'),(218,'DECLINE','decline')]:
        if status in ('cancel','create','saved') and sum(min(p)>190 for p in crop(328,y-8,144,14).getdata())>1450:y-=8
        line=crop(328,y,144,14)
        if sum(min(p)>190 for p in line.getdata())<1200:continue
        if text(line)!=word:continue
        if status=='saved' and text(crop(315,y-41,170,14))!='GAME SAVED':continue
        if status in ('cancel','create') and not any(text(crop(355,h,90,16))=='SAVE' for h in [134,126]):continue
        if status=='decline' and 'WAIVERS' not in text(crop(181,156,439,16)):continue
        return status
    for y,word,status in [(110,'SAVE FILE','save'),(62,'ACTIVITY FEED','league'),(86,'ADVANCE DAY','hub'),(74,'ADVANCE DAY','hub'),(62,'SIM TO NEXT GAME','top'),(62,'PLAY NEXT GAME','play')]:
        row=crop(137,y,120,16)
        if selected_row(row) and text(row)==word:return status
    return 'unknown'

if __name__=='__main__':
    print(classify(Image.open(sys.argv[1])))
