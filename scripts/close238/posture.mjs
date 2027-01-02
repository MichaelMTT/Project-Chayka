// reach.5: reach.4 with a continuous posture, real time, graded screens and a read that can be wrong.
// Feet and seconds. All of it is part of the version hash.
export const chosen = { speed: 9, stretch: 1, error: 30, read: 1.4, down: 5 };
export function patchPosture(s, { speed, stretch, read, down = 0 } = chosen) {
  const swap = (a, b) => {
    if (s.split(a).length !== 2) throw Error("Posture anchor " + a);
    s = s.replace(a, () => b);
  };
  const tan = (deg) => Math.tan((deg * Math.PI) / 180).toFixed(6);
  swap(
    "screened?: boolean;",
    "screened?: boolean; cover?: number; seconds?: number; read?: number;",
  );
  swap("return (a.screened?.17:.08) *", "return (.08+.09*(a.cover ?? (a.screened?1:0))) *");
  const from = s.indexOf("    const usable=Math.max(0,(a.end-a.start)*u/TICKS"),
    end = "    const saved=gap<=reach;\n",
    to = s.indexOf(end);
  if (from < 0 || to < from) throw Error("Posture anchor contact");
  s =
    s.slice(0, from) +
    `    const hidden=known ? a.cover ?? (a.screened?1:0) : 0;
    const time=(a.seconds ?? n/TICKS)*u;
    // The share of a full stretch he will not have time for, at an ordinary 98 ft/s.
    const ready=Math.hypot(dx,dy)*u/98-(.08+.09*hidden);
    const block=1-clamp(ready*${speed / stretch},0,1);
    const grade=known ? this.labDelta(g,key)*.30 : 0;
    // He commits one full stretch before arrival. What he misread then, the limb falls short.
    const wrong=known ? Math.abs(a.read??0)*Math.min(Math.hypot(dx,dy)*u, ${stretch / speed}*Math.hypot(dx,dy)*u/(time||1))*${tan(read)}*(1-.4*this.labDelta(g,"tracking")) : 0;
    const move=Math.max(0,Math.min(${stretch},(time-(known?this.delay(a,g):.08))*${speed})-wrong);
    let gap=separation, reach=1.85+.75*block+move+grade;
    if(key==="lowCoverage"){
      const hole=.3*(1-block)-move-grade;
      if(separation<hole){gap=hole-separation;reach=0;}
    } else if(separation<=.85+.5*block && z<=3.3 || separation<=.45 && z<=4.2){ gap=0; reach=1; }
    else {
      gap=Math.hypot(separation-1.35,z-2);
      reach=.6+move+grade;
    }
` +
    s.slice(to);
  if (down) recover(swap, down, s);
  // How much of the sight line the nearest body covers.
  swap(
    " screened: outcome===",
    `      seconds: gap(from,to)/speed,
      read: outcome==="pending" ? (rng()+rng()+rng()-1.5)*2 : 0,
      cover: outcome==="pending" ? Math.max(0,...[...foe.ice,...t.ice].map(q=>{
        const [r,u]=lane(q,p,to);return q!==p && u>.45 && u<.98 ? clamp((3-r)/2,0,1) : 0;
      })) : 0,
      screened: outcome===`,
  );
  return s;
}

/** Round 2. Going down for a save costs time, the slide fits this shape, and a screen hides the net too. */
function recover(swap, down, source) {
  // The reads trial adds endurance to his grip on this line.
  const tired = "34 + (this.holder && !this.flight ? endurance*5 : 0)",
    grip = source.includes(`this.push(g, 13, ${tired}, lateral`) ? tired : "34";
  swap(
    "  private delay(a: Attempt,g: Skater){",
    `  private fallen?: { keeper: Skater; at: number };
  /** 1 just after a save that left a rebound, 0 when he is up again */
  private low238(g: Skater) {
    const f=this.fallen;
    if (f?.keeper!==g || this.phase!=="play") return 0;
    return clamp(1-(this.tick-f.at)/TICKS/(${down}*(1-.4*this.labDelta(g,"recovery"))),0,1);
  }
  private delay(a: Attempt,g: Skater){`,
  );
  swap(
    "this.labSaveRebound = { keeper: keeper!, until: this.tick + 20 };",
    "this.labSaveRebound = { keeper: keeper!, until: this.tick + 20 };\n    this.fallen = { keeper: keeper!, at: this.tick };",
  );
  swap(
    `this.push(g, 13, ${grip}, lateral`,
    `const up = 1 - .7 * this.low238(g);\n        this.push(g, 13 * up, ${grip === "34" ? grip : `(${grip})`} * up, lateral`,
  );
  swap(
    "    let gap=separation, reach=1.85+.75*block",
    "    const drop=known ? .6*this.low238(g) : 0;\n    let gap=separation, reach=1.85+.75*block",
  );
  swap("z<=3.3 || separation<=.45 && z<=4.2", "z<=3.3-drop || separation<=.45 && z<=4.2-drop");
  swap("-g.y)-2.18)/1.5", "-g.y)-1.85)/1.5");
  swap(
    "*(1+press);",
    `*(1+press)*(1+Math.max(0,...[...foe.ice,...t.ice].map(q=>{
        const [r,u]=lane(q,p,goal);return q!==p && u>.45 && u<.98 ? clamp((3-r)/2,0,1) : 0;
      })));`,
  );
}
