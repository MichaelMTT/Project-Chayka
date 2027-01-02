// Test only. Anticipate lateral flight using actual pass velocity.
// A set keeper extends the arms instead of chasing the entire target.
export function setRead(s) {
  for (const [a, b] of [
    ['==="pass" ? .1 : 0', '==="pass" ? .21 : 0'],
    [
      "g.y+.4*(f.from.y",
      "g.y+(.4*clamp((Math.abs(f.from.y+u*(f.to.y-f.from.y)-g.y)-2.18)/1.5,0,1))*(f.from.y",
    ],
  ]) {
    if (s.split(a).length !== 2) throw Error(a);
    s = s.replace(a, b);
  }
  return s;
}
