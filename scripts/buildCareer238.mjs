// Only this explicit QA build injects the lab. No edits to distributed entrypoints.
import { build } from "vite";
import base from "../vite.config.mjs";
import "./sprintBuild238.mjs";
import { drawAnalytics } from "./registerDraw238.mts";
const patches = {
  ...(process.argv.includes("--draw204") ? { "analytics/attempts.mts": drawAnalytics } : {}),
  "ui/bits.tsx": [
    [
      "export const basicCols = <T extends P>(l: League): Col<T>[] => [",
      'export const basicCols = <T extends P>(l: League): Col<T>[] => [ {key:"fit238",label:"Role fit",value:r=>fitScore(l,r.p),show:r=><SkillReview l={l} p={r.p} where="list"/>},',
    ],
  ],
  "ui/PlayerCard.tsx": [
    [
      '<div key={p.id} className="fx-spot-in fx-preview-flow">',
      '<div key={p.id} className="fx-spot-in fx-preview-flow"><SkillReview l={l} p={p} where="preview"/>',
    ],
  ],
  "pages/PlayerPage.tsx": [
    [
      '{collegeLine && <p className="fx-muted">',
      '<SkillReview l={l} p={p} where="profile" inline/>{collegeLine && <p className="fx-muted">',
    ],
  ],
  "pages/TradePlayer.tsx": [
    [
      '<div className="trade-profile-body">',
      '<SkillReview l={l} p={p} where="trade" inline/><div className="trade-profile-body">',
    ],
  ],
  "pages/ProScouting.tsx": [
    [
      '<Panel title="Pro scouting" label="Pro report">',
      '<Panel title="Pro scouting" label="Pro report">{row&&<SkillReview l={l} p={l.players[row.id]} where="scout" inline/>}',
    ],
  ],
  "ui/store.ts": [
    ["const kept: Archive[] = [];", "const kept=[];const lab=session(league);"],
    ["engine(),\n      target,", "lab.runner,\n      target,"],
    [
      "const a = archive(l, game, setup, [], report);\n        bindRecording(l, a);\n        kept.push(a);",
      "kept.push(lab.save(l,game,setup,report));",
    ],
    [
      "if (changing || get().league !== league || !publish(withCurrentDirectory(r.league))) return;",
      "const sealed=await Promise.all(kept);for(const a of sealed)bindRecording(r.league,a);if (changing || get().league !== league || !publish(withCurrentDirectory(r.league))) return;",
    ],
    ["for (const a of kept) await saveGame(a);", "for (const a of sealed) await saveGame(a);"],
    [
      "MatchController.open(engine(), setupFor(l, game), playbackOptions())",
      "MatchController.open(session(l).runner, setupFor(l,game),playbackOptions())",
    ],
    [
      "const recording = archive(league, game, match.setup, match.log, match.report!);",
      "const recording=await watched(league,game,match);if(changing||get().open!==open||get().league!==league)return;",
    ],
    [
      "return MatchController.open(await verify(a, engineFor), a.setup, {",
      "if(isLab(a))return reopenLab(a,{...playbackOptions(),...options});return MatchController.open(await verify(a, engineFor), a.setup, {",
    ],
  ],
};
const seen = new Set();
const extra = {
  name: "local-skills",
  enforce: "pre",
  transform(code, id) {
    const key = id.replaceAll("\\", "/").split("/src/renderer/sim/")[1];
    if (!Object.hasOwn(patches, key)) return;
    seen.add(key);
    code = code.replaceAll("\r\n", "\n");
    for (const [old, next] of patches[key]) {
      if (code.split(old).length !== 2)
        throw Error("Ambiguous candidate hook in " + key + " " + old);
      code = code.replace(old, () => next);
    }
    if (key === "ui/store.ts" && process.argv.includes("--orders-qa"))
      code += "\nwindow.ordersQA={get,watchGame,finishGame,reopen,loadGame};";
    if (key === "ui/store.ts")
      return 'import {session,watched,isLab,reopenLab} from "/scripts/careerUi238.mjs";' + code;
    return 'import {SkillReview,fitScore} from "/scripts/SkillReview238.jsx";' + code;
  },
  buildEnd(error) {
    if (!error && seen.size !== Object.keys(patches).length) throw Error("Incomplete lab build");
  },
};
await build({
  ...base,
  configFile: false,
  plugins: [extra, ...base.plugins],
  build: { ...base.build, outDir: "trials/career238" },
});
