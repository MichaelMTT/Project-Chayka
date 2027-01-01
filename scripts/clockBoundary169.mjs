// Private clock experiment only. Never register this subclass for an existing tape.
import { LiveMatch } from "../src/renderer/engine/live.mts";
export const version = "0.36.0-lab.clock.2";
export class ClockMatch extends LiveMatch {
  buzzer() {
    // A pending delayed call belongs to the expiring period. Serving it
    // inside the next period's stop would also displace the centre draw.
    if (this.called) this.serve();
    super.buzzer();
  }
  play() {
    super.play();
    // The final legal tick may already have served a penalty or logged a whistle.
    // Do not wait for alignment or take another draw in the finished period.
    if (this.clock === 0 && this.phase === "dead" && !this.pending && !this.done) this.buzzer();
  }
}
