"""Commit a verified export to its exact source. No slot renaming."""
import hashlib,json,os,re,secrets,shutil,subprocess
from datetime import datetime,timezone
from pathlib import Path
from adapter import read

def check(test,msg):
    if not test:raise ValueError(msg)

def safe_tree(slot):
    for file in [slot,*slot.rglob('*')]:
        check(not file.is_symlink() and not getattr(file,'is_junction',lambda:False)(),'Linked save data refused.')
    check((slot/'NAME').read_bytes().rstrip(b'\0')==slot.name.encode() and (slot/'sce_sys/param.bin').is_file(),'Missing metadata or wrong slot name.')

def digest(slot):
    return {str(f.relative_to(slot)):hashlib.sha256(f.read_bytes()).hexdigest() for f in slot.rglob('*') if f.is_file()}

def idle():
    import ctypes
    from ctypes import wintypes
    exe=Path(os.environ['SystemRoot'])/'System32/tasklist.exe'
    listing=subprocess.check_output([str(exe),'/FO','CSV','/NH'],timeout=8,creationflags=subprocess.CREATE_NO_WINDOW)
    check(b'.exe' in listing.lower() and b'kyty_emulator' not in listing.lower(),'Close Faceoff and all trial games before writing.')

def unlocked(slot):
    import ctypes
    from ctypes import wintypes
    create=ctypes.WinDLL('kernel32').CreateFileW
    create.restype=wintypes.HANDLE
    create.argtypes=[wintypes.LPCWSTR,wintypes.DWORD,wintypes.DWORD,wintypes.LPVOID,wintypes.DWORD,wintypes.DWORD,wintypes.HANDLE]
    for name in ('DATA','INDEX'):
        handle=create(str(slot/name),0xC0000000,0,None,3,0,None)
        check(handle!=ctypes.c_void_p(-1).value,'Save is locked. Close the game and retry.')
        ctypes.windll.kernel32.CloseHandle(wintypes.HANDLE(handle))

def replace(slot,source,expected,output,root):
    import msvcrt
    check(re.fullmatch('BeAGM(?:[0-9]|10|11)',slot.name),'Only manual saves can be replaced.')
    check(slot.name==source.name and expected!=output,'Wrong slot or unchanged save.')
    root.mkdir(parents=True,exist_ok=True)
    # File locks are released by Windows even if the service terminates.
    with (root/'write.lock').open('a+b') as lock:
        lock.seek(0)
        msvcrt.locking(lock.fileno(),msvcrt.LK_NBLCK,1)
        idle()
        safe_tree(slot)
        unlocked(slot)
        before=digest(slot)
        check(read(slot).version==expected,'Active save changed. Reopen it before applying edits.')
        stamp=datetime.now(timezone.utc).strftime('%Y%m%d-%H%M%S-')+secrets.token_hex(5)
        job=root/stamp
        backup=job/slot.name
        shutil.copytree(slot,backup)
        check(digest(backup)==before and read(backup).version==expected,'Backup verification failed.')
        stage=slot.parent/('.blue-'+stamp)
        candidate=stage/'next'/slot.name
        old=stage/'prior'/slot.name
        old.parent.mkdir(parents=True)
        shutil.copytree(backup,candidate)
        for key in ('DATA','INDEX'):
            check(not (source/key).is_symlink(),'Linked export refused.')
            shutil.copyfile(source/key,candidate/key)
        after=digest(candidate)
        check(read(candidate).version==output,'Modified save verification failed.')
        audit=dict(original=expected,output=output,slot=slot.name,manifest=before)
        (job/'backup.json').write_text(json.dumps(audit),encoding='utf8')
        idle()
        unlocked(slot)
        check(digest(slot)==before,'Active save changed during verification.')
        slot.rename(old)
        try:
            check(digest(old)==before,'Concurrent game write detected.')
            candidate.rename(slot)
            try:
                check(read(slot).version==output and digest(slot)==after,'Installed save verification failed.')
            except BaseException:
                slot.rename(candidate)
                raise
        except BaseException:
            if not slot.exists():old.rename(slot)
            raise
        (job/'verified').touch()
        shutil.rmtree(stage,ignore_errors=True)
        return dict(backup=stamp,version=output)

def jobs(root,slot):
    for job in sorted(root.glob('*'),reverse=True):
        if (job/'verified').is_file() and (job/slot).is_dir():
            yield job.name

