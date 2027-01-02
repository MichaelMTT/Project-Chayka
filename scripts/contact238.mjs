// Isolated from reach. A single input each to carrier retention and crease
// displacement. No puck-race contest, tip roll or overall bonuses from either.
export function contact(s, tipLane = false) {
  function swap(a, b) {
    if (s.split(a).length !== 2) throw Error(a);
    s = s.replace(a, () => b);
  }
  swap(' + 0.005 * this.labDelta(screen,"netFront")', "");
  const start = s.indexOf("      const screen = t.ice.find(");
  const end = s.indexOf("      if (screen &&", start);
  if (start < 0 || end < start) throw Error("tip site");
  if (tipLane) {
    // Preserve the old trial schedule when a nearby teammate cannot reach
    // the lane. Only a previously successful tip can change the sequence.
    swap(
      s.slice(start, end),
      s.slice(start, end).replace("const screen =", "const nearby =") +
        "      const roll=nearby?rng():1;\n      const screen=nearby && this.tipCandidate(t,p,d);\n",
    );
    swap("if (screen && rng() <", "if (screen && roll <");
  }
  swap(
    "  private shoot(p: Skater,",
    `
  private tipCandidate(t:Team,p:Skater,d:number){
    let best:Skater|undefined,bestGap=REACH;
    for(const q of t.ice){
      if(q===p||q.goalie||q.down>this.tick||q.x*d>=88||netView(q,d).distance>=14)continue;
      const [r,u]=lane(q,this.puck,{x:d*NET,y:0});
      if(u<=0||u>=1||r>bestGap)continue;
      if(r===bestGap&&best&&best.id<q.id)continue;
      best=q;bestGap=r;
    }
    return best;
  }
  private insideShare(p:Skater,q:Skater){
    if(p.i===q.i||p.goalie||q.goalie||this.phase!=="play"||this.clock<0||
       p.down>this.tick||q.down>this.tick||!this.holder||this.holder===p||this.holder===q)return 0;
    const i=this.holder.i,a=p.i===i?p:q,d=this.dir(i);
    if(a.x*d>=88||netView(a,d).distance>=14||this.holder.x*d<25)return 0;
    return (a===p?1:-1)*.25*this.labDelta(a,"netFront");
  }
  private shoot(p: Skater,`,
  );
  swap(
    `        p.x -= dx * shove;
        p.y -= dy * shove;
        q.x += dx * shove;
        q.y += dy * shove;`,
    `        const share=this.insideShare(p,q);
        p.x -= dx * shove*(1-share);
        p.y -= dy * shove*(1-share);
        q.x += dx * shove*(1+share);
        q.y += dy * shove*(1+share);`,
  );
  const wall = s.indexOf("      const closeWall = wall &&");
  if (wall < 0) throw Error("missing wall");
  swap(s.slice(wall, s.indexOf("      const s = (p: Skater)", wall)), "");
  swap('        const delta = closeWall ? this.labDelta(p, "strength") : 0;\n', "");
  swap("(delta ? Math.max(1, physical + 8 * delta) : physical)", "physical");
  swap(
    'q.r("physical") + q.a("hitter") - p.r("puck") - p.a("edges")',
    'q.r("physical") + q.a("hitter") - p.r("puck") - p.a("edges") - 8*this.labDelta(p,"strength")',
  );
  return s;
}
