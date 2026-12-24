from types import SimpleNamespace
import pytest
import slot_write as sw

@pytest.fixture
def save(tmp_path,monkeypatch):
    slot=tmp_path/'active/BeAGM2'
    source=tmp_path/'export/BeAGM2'
    for directory,version in [(slot,'old'),(source,'new')]:
        (directory/'sce_sys').mkdir(parents=True)
        (directory/'NAME').write_text('BeAGM2')
        (directory/'sce_sys/param.bin').write_bytes(b'custom')
        for key in ('DATA','INDEX'):(directory/key).write_text(version)
    def parse(directory):
        data=(directory/'DATA').read_text()
        if data!=(directory/'INDEX').read_text():raise ValueError('Pair mismatch')
        return SimpleNamespace(version=data)
    monkeypatch.setattr(sw,'read',parse)
    monkeypatch.setattr(sw,'idle',lambda:None)
    return slot,source,'old','new',tmp_path/'backups'

def test_restore(save):
    slot,_,a,b,root=save
    before=sw.digest(slot)
    result=sw.replace(*save)
    assert sw.read(slot).version==b
    sw.replace(slot,root/result['backup']/slot.name,b,a,root)
    assert before==sw.digest(slot)

@pytest.mark.parametrize('case',['stale','bad','metadata','locked','post','race'])
def test_reject(save,case,monkeypatch):
    slot,source,*_=save
    if case=='stale':
        for key in ['DATA','INDEX']:(slot/key).write_text('external')
    if case=='bad':(source/'INDEX').write_text('wrong')
    if case=='metadata':(slot/'NAME').write_text('BeAGM1')
    if case=='locked':monkeypatch.setattr(sw,'unlocked',lambda s:sw.check(False,'locked'))
    if case=='post':
        parse=sw.read
        def check(s):
            result=parse(s)
            if s==slot and result.version=='new':raise ValueError('Bad install')
            return result
        monkeypatch.setattr(sw,'read',check)
    if case=='race':
        def change():
            if (save[-1]).exists() and list(save[-1].glob('*/backup.json')):(slot/'external').touch()
        monkeypatch.setattr(sw,'idle',change)
    before=sw.digest(slot)
    with pytest.raises(ValueError):sw.replace(*save)
    if case=='race':
        assert (slot/'external').exists()
        (slot/'external').unlink()
    assert sw.digest(slot)==before

def test_interrupted_directory_swap(save):
    import json
    slot,_,_,_,root=save
    root.mkdir()
    stamp='20261221-123456-123456abcd'
    job=root/stamp
    job.mkdir()
    journal=dict(slot=slot.name,original='old',manifest=sw.digest(slot),path=str(slot.resolve()))
    (job/'backup.json').write_text(json.dumps(journal))
    prior=slot.parent/('.blue-'+stamp)/'prior'/slot.name
    prior.parent.mkdir(parents=True)
    slot.rename(prior)
    assert sw.recover(slot.parent,root)==[slot.name]
    assert sw.digest(slot)==journal['manifest']
    assert sw.recover(slot.parent,root)==[]

@pytest.mark.parametrize("name", ["Faceoff.exe", "KYTY_EMULATOR.EXE", ""])
def test_idle_blocks_game_or_empty_listing(monkeypatch, name):
    monkeypatch.setenv("SystemRoot", "C:/Windows")
    monkeypatch.setattr(sw.subprocess, "CREATE_NO_WINDOW", 0, raising=False)
    monkeypatch.setattr(sw.subprocess, "check_output", lambda *a, **kw: f'"{name}","1"'.encode())
    with pytest.raises(ValueError, match="Close Faceoff"):
        sw.idle()

@pytest.mark.parametrize('case',['complete','later_save','metadata','backup','legacy','other_path'])
def test_crash_after_second_rename(save,monkeypatch,case):
    import json
    slot,_,_,_,root=save
    touch=sw.Path.touch
    def crash(path,*args,**kwargs):
        if path.name=='verified':raise OSError('interrupted')
        return touch(path,*args,**kwargs)
    with monkeypatch.context() as patch:
        patch.setattr(sw.Path,'touch',crash)
        with pytest.raises(OSError,match='interrupted'):
            sw.replace(*save)
    journal,=root.glob('*/backup.json')
    job=journal.parent
    audit=json.loads(journal.read_text())
    if case=='later_save':
        for key in ('DATA','INDEX'):(slot/key).write_text('later')
    if case=='metadata':(slot/'sce_sys/param.bin').write_bytes(b'changed')
    if case=='backup':(job/slot.name/'INDEX').write_text('changed')
    if case=='legacy':audit.pop('installed')
    if case=='other_path':audit['path']='another installation'
    journal.write_text(json.dumps(audit))
    before=sw.digest(slot)
    assert list(sw.jobs(root,slot.name))==[]
    for _ in range(2):
        assert sw.recover(slot.parent,root)==[]
        assert sw.digest(slot)==before
        assert list(sw.jobs(root,slot.name))==([job.name] if case=='complete' else [])
