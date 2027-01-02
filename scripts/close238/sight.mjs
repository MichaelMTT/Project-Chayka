// Lab only. No changes to recorded stock games or puck physics.
export function sight(source, budget = false) {
  const swap = (from, to) => {
    if (source.split(from).length !== 2) throw Error("Sight anchor " + from);
    source = source.replace(from, () => to);
  };
  swap(
    "cover?: number; seconds?: number;",
    "cover?: number; sight?: {cover:number; distance:number; cue?: {at:number; x:number;y:number;vx:number;vy:number; cover:number}}; seconds?: number;",
  );
  swap(
    "  private delay(a: Attempt,g: Skater){",
    `
  // The puck and its velocity are observable only with a clear sightline.
  private observe238(a:Attempt,g:Skater) {
    if(a.sight?.cue)return;
    let cover=0;
    for(const t of this.teams)for(const q of t.ice){
      if(q===a.by||q===g)continue;
      const [r,u]=lane(q,this.puck,g);
      if(u>0 && u<1)cover=Math.max(cover,clamp((3-r)/2,0,1));
    }
    const sight=a.sight??={cover,distance:gap(a.from,g)};
    if(cover<1){
      const {x,y,vx,vy}=this.puck;
      sight.cue={at:(this.tick-a.start)/TICKS,x,y,vx,vy,cover};
    }
  }
  private delay(a: Attempt,g: Skater){
    if(a.sight){
     const cue=a.sight.cue;
     return cue?cue.at+(.08+.09*cue.cover)*(1-.4*this.labDelta(g,"tracking")):Infinity;
    }`,
  );
  swap(
    "this.puck.vy = ((to.y - from.y) / ticks) * TICKS;",
    `this.puck.vy = ((to.y - from.y) / ticks) * TICKS;
    if(keeper&&!blocker)this.observe238(this.flight as Attempt,keeper);`,
  );
  swap(
    '    if(a.outcome==="pending"){',
    `    if(a.keeper&&!a.blocker)this.observe238(a,a.keeper);
    if(a.outcome==="pending"){`,
  );
  swap("const hidden=known ? a.cover", "const hidden=known ? a.sight?.cover ?? a.cover");
  swap(
    "const ready=Math.hypot(dx,dy)*u/98",
    "const ready=(a.sight?.distance??Math.hypot(dx,dy)*u)/98",
  );
  if (budget) {
    swap(
      "const block=1-clamp(ready*9,0,1);",
      `
    const available=a.sight ? Math.max(0,time-this.delay(a,g)) : Infinity;
    const block=1-clamp(Math.min(ready,available)*9,0,1);`,
    );
    swap(
      "*9)-wrong);",
      "*9)-Math.max(0,wrong-(a.sight?Math.min(.31*wrong,Math.max(0,available*9-1)):0)));",
    );
  }
  const start = source.indexOf("      const u=clamp((g.x-f.from.x)"),
    end = source.indexOf("\n    }", start);
  if (start < 0 || end < 0) throw Error("Sight steering anchor");
  return (
    source.slice(0, start) +
    `      const cue=f.sight?.cue;
      if(!cue||!cue.vx)return;
      const offset=cue.y+Math.max(0,(g.x-cue.x)/cue.vx)*cue.vy-g.y;
      return this.go(g,netX+d*3,clamp(g.y+.4*clamp((Math.abs(offset)-1.85)/1.5,0,1)*offset,-3.2,3.2),1);` +
    source.slice(end)
  );
}
