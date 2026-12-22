"""Positional comparisons. Row movement can look like field edits."""
from simlab import *

def snapshot(slot, out):
    manifest = tree(slot)
    doc = adapter.NHL27Document(slot/"DATA")
    club, overview = adapter.overview(doc)
    if not overview.simulationDate or not overview.season.games:
        raise ValueError("Unmapped calendar")
    out.mkdir()
    games = {str((g.day.isoformat(),*g.teams)):g.result.model_dump()
             for g in overview.season.games if g.result}
    state = dict(files=manifest,club=club,date=str(overview.simulationDate),
                 games=games,seed=None,frames=[],roles=doc.frame_roles)
    for i,f in enumerate(doc.inner):
        raw = f.decoded
        (out/str(i)).write_bytes(raw)
        db = raw.startswith(b'DB\0\x08')
        if db:
            adapter.check_header_crcs(raw)
            adapter.check_data_crcs(raw)
        state["frames"].append(dict(size=len(raw),sha=digest(raw),db=db))
    if manifest != tree(slot):
        raise ValueError("Slot changed")
    save(out/"state.json",state)
    return state

def diff(a,b):
    changed = {}
    for i,(x,y) in enumerate(zip_longest(a["frames"],b["frames"])):
        if x==y:
            continue
        if not x or not y:
            changed[i]="frame added or removed"
            continue
        left,right = [(p/str(i)).read_bytes() for p in (a["path"],b["path"])]
        entry = changed[i] = dict(lengthDelta=len(right)-len(left))
        if not x["db"] or not y["db"]:
            entry["opaque"]=True
            entry["firstOffsets"]=[]
            for j,(l,r) in enumerate(zip_longest(left,right)):
                if l!=r:
                    entry["firstOffsets"].append(j)
                    if len(entry["firstOffsets"])==20:
                        break
            continue
        old,new = tables(left),tables(right)
        changes = entry["tables"] = {}
        for k in sorted(old.keys()|new.keys()):
            u,v=old.get(k),new.get(k)
            if not u or not v or u.fields!=v.fields or u.row_size!=v.row_size:
                changes[k]="missing or schema changed"
                continue
            if u.data==v.data:
                continue
            fields={}
            rows=[]
            for j in range(max(u.row_count,v.row_count)):
                if j>=min(u.row_count,v.row_count):
                    rows.append([j,"added" if j>=u.row_count else "removed"])
                    continue
                mask=int.from_bytes(u.row(j),"little") ^ int.from_bytes(v.row(j),"little")
                if not mask:
                    continue
                rows.append([j,hex(mask)])
                for name,f in u.fields.items():
                    if (mask>>f.bit)&((1<<f.width)-1):
                        fields[name]=fields.get(name,0)+1
            changes[k]=dict(count=[u.row_count,v.row_count],fields=fields,rows=rows,
                            rawOnly=not rows)
    return changed

def run(slots):
    root=ROOT/"trials"
    root.mkdir(exist_ok=True)
    job=Path(tempfile.mkdtemp(dir=root,prefix="comparison-"))
    print(job,flush=True)
    base=None
    totals=[]
    seen=set()
    with (job/"summary.csv").open("w",newline="") as stream:
        writer=csv.writer(stream)
        writer.writerow(["case","date","games","goals","analysis_seconds"])
        for i,slot in enumerate(slots):
            start=time.perf_counter()
            out=job/str(i)
            try:
                state=snapshot(slot,out)
                state["path"]=out
                if i==0:
                    base=state
                    print(state["date"],len(state["games"]),state["roles"],flush=True)
                    continue
                if not base or state["club"]!=base["club"] or not base["games"].items()<=state["games"].items():
                    raise ValueError("Incompatible history")
                games={k:v for k,v in state["games"].items() if k not in base["games"]}
                changes=diff(base,state)
                save(out/"changes.json",dict(games=games,frames=changes))
                goals=sum(g["home"]+g["away"] for g in games.values())
                writer.writerow([i,state["date"],len(games),goals,time.perf_counter()-start])
                print(i,state["date"],len(games),goals,list(changes),flush=True)
                fingerprint=tuple(f["sha"] for f in state["frames"])
                if games and fingerprint not in seen:
                    totals.append(goals/len(games))
                    seen.add(fingerprint)
            except Exception:
                (job/f"error-{i}.txt").write_text(traceback.format_exc())
                traceback.print_exc()
                if i==0:
                    raise
    if totals:
        save(job/"descriptive.json",dict(n=len(totals),mean=statistics.mean(totals),
             median=statistics.median(totals),sd=statistics.stdev(totals) if len(totals)>1 else None))
    if list(job.glob("error-*")):
        raise SystemExit(1)

if __name__=="__main__":
    run([Path(s) for s in sys.argv[1:]])
