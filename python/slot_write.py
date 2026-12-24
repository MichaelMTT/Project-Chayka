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
    names={line.split(b',',1)[0].strip(b'"').lower() for line in listing.splitlines()}
    check(any(n.endswith(b'.exe') for n in names) and not names.intersection({b'faceoff.exe',b'kyty_emulator.exe'}),'Close Faceoff and all trial games before writing.')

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
        audit=dict(path=str(slot.resolve()),original=expected,output=output,slot=slot.name,manifest=before,installed=after)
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


def recover(container,root):
    """Restore missing slots or verify a completed swap without replacing a live slot."""
    import msvcrt
    if not root.exists():return []
    recovered=[]
    with (root/'write.lock').open('a+b') as lock:
        lock.seek(0)
        msvcrt.locking(lock.fileno(),msvcrt.LK_NBLCK,1)
        for stage in container.glob('.blue-*'):
            stamp=stage.name[6:]
            if not re.fullmatch(r'\d{8}-\d{6}-[a-f0-9]{10}',stamp):continue
            job=root/stamp
            if not (job/'backup.json').is_file() or (job/'verified').exists():continue
            audit=json.loads((job/'backup.json').read_text(encoding='utf8'))
            name=audit['slot']
            if not re.fullmatch(r'BeAGM(?:[0-9]|10|11)',name):continue
            slot=container/name
            prior=stage/'prior'/name
            if str(slot.resolve())!=audit.get('path') or not prior.exists():continue
            if slot.exists():
                # A crash after the second rename leaves a valid backup invisible.
                # Never roll back a present slot or mark a later game save as our output.
                if not audit.get('installed') or (stage/'next'/name).exists():continue
                backup=job/name
                if backup.resolve()!=root.resolve()/stamp/name:continue
                safe_tree(slot)
                safe_tree(backup)
                if digest(slot)!=audit['installed'] or digest(backup)!=audit['manifest']:continue
                if read(slot).version!=audit['output'] or read(backup).version!=audit['original']:continue
                (job/'verified').touch(exist_ok=False)
                continue
            check(prior.resolve()==container.resolve()/stage.name/'prior'/name,'Invalid recovery path.')
            safe_tree(prior)
            check(digest(prior)==audit['manifest'] and read(prior).version==audit['original'],'Recovery verification failed.')
            idle()
            prior.rename(slot)
            recovered.append(name)
    return recovered
