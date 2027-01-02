// A body that changes its height with its posture, on top of cue7. Feet.
// Upright: shoulders high, hands high, legs narrow. Down: shoulders low, hands at the pads, legs wide.
// No change to the cue, reaction, limb speed, posture timing, steering or the random stream.
export const body = { legs: 1.68, hands: 2.6, read: 1.8 };
export function span(source, { legs, hands, read } = body) {
  const swap = (from, to) => {
    if (source.split(from).length !== 2) throw Error("Span anchor " + from);
    source = source.replace(from, () => to);
  };
  const tan = (deg) => Math.tan((deg * Math.PI) / 180).toFixed(6),
    num = (v) => +v.toFixed(6);
  swap("*0.024439*(1-.4*", `*${tan(read)}*(1-.4*`);
  // Going down and stretching are the same legs: one foot from rest to full width, either way.
  // So a screen that gets him down early never makes him wider than the time would have.
  swap(
    "let gap=separation, reach=1.85+.75*block+move+grade;",
    `let gap=separation, reach=${legs}+Math.min(1,block+move)+grade;`,
  );
  // Shoulders fall away from the neck. Tucked arms make him wider up to the elbows, not above.
  swap(
    "separation<=.85+.5*block && z<=3.3-drop",
    "separation<=.85 && z<=4.2-.7*block-.4*separation-drop || separation<=.85+.5*block && z<=2.6-drop",
  );
  swap(
    "gap=Math.hypot(separation-1.35,z-2);",
    `gap=Math.hypot(separation-1.35-.25*block,z-${hands}+${num(hands - 1.7)}*block);`,
  );
  return source;
}
