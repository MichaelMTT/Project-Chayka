  // Shootout. Nothing here draws a result. The shooter picks a spot, the aiming error decides
  // where the puck crosses the goal line, and the keeper's own movement decides the rest.
  private openShootout() {
    this.phase = "shootout";
    this.period = 5;
    this.clock = 0;
    this.finish = "SO";
    // The home club's choice, kept in the setup so a recording repeats it. Left out means first.
    const { shootoutFirst } = this.setup.rules as { shootoutFirst?: "home" | "away" };
    this.so.first = shootoutFirst === "away" ? 1 : 0;
    for (const row of this.byPeriod) row.push(0);
    this.leaving.clear();
    for (const t of this.teams) {
      t.pulled = false;
      // A minor does not keep anyone out. Players sent off for the night are `ejected`.
      t.box.list = [];
      for (const p of t.ice) p.on = false;
      t.ice = [];
      this.so.order[t.i] = t.roster
        .filter((p) => !p.goalie && !p.hurt && !p.ejected)
        .sort(
          (a, b) =>
            b.sheet.ratings.shooting +
            b.sheet.ratings.puck -
            a.sheet.ratings.shooting -
            a.sheet.ratings.puck,
        );
      const d = this.dir(t.i);
      Object.assign(t.goalie, { x: -86 * d, y: 0, vx: 0, vy: 0, down: 0 });
    }
    this.nextShooter();
  }
  private nextShooter() {
    const { so } = this,
      i = so.round % 2 ? 1 - so.first : so.first,
      t = this.teams[i],
      d = this.dir(i);
    // Once the shorter list is used up, both clubs may start again from the top.
    const pool = Math.min(so.order[0].length, so.order[1].length);
    const p = so.order[i][so.taken[i] % pool];
    for (const u of this.teams) u.ice = [];
    t.ice = [p];
    this.with = t.side;
    this.holder = this.flight = null;
    Object.assign(p, { x: -14 * d, y: 0, vx: 0, vy: 0, down: 0 });
    p.energy = p.top;
    Object.assign(this.puck, { x: 0, y: 0, vx: 0, vy: 0, z: 0 });
    Object.assign(this.teams[1 - i].goalie, { x: 86 * d, y: 0, vx: 0, vy: 0 });
    // Everything left to chance in this attempt, drawn now and always the same count.
    so.draws = Array.from({ length: 14 }, () => this.rng());
    const [move, depth, lane, side] = so.draws;
    const hands = p.r("puck") + 5 * this.labDelta(p, "puckControl"),
      shot = p.r("shooting") + 5 * this.labDelta(p, "wristAccuracy");
    so.by = p;
    so.shot = null;
    so.goal = false;
    so.step = 0;
    so.until = this.tick + 16;
    so.deke = move < clamp(0.4 + (hands - shot) * 0.006, 0.15, 0.75);
    so.cut = (side < 0.5 ? -1 : 1) * d;
    so.at = so.deke
      ? { x: (74 + depth * 5) * d, y: so.cut * 7 }
      : { x: (66 + depth * 10) * d, y: (lane - 0.5) * 16 };
  }
  private attempt() {
    const { so, puck } = this,
      p = so.by!,
      foe = this.teams[1 - p.i],
      g = foe.goalie,
      d = this.dir(p.i);
    const late = so.deke && p.x * d >= so.at.x * d - 16;
    if (so.step === 0) {
      this.go(p, -3 * d, 0, 0.5);
      // He stays home until the puck is touched.
      this.go(g, 86 * d, 0, 0.8);
    } else if (so.step === 1) {
      if (!so.deke) {
        const weave = sine(p.x * d * 0.09 + p.phase) * 7;
        this.go(p, so.at.x + 14 * d, so.at.y + weave, 0.86);
      } else if (late) this.go(p, so.at.x + 5 * d, so.at.y, 0.8);
      else this.go(p, so.at.x, -so.cut * 6, 0.86);
      this.tend(foe, -d);
    } else if (so.step === 2) {
      this.go(p, 80 * d, p.y, 0.4);
      this.tend(foe, -d);
    } else {
      this.go(p, 76 * d, p.y > 0 ? 26 : -26, 0.6);
      this.go(g, g.x, g.y, 0.5);
    }
    this.push(p, p.speed, 19);
    this.push(g, 13, 34, Math.abs(g.ty - g.y) > 0.4 ? this.labDelta(g, "lateralSpeed") : 0);

    if (so.step === 0) {
      if (this.tick < so.until) return;
      so.step = 1;
      this.holder = p;
    } else if (so.step === 1) {
      const h = length(p.vx, p.vy) || 1,
        // How far to the side he can take the puck off his body at the end of a move
        pull = late ? 2 + (p.r("puck") + 5 * this.labDelta(p, "puckControl") - 75) * 0.04 : 0;
      const x = puck.x,
        y = puck.y;
      puck.x += (p.x + (p.vx / h) * 2.6 - x) * 0.6;
      puck.y += (p.y + (p.vy / h) * 2.6 + so.cut * pull + sine(this.tick * 0.9) * 0.5 - y) * 0.6;
      puck.vx = (puck.x - x) * TICKS;
      puck.vy = (puck.y - y) * TICKS;
      if (p.x * d >= so.at.x * d) this.release238(p, g, d);
    } else if (so.step === 2) this.fly238(so.shot!, p, g, d);
    else {
      puck.x += puck.vx * DT;
      puck.y += puck.vy * DT;
      puck.vx *= 0.9;
      puck.vy *= 0.9;
      if (!so.goal) board(puck, 0.4, 0.5);
      if (this.tick >= so.until && !this.settled()) this.nextShooter();
    }
  }
  /** Picks a spot and lets it go. Where it crosses the goal line is settled here, and nothing else. */
  private release238(p: Skater, g: Skater, d: number) {
    const { so, puck } = this;
    const [, , , , snap, y1, y2, y3, z1, z2, z3, r1, r2, r3] = so.draws;
    const from = { x: puck.x, y: puck.y },
      line = NET * d,
      far = length(line - from.x, from.y);
    const hand = p.sheet.shoots === "L" ? -1 : 1;
    so.type =
      so.deke && so.cut * d * hand < 0
        ? "Backhand"
        : !so.deke && snap < 0.3
          ? "Snap shot"
          : "Wrist shot";
    // The same five openings as an ordinary shot, seen from where the keeper stands now.
    const toward = (line - from.x) / (g.x - from.x || 1);
    const between = toward > 0 ? clamp(from.y + (g.y - from.y) * toward, -2.6, 2.6) : 0;
    let most = -Infinity,
      spot = { y: 0, z: 2 };
    for (const s of [
      { y: -2.5, z: 0.3 },
      { y: 2.5, z: 0.3 },
      { y: -2.5, z: 3.5 },
      { y: 2.5, z: 3.5 },
      { y: between, z: 0.2 },
    ]) {
      const look = { from, to: { x: line, y: s.y }, rise: s.z, start: 0 } as Attempt;
      look.end = Math.max(1, Math.round(far / 9.8));
      const h = this.plane(look, g, false);
      if (h.separation - h.reach > most) {
        most = h.separation - h.reach;
        spot = s;
      }
    }
    const skill =
      so.type === "Wrist shot"
        ? this.labDelta(p, "wristAccuracy")
        : so.type === "Snap shot"
          ? this.labDelta(p, "snapAccuracy")
          : 0;
    const aim = p.r("shooting") + 5 * skill - 75;
    const error =
      far * SPREAD * clamp(1 - aim * 0.01, 0.4, 1.6) * (so.type === "Backhand" ? 1.25 : 1);
    const y = spot.y + (y1 + y2 + y3 - 1.5) * 2 * error,
      z = Math.max(0.1, spot.z + (z1 + z2 + z3 - 1.5) * 2 * error);
    // Feet. Off the inside of the iron it goes in, off the rest of it it stays out.
    const inside = Math.abs(y) <= 3 && z <= 4,
      iron = !inside && Math.abs(y) <= 3.32 && z <= 4.32;
    so.miss = inside
      ? ""
      : iron
        ? z > 4
          ? "hits the crossbar"
          : "hits the post"
        : Math.abs(y) > 3.32
          ? "shoots wide"
          : "shoots high";
    const to = { x: line, y };
    const power =
      so.type === "Wrist shot"
        ? this.labDelta(p, "wristPower")
        : so.type === "Snap shot"
          ? this.labDelta(p, "snapPower")
          : 0;
    const seconds = gap(from, to) / ((so.type === "Backhand" ? 76 : 98) + 3 * power);
    const ticks = Math.max(1, Math.round(seconds * TICKS));
    so.shot = {
      kind: "shot",
      by: p,
      type: so.type,
      xg: 0,
      outcome: inside ? "pending" : "missed",
      previous: { x: g.x, y: g.y },
      seconds,
      read: (r1 + r2 + r3 - 1.5) * 2,
      cover: 0,
      screened: false,
      post: iron,
      keeper: g,
      from,
      to,
      start: this.tick,
      end: this.tick + ticks,
      rise: z,
      rebound: false,
      breakaway: true,
    } as Attempt;
    this.flight = so.shot;
    this.holder = null;
    puck.vx = ((to.x - from.x) / ticks) * TICKS;
    puck.vy = ((to.y - from.y) / ticks) * TICKS;
    this.observe238(so.shot, g);
    so.step = 2;
  }
  private fly238(a: Attempt, p: Skater, g: Skater, d: number) {
    const { so, puck } = this;
    const u = Math.min(1, (this.tick - a.start) / (a.end - a.start));
    puck.x = a.from.x + (a.to.x - a.from.x) * u;
    puck.y = a.from.y + (a.to.y - a.from.y) * u;
    puck.z = u * a.rise;
    this.observe238(a, g);
    if (a.outcome === "pending") {
      const hit = this.plane(a, g);
      if (hit.saved) {
        a.outcome = "saved";
        a.to = { x: hit.x, y: hit.y };
        Object.assign(puck, { x: hit.x, y: hit.y, z: hit.z });
        a.end = this.tick;
      } else if (this.tick < a.end) {
        a.previous = { x: g.x, y: g.y };
        return;
      } else a.outcome = "goal";
    }
    if (this.tick < a.end) return;
    so.goal = a.outcome === "goal";
    so.step = 3;
    so.until = this.tick + 14;
    so.taken[p.i]++;
    so.round++;
    if (so.goal) so.goals[p.i]++;
    this.flight = null;
    const what = so.type.toLowerCase();
    this.emit(
      "shootout",
      p,
      so.goal
        ? `${this.name(p)} scores in the shootout, ${what}.`
        : a.outcome === "saved"
          ? `${this.name(g)} stops ${this.name(p)}, ${what}.`
          : `${this.name(p)} ${so.miss}, ${what}.`,
      {
        other: g.id,
        x: a.from.x,
        y: a.from.y,
        to: { ...a.to },
        shotType: so.type,
        outcome: a.outcome as "goal" | "saved" | "missed",
        importance: 3,
        strength: "Shootout",
        from: Math.max(0, this.time - 6),
      },
    );
    // For the picture only. The attempt is over.
    const side = so.draws[2] - 0.5;
    if (so.goal) Object.assign(puck, { x: (NET + 1.5) * d, vx: 0, vy: 0 });
    else if (a.outcome === "saved") Object.assign(puck, { vx: -d * 9, vy: side * 20 });
    else if (a.post) Object.assign(puck, { vx: -d * 20, vy: side * 50 });
    puck.z = 0;
  }
  private settled() {
    const { so } = this,
      [h, a] = so.goals,
      [home, away] = so.taken;
    const over =
      home >= 3 && away >= 3
        ? home === away && h !== a
        : h > a + Math.max(0, 3 - away) || a > h + Math.max(0, 3 - home);
    if (!over) return false;
    // The winning club gets one goal. No player or goalie is charged with it.
    const t = this.teams[h > a ? 0 : 1];
    t.score++;
    t.t.score++;

    this.end();
    return true;
  }
