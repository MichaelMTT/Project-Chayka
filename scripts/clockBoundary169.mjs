// Private clock experiment only. Never register this subclass for an existing tape.
import { LiveMatch } from "../src/renderer/engine/live.mts";
export const version = "0.36.0-lab.clock.1";
export class ClockMatch extends LiveMatch {
  play() {
    super.play();
    // The final legal tick may already have served a penalty or logged a whistle.
    // Do not wait for alignment or take another draw in the finished period.
    if (this.clock === 0 && this.phase === "dead" && !this.pending && !this.done) this.buzzer();
  }
}
