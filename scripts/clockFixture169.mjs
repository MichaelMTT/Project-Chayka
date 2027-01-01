// Synthetic event fixture. Run all other ticks unmodified. Never register
// this separately labelled fixture as a playable match.
import { ClockMatch } from "./clockBoundary169.mjs";
export class LiveMatch extends ClockMatch {
  finishCheck() {
    if (this.period !== 2 || this.clock !== 0) return super.finishCheck();
    if (this.called) throw Error("Fixture conflicts with pending penalty");
    const by = this.teams[0].ice[0],
      on = this.teams[1].ice[0];
    this.foul(by, on, "Cross-checking");
    if (this.phase === "play") this.whistle("Penalty.", by, this.dead.spot, 7);
  }
}
