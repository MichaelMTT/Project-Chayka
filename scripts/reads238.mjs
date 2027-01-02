// Source transform confined to the explicit QA graph, included in the version hash.
export function reads(s) {
  function swap(a, b) {
    if (s.split(a).length !== 2) throw Error(a);
    s = s.replace(a, () => b);
  }
  swap(' + 0.04 * this.labDelta(q,"offensiveAwareness")', "");
  swap(' + 0.015 * this.labDelta(q,"defensiveAwareness")', "");
  swap(' + (g > 3 ? 0.01 * this.labDelta(q,"gapControl") : 0)', "");
  swap(' + 5 * this.labDelta(p,"passing")', "");
  swap("this.chem(p) * 0.35);", 'this.chem(p) * 0.35) * (1 - .22 * this.labDelta(p,"passing"));');
  swap(' + 5 * this.labDelta(q,"interception")', ' + 12 * this.labDelta(q,"interception")');
  swap(
    "  private think() {",
    `
  // Modify the desired spot, not the accumulated target. The regular
  // smoothing, teammate spacing and skating limits still apply.
  private findSpace(p:Skater,spot:Spot,d:number,foe:Team){
    const at={x:spot[0]*d,y:spot[1]*d};
    let closest: Skater|undefined,dist=12;
    for(const q of foe.ice){
      if(q.down>this.tick)continue;
      const r=gap(at,q);
      if(r<dist){closest=q;dist=r}
    }
    if(!closest||dist<.01)return;
    const shift=this.labDelta(p,"offensiveAwareness")*Math.min(3,dist*.7);
    if(!shift)return;
    const x=at.x+(at.x-closest.x)*shift/dist,y=at.y+(at.y-closest.y)*shift/dist;
    if(x*d<28||x*d>86||Math.abs(y)>38)return;
    if(shift>0 && foe.ice.some(q=>q.down<=this.tick && gap(q,{x,y})<=dist))return;
    spot[0]=x*d;spot[1]=y*d;
  }
  private coverWeak(p:Skater,spot:Spot,d:number,target:Skater,py:number){
    if(Math.abs(py)<6||target.y*d*Math.sign(py)>-5||target.x*d>-30||target.down>this.tick)return;
    const dx=target.x*d-spot[0],dy=target.y*d-spot[1],r=length(dx,dy);
    if(r<2||r>24)return;
    const amount=this.labDelta(p,"defensiveAwareness")*Math.min(.4,3/r);
    if(!amount)return;
    const x=spot[0]+amount*dx,y=spot[1]+amount*dy;
    if(x>=-88&&x<=-30&&Math.abs(y)<=38){spot[0]=x;spot[1]=y}
  }
  private rushGap(p:Skater,h:Skater,d:number){
    if(!p.back||Math.abs(h.x)>25||h.vx*d>=-3||(h.x-p.x)*d<3)return 4;
    return 4-1.6*this.labDelta(p,"gapControl");
  }
  private think() {`,
  );
  swap(
    "spot[1] += cosine(this.tick * 0.017 + p.phase) * 6;",
    `spot[1] += cosine(this.tick * 0.017 + p.phase) * 6;
            if(mine && this.holder?.i===p.i && p.down<=this.tick && read.edge===0)
              this.findSpace(p,spot,d,foe);`,
  );
  swap(
    "spot[1] * (1 - pull) + my * pull * 0.9,\n                ];\n              }",
    `spot[1] * (1 - pull) + my * pull * 0.9,
                ];
              }
              if(read.edge===0&&this.holder?.i===foe.i&&target!==this.holder&&p.down<=this.tick)
                this.coverWeak(p,spot,d,target,read.py);`,
  );
  swap(
    "h.vx * lead - d * (p.back ? 4 : 1)",
    "h.vx * lead - d * (p.back ? (first===p && this.holder ? this.rushGap(p,this.holder,d) : 4) : 1)",
  );
  // A moving mate needs a lead. Preserve 34 ft/s and the same cover decision.
  swap(
    `const outletSpeed = 34 + this.labDelta(t.goalie, "outlet") * 4;
      puck.vx = ((mate.x - puck.x) / g) * outletSpeed;
      puck.vy = ((mate.y - puck.y) / g) * outletSpeed;`,
    `const lead = (g>=6&&g<52&&mate.down<=this.tick&&length(mate.vx,mate.vy)>1)
        ? this.labDelta(t.goalie,"outlet")*Math.min(.45,g/34)*.65 : 0;
      const dx=mate.x-puck.x+mate.vx*lead,dy=mate.y-puck.y+mate.vy*lead;
      const distance=lead ? length(dx,dy)||1 : g;
      puck.vx = (dx/distance)*34;
      puck.vy = (dy/distance)*34;`,
  );
  // Reference and player debt, independent of broad shot and skater energy.
  swap(
    "  private skate() {",
    `
  private keeperWork=new Map<Skater,{reference:number;cost:number}>();
  private loadResponse(g:Skater,moving:boolean){
    if(this.phase!=="play"||this.clock<0)return 0;
    const state=this.keeperWork.get(g)??{reference:0,cost:0};
    const response=clamp((state.reference-state.cost)/12,-.5,.5);
    const speed=Math.abs(g.vy);
    if(speed>1){
      const work=DT*Math.min(speed,13)*.02;
      state.reference=state.reference*.999+work;
      state.cost=state.cost*.999+work*(1-.2*this.labDelta(g,"endurance"));
    }else{
      state.reference*=.999;state.cost*=.999;
    }
    this.keeperWork.set(g,state);
    return moving?response:0;
  }
  private skate() {`,
  );
  swap("  private openPeriod() {", "  private openPeriod() {\n    this.keeperWork.clear();");
  swap(
    `const endurance = movingLaterally && this.phase === "play" && g.stat.toi > 1200
          ? this.labDelta(g, "endurance") * Math.min(1, (g.stat.toi - 1200) / 1800)
          : 0;`,
    "const endurance=this.loadResponse(g,movingLaterally);",
  );
  // Affect grip on live lateral resets, never override tracking, recovery or lateral rate.
  swap(
    "34 + tracking * 4, lateral + endurance * 0.65, recovery",
    "34 + tracking * 4 + (this.holder && !this.flight ? endurance*5 : 0), lateral, recovery",
  );
  return s;
}
