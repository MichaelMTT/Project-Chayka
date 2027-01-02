// Second geometry experiment. Replace the fixed rink-x plane with nearest approach
// along relative motion. The keeper's displacement is subtracted once per tick.
export function approach(s) {
  function swap(key, next) {
    if (s.split(key).length !== 2) throw Error(key);
    s = s.replace(key, () => next);
  }
  swap("screened?: boolean;", "previous?: XY; screened?: boolean;");
  swap(
    "screened: outcome===",
    "previous: keeper ? {x:keeper.x,y:keeper.y} : undefined, screened: outcome===",
  );
  swap(
    ': rng()<wide ? "missed" : "pending";',
    ': from.x*d>=NET || rng()<wide ? "missed" : "pending";',
  );
  swap(
    s.slice(s.indexOf("    const dx=a.to.x-a.from.x;"), s.indexOf("    const key=z<1.15")),
    `
    const dx=a.to.x-a.from.x,dy=a.to.y-a.from.y,n=a.end-a.start;
    const step=a.previous ? this.tick-1-a.start : 0;
    const prev=a.previous??g;
    const vx=dx-(g.x-prev.x)*n,vy=dy-(g.y-prev.y)*n;
    const rx=a.from.x+dx*step/n-prev.x,ry=a.from.y+dy*step/n-prev.y;
    const speed2=vx*vx+vy*vy;
    const raw=speed2 ? -(rx*vx+ry*vy)/speed2:0;
    const u=clamp(step/n+Math.max(0,raw),0,a.previous?(step+1)/n:1);
    const alpha=clamp(n*u-step,0,1);
    const gx=prev.x+alpha*(g.x-prev.x),gy=prev.y+alpha*(g.y-prev.y);
    const x=a.from.x+u*dx,y=a.from.y+u*dy;
    const z=sine(u*Math.PI*.8)*a.rise;
    const side=dy*(x-gx)-dx*(y-gy);
    const separation=Math.hypot(x-gx,y-gy);
`,
  );
  swap("u>=0 && u<=1 && Math.abs(side)<=reach", "separation<=reach");
  swap("return {saved,key,u,y,z,reach};", "return {saved,key,u,x,y,z,reach,separation};");
  swap(
    "if(hit.u>u && this.tick<a.end)return;",
    "if(!hit.saved && this.tick<a.end){a.previous={x:a.keeper!.x,y:a.keeper!.y};return;}",
  );
  swap("a.to={x:a.keeper!.x,y:hit.y};", "a.to={x:hit.x,y:hit.y};");
  // With time to pick a corner, use the full legal width. A deflection or
  // rushed reception retains the original centre-weighted aim.
  swap("5.7*(.72+.28*rng())", '5.7*(type==="One-timer"||type==="Tip" ? .72+.28*rng() : 1)');
  // Read the lateral pass for one tick. No knowledge of future shot or receiver.
  swap(
    "const dx = (puck.x - netX) * d," +
      String.fromCharCode(10) +
      "      dist = length(dx, puck.y) || 1;",
    `
    const lead=f?.kind==="pass" ? .1 : 0;
    const readY=puck.y+puck.vy*lead;
    const dx=(puck.x+puck.vx*lead-netX)*d, dist=length(dx,readY)||1;`,
  );
  swap("clamp((puck.y * out) / dist*(.96", "clamp((readY * out) / dist*(.96");
  // A set keeper can reach without sliding the entire body to the target.
  swap(
    "clamp(f.from.y+u*(f.to.y-f.from.y),-3.2,3.2)",
    "clamp(g.y+.4*(f.from.y+u*(f.to.y-f.from.y)-g.y),-3.2,3.2)",
  );
  // Arm extension above the stance reduces horizontal span. Keep the pad envelope.
  swap("Math.max(0,z-2.2)*.12", "Math.max(0,z-1.15)*.23");
  // Account for the previous conditional miss denominator using distance and
  // angle alone. No conversion roll, personnel effects or tape xG.
  swap(
    'rng()<wide ? "missed"',
    'rng()<wide*(1-goalChance({distance:view.distance,angle:view.angle})) ? "missed"',
  );
  return s;
}
