"""Capture only the test emulator client area, never the entire desktop."""
import ctypes as c,sys
from ctypes import wintypes as w
from PIL import Image
u,g=c.windll.user32,c.windll.gdi32
u.SetProcessDPIAware()
hwnd=int(sys.argv[1])
pid=w.DWORD()
u.GetWindowThreadProcessId(hwnd,c.byref(pid))
if pid.value!=int(sys.argv[2]):raise RuntimeError('Wrong trial window')
rect=w.RECT()
u.GetClientRect(hwnd,c.byref(rect))
width,height=rect.right,rect.bottom
dc=u.GetDC(hwnd)
mem=g.CreateCompatibleDC(dc)
bmp=g.CreateCompatibleBitmap(dc,width,height)
old=g.SelectObject(mem,bmp)
try:
    if not u.PrintWindow(hwnd,mem,3):raise RuntimeError('Cannot capture trial window')
    buf=c.create_string_buffer(width*height*4)
    g.GetBitmapBits(bmp,len(buf),buf)
    image=Image.frombytes('RGB',(width,height),buf,'raw','BGRX')
    image.thumbnail((800,450))
    image.save(sys.argv[3],quality=90)
finally:
    g.SelectObject(mem,old)
    g.DeleteObject(bmp)
    g.DeleteDC(mem)
    u.ReleaseDC(hwnd,dc)
if len(sys.argv)>4 and sys.argv[4]=="advance":
    import subprocess
    if image.width<image.height*1.76:
        raise RuntimeError("Unsupported screen size")
    left=round((image.width-image.height*16/9)/2)
    import io
    def selected(top):
        scale=image.height/318
        crop=image.crop((left+round(21*scale),round(top*scale),left+round(138*scale),round((top+16)*scale))).resize((117,16))
        red=sum(r>120 and r>g*2 and r>b*1.5 for r,g,b in crop.getdata())
        bright=sum(min(pixel)>190 for pixel in crop.getdata())
        if red<900 or bright<100:
            return False
        buf=io.BytesIO()
        crop.resize((702,96)).save(buf,"PNG")
        action=subprocess.check_output(["tesseract","stdin","stdout","--psm","7"],input=buf.getvalue()).decode().strip()
        return action=="ADVANCE DAY"
    if not any(selected(y) for y in [78,66]):
        raise RuntimeError("Advance Day not highlighted. No input sent.")
