// The keeper's shape, in feet and seconds. Replaces the single sideways reach of reach.3.
// Everything that decides a save is in this text, so it is part of the version hash.
export const chosen = { speed: 8, stretch: 0.92, error: 14 };
export function patchForm(s, { speed, stretch, error } = chosen) {
  const swap = (a, b, n = 1) => {
    if (s.split(a).length !== n + 1) throw Error("Form anchor " + a);
    s = s.replaceAll(a, () => b);
  };
  // Height at the goal line: along the ice and pads, or above them up to the bar.
  swap(
    'rise: type === "Slap shot" || rng() < 0.5 ? 3.2 : 0.8,',
    "rise: rng() < 0.5 ? 0.1 + rng() : 1.1 + rng() * 2.8,",
  );
  swap("const z=sine(u*Math.PI*.8)*a.rise;", "const z=u*a.rise;");
  swap(
    "this.puck.z = sine(Math.min(1, u) * Math.PI * 0.8) * a.rise;",
    "this.puck.z = Math.min(1, u) * a.rise;",
  );
  swap('const key=z<1.15?"lowCoverage"', 'const key=z<1.1?"lowCoverage"');
  const from = s.indexOf("    const usable=clamp((a.end-a.start)*u/TICKS"),
    to = s.indexOf("    return {saved,key,u,x,y,z,reach,separation};");
  if (from < 0 || to < from) throw Error("Form anchor contact");
  s =
    s.slice(0, from) +
    `    const usable=Math.max(0,(a.end-a.start)*u/TICKS-(known?this.delay(a,g):.08));
    const move=Math.min(${stretch},usable*${speed});
    const grade=known ? this.labDelta(g,key)*.30 : 0;
    // Distance from the limb at rest, and how far it can get.
    let gap=separation, reach=1.85+move+grade;
    const block=Math.hypot(NET-Math.abs(a.from.x),a.from.y)<.15*98;
    if(block){
      // No time to react: knees down, pads closed, arms in. Nothing moves.
      const wide=key==="lowCoverage"?2.6:z<=2.6?1.9:z<=3.3?1.35:0;
      reach=wide?wide+grade:-1;
    } else if(key==="lowCoverage"){
      // Five-hole: half the space between the pads less half a puck.
      if(separation<.3-move-grade){gap=.3-separation;reach=move+grade;}
    } else if(separation<=.85 && z<=3.3){ gap=0; reach=1; }
    else {
      gap=Math.hypot(separation-1.35,z-2);
      reach=.6+move+grade;
    }
    const saved=gap<=reach;
` +
    s
      .slice(to)
      .replace(
        "return {saved,key,u,x,y,z,reach,separation};",
        "return {saved,key,u,x,y,z,reach,separation:gap};",
      );
  // A shooter who has the puck settled aims at the biggest opening he sees.
  // known=false keeps the keeper's grades out of that.
  swap("private plane(a: Attempt,g: Skater){", "private plane(a: Attempt,g: Skater,known=true){");
  swap(
    "    const speed =\n      type === ",
    `    let rise: number | undefined;
    if (outcome==="pending" && type!=="One-timer" && type!=="Tip" && !rebound) {
      const g=keeper!, far=Math.hypot(goal.x-from.x,from.y), toward=(goal.x-from.x)/(g.x-from.x||1);
      const between=toward>0 ? clamp(from.y+(g.y-from.y)*toward,-2.6,2.6) : 0;
      let most=-Infinity, spot={y:0,z:2};
      for (const s of [{y:-2.5,z:.3},{y:2.5,z:.3},{y:-2.5,z:3.5},{y:2.5,z:3.5},{y:between,z:.2}]) {
        const h=this.plane({from,to:{x:goal.x,y:s.y},rise:s.z,start:0,end:Math.max(1,Math.round(far/9.8))} as Attempt,g,false);
        if (h.separation-h.reach>most) { most=h.separation-h.reach; spot=s; }
      }
      const sd=far*${Math.tan((error * Math.PI) / 180).toFixed(6)}*(1+press);
      // Misses are drawn above, so only errors that stay inside the net count here.
      for (let n=0;n<40;n++) {
        // Three draws are near enough to normal, and the same on every machine.
        const y=spot.y+(rng()+rng()+rng()-1.5)*2*sd, z=spot.z+(rng()+rng()+rng()-1.5)*2*sd;
        if (Math.abs(y)<=2.85 && z>=.1 && z<=3.9) { to.y=y; rise=z; break; }
      }
    }
    const speed =
      type === `,
  );
  swap("rise: rng() < 0.5 ?", "rise: rise !== undefined ? rise : rng() < 0.5 ?");
  return s;
}
