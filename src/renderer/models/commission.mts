export type Action =
  | "draft"
  | "offer"
  | "approve"
  | "counter"
  | "reject"
  | "withdraw"
  | "decide"
  | "decline"
  | "invalidate";
type Change = { action: Action; side: number; assets?: number[][] };
export type Proposal = {
  schema: 1;
  id: string;
  version: string;
  clubs: number[];
  events: Change[];
};
function check(ok: unknown, reason = "Invalid proposal") {
  if (!ok) throw Error(reason);
}
const num = (n: number) => Number.isSafeInteger(n) && n >= 0;
function fields(obj: object, keys: string) {
  return (
    !!obj &&
    typeof obj === "object" &&
    Object.keys(obj).sort().join(",") === keys
  );
}
export function status(p: Proposal) {
  let approvals: number[] = [],
    revision = 0,
    author = 0,
    assets: number[][] = [[], []],
    phase = "new";
  for (const e of p.events) {
    check(e && [0, 1].includes(e.side));
    const { side, action } = e,
      active = phase === "offered" || phase === "countered";
    if (action === "draft" || action === "counter") {
      check(action === "draft" ? phase === "new" : active && side !== author);
      check(
        fields(e, "action,assets,side") &&
          Array.isArray(e.assets) &&
          e.assets.length === 2 &&
          e.assets.every(
            (a) =>
              Array.isArray(a) &&
              a.length > 0 &&
              a.length <= 50 &&
              a.every((v) => num(v) && v > 0),
          ),
      );
      const prior = assets;
      assets = e.assets!;
      check(
        new Set(assets.flat()).size === assets.flat().length,
        "Duplicate assets",
      );
      if (revision)
        check(
          prior.some(
            (a, i) =>
              a.length !== assets[i].length ||
              a.some((n) => !assets[i].includes(n)),
          ),
          "Change assets for the counteroffer",
        );
      revision++;
      author = side;
      approvals = [];
      phase = action === "draft" ? "draft" : "countered";
      continue;
    }
    check(fields(e, "action,side"));
    if (action === "offer" && phase === "draft" && side === author)
      phase = "offered";
    else if (active && action === "approve" && !approvals.includes(side)) {
      approvals.push(side);
      if (approvals.length === 2) phase = "accepted";
    } else if (active && action === "reject" && side !== author)
      phase = "rejected";
    else if (
      (active || phase === "draft") &&
      action === "withdraw" &&
      side === author
    )
      phase = "withdrawn";
    else if (
      action === "invalidate" &&
      (active || phase === "draft" || phase === "accepted")
    )
      phase = "invalidated";
    else if (phase === "accepted" && action === "decide") phase = "recorded";
    else if (phase === "accepted" && action === "decline") phase = "declined";
    else throw Error("Invalid or duplicate decision");
  }
  return { approvals, revision, author, assets, phase };
}
export function readProposal(raw: string): Proposal {
  check(new TextEncoder().encode(raw).length <= 65536, "File exceeds 64 KiB");
  const p = JSON.parse(raw);
  check(
    fields(p, "clubs,events,id,schema,version") &&
      p.schema === 1 &&
      typeof p.id === "string" &&
      /^[a-f0-9]{32}$/.test(p.id) &&
      typeof p.version === "string" &&
      /^[a-f0-9]{64}\.[a-f0-9]{64}$/.test(p.version) &&
      Array.isArray(p.clubs) &&
      p.clubs.length === 2 &&
      p.clubs.every(num) &&
      p.clubs[0] !== p.clubs[1] &&
      Array.isArray(p.events) &&
      p.events.length > 0 &&
      p.events.length <= 256,
  );
  status(p);
  return p;
}
export function advance(
  p: Proposal,
  action: Action,
  side: number,
  assets?: number[][],
) {
  return readProposal(
    JSON.stringify({ ...p, events: [...p.events, { action, side, assets }] }),
  );
}
export function receive(list: Proposal[], p: Proposal) {
  const prev = list.find((x) => x.id === p.id);
  if (prev)
    check(
      p.version === prev.version &&
        JSON.stringify(prev.clubs) === JSON.stringify(p.clubs) &&
        p.events.length > prev.events.length &&
        JSON.stringify(prev.events) ===
          JSON.stringify(p.events.slice(0, prev.events.length)),
      "Duplicate, stale or conflicting history",
    );
  return [p, ...list.filter((x) => x !== prev)];
}
export function problems(
  p: Proposal,
  version: string,
  owners: Map<number, number>,
  others: Proposal[],
) {
  const errors: string[] = [],
    s = status(p);
  if (version !== p.version) errors.push("Stale save revision");
  s.assets.forEach((ids, i) =>
    ids.forEach((id) => {
      if (owners.get(id) !== p.clubs[i])
        errors.push("Ownership unresolved for #" + id);
    }),
  );
  for (const q of others) {
    // Prior snapshots remain in the audit trail but cannot reserve current players.
    if (q.id === p.id || q.version !== version || p.version !== version)
      continue;
    const t = status(q);
    if (
      ["offered", "countered", "accepted", "recorded"].includes(t.phase) &&
      t.assets.flat().some((id) => s.assets.flat().includes(id))
    )
      errors.push("Overlaps proposal " + q.id.slice(0, 8));
  }
  return errors;
}

export function currentOnly(p: Proposal, version: string) {
  if (p.version !== version)
    throw Error(
      "Stale save revision. Keep this history and create a new proposal.",
    );
  return p;
}
