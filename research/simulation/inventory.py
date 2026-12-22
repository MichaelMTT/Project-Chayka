"""Generate a local manifest without bundling content or machine paths."""
from simlab import ROOT, digest, save, Path, tempfile, sys, json
import subprocess, struct, re

def module(p):
    data=p.read_bytes()
    result={"sha256":digest(data)}
    if data[:2]==b"MZ":
        start=int.from_bytes(data[60:64],"little")
        result.update(format="PE",machine=hex(struct.unpack_from("<H",data,start+4)[0]))
        for name,i in [("export",0),("import",1)]:
            result[name+"DirectorySize"]=struct.unpack_from("<I",data,start+140+8*i)[0]
        result["dllStrings"]=sorted(set(x.decode() for x in re.findall(rb"[\w.-]{2,64}\.dll\x00",data,re.I)))
    else:
        start=data.find(b"\x7fELF",0,8192)
        if start>=0:
            result.update(format="embedded ELF",machine=hex(struct.unpack_from("<H",data,start+18)[0]),
                          sections=struct.unpack_from("<H",data,start+60)[0])
        result["leads"]=sorted(set(x.decode() for x in re.findall(
            rb"[a-zA-Z0-9_:/.-]*(?:SimEngine|SIM_SHOT|SIM_SHOOTING|SimGamesKernel|Sim_ShotGeneration)[a-zA-Z0-9_:/.-]*",data,re.I)))
    return result

def inventory(host):
    game=Path((host/"game_path.txt").read_text(encoding="utf-8-sig").strip())
    meta=json.loads((game/"sce_sys/param.json").read_text(encoding="utf-8-sig"))
    result=dict(version=meta["contentVersion"],title=meta["titleId"],files={})
    for group,root in [("game",game),("host",host),("adjacent",game.parent/meta["titleId"])]:
        for f in root.rglob("*"):
            rel=f.relative_to(root)
            if group=="host" and len(rel.parts)>1 and rel.parts[0]!="builds":
                continue
            if not f.is_file():
                continue
            entry=dict(size=f.stat().st_size)
            if f.suffix.lower() in (".dll",".exe",".prx",".sprx") or f.name=="eboot.bin":
                entry.update(module(f))
            result["files"][group+"/"+rel.as_posix()]=entry
    result["blueLine"]={p:digest((ROOT/p).read_bytes()) for p in subprocess.check_output(
        ["git","ls-files"],cwd=ROOT,text=True).splitlines() if (ROOT/p).is_file()}
    return result

if __name__=="__main__":
    (ROOT/"trials").mkdir(exist_ok=True)
    out=Path(tempfile.mkdtemp(dir=ROOT/"trials",prefix="inventory-"))/"manifest.json"
    save(out,inventory(Path(sys.argv[1])))
    print(out)
