// Isolated, opt-in source transform. Constants below are hypotheses in feet and seconds.
// Keep the whole mechanism in the generated text so it participates in the version hash.
export function patchReach(s) {
  function swap(a, b) {
    if (s.split(a).length !== 2) throw Error(a);
    s = s.replace(a, () => b);
  }
  function section(a, b, v) {
    let i = s.indexOf(a),
      j = s.indexOf(b, i);
    if (i < 0 || j < 0) throw Error(a);
    swap(s.slice(i, j), v);
  }
  section("    const odds = keeper", "    let blocker: Skater", "");
  section(
    "    const outcome = blocker",
    "    const post = outcome",
    `
    const outcome = blocker ? "blocked" : !keeper ? (rng()<open?"goal":"missed")
      : rng()<wide ? "missed" : "pending";
`,
  );
  swap(
    'outcome: "goal" | "saved" | "missed" | "blocked";',
    'outcome: "pending" | "goal" | "saved" | "missed" | "blocked";',
  );
  swap("type Attempt = {", "type Attempt = { screened?: boolean;");
  swap(
    'outcome === "saved"\n          ? { x: (keeper!.x + goal.x) / 2, y: clamp(keeper!.y + (rng() - 0.5) * 4, -4, 4) }',
    'outcome === "pending" ? { x:goal.x, y:(rng()-.5)*5.7*(.72+.28*rng()) }',
  );
  swap(
    "      outcome,\n      post,",
    `
      outcome,

      screened: outcome==="pending" && [...foe.ice,...t.ice].some(q=>{
        const [r,u]=lane(q,p,to);return q!==p && u>.45 && u<.98 && r<2;
      }),
      post,`,
  );
  // Arrival at the plane, before the puck can be credited as saved or scored.
  // Treat catch side as mirrored across nets, never derive it from stick hand.
  swap(
    "  private flyShot(a: Attempt) {",
    `
  private delay(a: Attempt,g: Skater){
    return (a.screened?.17:.08) * (1-.4*this.labDelta(g,"tracking"));
  }
  private plane(a: Attempt,g: Skater){
    const dx=a.to.x-a.from.x;
    const u=dx ? (g.x-a.from.x)/dx : -1;
    const y=a.from.y+u*(a.to.y-a.from.y);
    const z=sine(clamp(u,0,1)*Math.PI*.8)*a.rise;
    const side=(y-g.y)*this.dir(g.i);
    const key=z<1.15?"lowCoverage":side>=0?"glove":"blocker";
    const usable=clamp((a.end-a.start)*u/TICKS-this.delay(a,g),0,.19);
    const reach=2.18+usable*1.55+(key==="lowCoverage"?.12:0)
       +this.labDelta(g,key)*.30 - Math.max(0,z-2.2)*.12;
    const saved=u>=0 && u<=1 && Math.abs(side)<=reach;
    return {saved,key,u,y,z,reach};
  }
  private flyShot(a: Attempt) {`,
  );
  swap(
    "    if (this.tick < a.end) return;\n    const rng = this.rng,",
    `
    if(a.outcome==="pending"){
      const hit=this.plane(a,a.keeper!);
      if(hit.u>u && this.tick<a.end)return;

      a.outcome=hit.saved?"saved":"goal";
      if(hit.saved){
        a.to={x:a.keeper!.x,y:hit.y};
        Object.assign(this.puck,{...a.to,z:hit.z});
        a.end=this.tick;
      }
    }
    if (this.tick < a.end) return;
    const rng = this.rng,`,
  );
  section("    const labSaveSide", "    const [, near]", "");
  swap(" + labHold", "");
  swap(' + (!labLow && labSaveSide <= -1.25 ? this.labDelta(keeper!, "blocker") * 6 : 0)', "");
  s = s.replaceAll('keeper!.r("goaltending")', "75");
  section(
    '    if (f?.kind === "shot" && f.by.i !== t.i && !f.blocker)',
    "    const dx = (puck.x - netX)",
    `
    if (f?.kind==="shot" && f.by.i!==t.i && !f.blocker) {
      if((this.tick-f.start)/TICKS<this.delay(f,g))return;
      const u=clamp((g.x-f.from.x)/(f.to.x-f.from.x||1),0,1);
      return this.go(g,netX+d*3,clamp(f.from.y+u*(f.to.y-f.from.y),-3.2,3.2),1);
    }
`,
  );
  swap(' + this.labDelta(g, "positioning") * 0.5', "");
  swap(
    "clamp((puck.y * out) / dist, -3.4, 3.4)",
    'clamp((puck.y * out) / dist*(.96+.06*this.labDelta(g,"positioning")), -3.4, 3.4)',
  );
  section(
    "        const shot = this.flight;\n        const tracking =",
    "        const recovery =",
    "",
  );
  swap("34 + tracking * 4", "34");
  return s;
}
