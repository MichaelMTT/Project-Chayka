// Synthetic comparison only. Leave the original broad tails, usage and ability terms alone.
export function combined(source) {
  function swap(a, b) {
    if (source.split(a).length !== 2) throw Error(a);
    source = source.replace(a, () => b);
  }
  swap(
    "  private findSpace(",
    `
  private skillBlend(old:number,d:number){
    if(!d) return old;
    return old - Math.abs(d)*clamp(old-75,-15,15) + 16*d;
  }
  private findSpace(`,
  );
  swap(' * (1 - .22 * this.labDelta(p,"passing"))', "");
  swap(
    '(p.r("passing") + p.a("tape")) / 100',
    '(this.skillBlend(p.r("passing"),this.labDelta(p,"passing")) + p.a("tape")) / 100',
  );
  swap(
    'q.r("defence") + q.a("stick") - 72 + 12 * this.labDelta(q,"interception")',
    'this.skillBlend(q.r("defence"),this.labDelta(q,"interception")) + q.a("stick") - 72',
  );
  return source;
}
