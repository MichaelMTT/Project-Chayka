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
    from sim_screen import classify
    if classify(image)!="hub":
        raise RuntimeError("Advance Day not highlighted. No input sent.")
