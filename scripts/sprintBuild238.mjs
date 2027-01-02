// One private lab module graph. No production source, engine registry or packaged file is written.
import "./transportPin238.mjs";
import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { patchSkater } from "./sprintSkater238.mjs";
import { patchGoalie } from "./sprintGoalie238.mjs";
import { patchMotion } from "./sprintMotion238.mjs";
const url = (path) => new URL("../" + path, import.meta.url);
const read = (path) => readFileSync(url(path), "utf8").replaceAll("\r\n", "\n");
const write = (name, body) => writeFileSync(url("trials/sprint238/" + name), body);
const once = (s, key, replacement) => {
  if (s.split(key).length !== 2) throw Error("Candidate anchor " + key);
  return s.replace(key, () => replacement);
};
const stock = read("src/renderer/engine/live.mts");
import { contact } from "./contact238.mjs";
const sprint = patchGoalie(patchMotion(patchSkater(stock)));
import { reads } from "./reads238.mjs";
import { combined } from "./combined238.mjs";
import { patchReach } from "./reach238.mjs";
import { approach } from "./approach238.mjs";
import { setRead } from "./setRead238.mjs";
import { patchForm } from "./close238/form.mjs";
import { patchPosture, chosen } from "./close238/posture.mjs";
import { sight } from "./close238/sight.mjs";
import { span, body } from "./close238/span.mjs";
// --span=legs,hands,read tries other numbers than the chosen ones.
const draw204 = process.argv.includes("--draw204");
const spanArg = draw204 ? "--span" : process.argv.find((x) => /^--span(=|$)/.test(x));
const given = spanArg?.split("=")[1]?.split(",").map(Number);
const shape = given ? { legs: given[0], hands: given[1], read: given[2] } : body;
const budget = !!spanArg || process.argv.includes("--cue7");
const cue = budget || process.argv.includes("--cue6");
const joint = cue || process.argv.includes("--joint5");
const combo = joint || process.argv.includes("--combined");
const readMode = combo || process.argv.includes("--reads");
const lane = process.argv.includes("--lane");
const contactMode = lane || process.argv.includes("--contact");
if (readMode && contactMode) throw Error("Choose one trial");
const base = combo
  ? combined(reads(contact(sprint)))
  : readMode
    ? reads(contact(sprint))
    : contactMode
      ? contact(sprint, lane)
      : sprint;
const stacked = joint
  ? patchPosture(patchForm(setRead(approach(patchReach(base))), chosen), chosen)
  : base;
const sighted = cue ? sight(stacked, budget) : stacked;
const built = spanArg ? span(sighted, shape) : sighted;
// A listed second position gives full familiarity. Partial training does not.
// Only compare on equal terms when the alternate actually fills the centre slot.
const anchor = '(p.sheet.position === "C" ? 100 : 0)';
if (draw204 && built.split(anchor).length !== 2) throw Error("draw assignment anchor");
const edited = draw204
  ? built.replace(
      anchor,
      '(p.sheet.position === "C" || (p.slot === 1 && p.sheet.alternate === "C" && !p.back) ? 100 : 0)',
    )
  : built;
const version =
  (cue
    ? spanArg
      ? draw204
        ? "0.36.0-lab.draw204-"
        : "0.36.0-lab.span8-"
      : budget
        ? "0.36.0-lab.cue7-"
        : "0.36.0-lab.cue6-"
    : joint
      ? "0.36.0-lab.joint5-"
      : combo
        ? "0.36.0-lab.combined.1-"
        : readMode
          ? "0.36.0-lab.reads.1-"
          : contactMode
            ? "0.36.0-lab.contact.1-"
            : "0.36.0-lab.sprint.1-") +
  createHash("sha256")
    .update(edited)
    .update(read("scripts/sprintSkills238.mts"))
    .digest("hex")
    .slice(0, 16);
let source = edited
  .replaceAll('from "./', 'from "../../src/renderer/engine/')
  .replaceAll('from "../sim/', 'from "../../src/renderer/sim/');
source = once(
  source,
  "export class LiveMatch {",
  'import {inputs} from "../../scripts/sprintSkills238.mts"; export class LiveMatch { readonly labDelta: ReturnType<typeof inputs>;',
);
source = once(source, "this.setup = setup;", "this.setup = setup; this.labDelta=inputs(setup);");
const wrapper = read("src/renderer/sim/engine/liveEngine.mts")
  .replace("../../engine/live.mts", "./live.mts")
  .replace("./contract.mts", "../../src/renderer/sim/engine/contract.mts")
  .replace('version: "0.35.0"', "version: " + JSON.stringify(version))
  .replace("preview: false", "preview: true");
mkdirSync(url("trials/sprint238/"), { recursive: true });
write("live.mts", source);
write("wrapper.mts", wrapper);
const lab = (name) => read("scripts/" + name).replaceAll('"../src/', '"../../src/');
let route = lab("transport238.mts")
  .replace("./skillVector238.mts", "../../scripts/sprintSkills238.mts")
  .replaceAll("neutral-1", "sprint-1")
  .replace('"0.36.0-lab.transport.1"', JSON.stringify(version));
route = once(
  route,
  "const info =",
  'import { liveEngine as prospective } from "./wrapper.mts"; const info =',
);
route = once(
  route,
  "tag(await stock.result(unpack(s), t))",
  "tag(await prospective.result(checked(s),t))",
);
route = once(route, "await stock.open(unpack(s), t)", "await prospective.open(checked(s),t)");
route = once(
  route,
  "const tag =",
  "function checked(s:Input){unpack(s);return structuredClone(s)} const tag =",
);
if (draw204) {
  route = once(
    route,
    "export const route: SimulationEngine =",
    'import { registerDraw } from "../../scripts/registerDraw238.mts"; const candidate: SimulationEngine =',
  );
  route = once(
    route,
    "export async function binding",
    "export const registry = registerDraw(candidate); export const route = registry.route; export async function binding",
  );
  route = once(route, "verify(a, () => route)", "verify(a, registry.resolve)");
}
write("transport238.mts", route);
for (const name of ["transportWorker238.mjs", "transportCodec238.mjs"]) write(name, lab(name));
let native = lab("transportNative238.jsx");
native = once(native, "async function write(seed) {", "async function write(seed,privateStart) {");
native = once(
  native,
  "if (seed === 2387002) l.schema = 17;",
  "if(seed===2387004)l=privateStart.l; if(seed===2387002)l.schema=17;",
);
native = once(
  native,
  "window.run = async (phase) => {",
  "window.run = async (phase,privateStart) => {",
);
native = once(
  native,
  "[2387001, 2387002, ...(window.legacy ? [2387003] : [])]",
  "[2387001,2387002,...(window.legacy?[2387003]:[]),...(privateStart?[2387004]:[])]",
);
native = once(native, "write : read)(seed)", "write : read)(seed,privateStart)");
native = once(
  native,
  native.slice(native.indexOf("const s = prepare("), native.indexOf("const baseline =")),
  `const {runner,save}=careerRoute(()=>l,seed===2387001?"neutral":seed===2387002?"profile":seed===2387004?"linked":"unknown",data=>new Promise((resolve,reject)=>{
    const worker=new Worker("worker.js");
    worker.onerror=e=>{worker.terminate();reject(Error(e.message))};
    worker.onmessage=e=>{worker.terminate();resolve(e.data)};
    worker.postMessage(data);
  }),seed===2387004?new Map(privateStart.records):undefined);
  const watched=await MatchController.open(runner,raw,{autoReplay:false});
  const yes=await watched.send("home",log[0].command);
  const no=await watched.send("home",{type:"goalie",playerId:"not-dressed"});
  check(yes.status==="accepted"&&no.status==="rejected"&&watched.log.length===1,"command tape");
  await watched.advanceTo("end");
  const original=await restore(await save(l,g,raw,watched.report));
  const report=await runner.result(raw,watched.log);
  check(original.digest===digest(report)&&original.log.length===1&&!('lab' in watched.setup),"worker and watched paths differ");
  const packed=await save(l,g,raw,report);
  const file=await restore(packed);if(seed===2387004){const n=file.setup.lab.vector.players.filter(p=>p.skills["skater.shotVolume"]?.kind==="volume-model").length;check(n>0&&l.clubs.length===32,"no linked skills");console.log("MoneyPuck.com linked 5v5",n);
 const own=Object.values(l.players).find(p=>p.real&&p.status==="club"&&p.contract&&p.clubId===l.user&&p.position==="C");
 const other=Object.values(l.players).find(p=>p.real&&p.status==="club"&&p.contract&&p.clubId!==l.user&&p.position==="C");
 const v=clubView(l,own.id),outside=clubView(l,other.id);
 check(v.roles.some(x=>x.fit)&&v.categories.Intangibles===null&&!outside.roles.some(x=>x.fit),"scope");
 const format=x=>x?x.low+"–"+x.high:"Unknown";
 const card=document.createElement("section");
 card.textContent=[v.source,...Object.entries(v.categories).map(([k,x])=>k+" "+format(x)),...v.roles.map(r=>r.name+" "+format(r.fit))].join(" | ");
 document.body.appendChild(card);
 check(card.offsetHeight>0&&card.innerText.includes("Intangibles Unknown")&&!card.innerText.includes("volume-model"),"private review");
 console.log("scoped roster review",Object.keys(v.categories).length,v.roles.length);
 card.remove();}
  `,
);
native = once(
  native,
  'check(digest(report) === digest(baseline), "neutral");',
  'check(seed===2387004||(digest(report)===digest(baseline))===(seed!==2387002),"wrong intervention");console.log("paired",seed,digest(baseline),digest(report));',
);
write(
  "transportNative238.jsx",
  'import {careerRoute} from "../../scripts/sprintCareer238.mjs";import {clubView} from "../../scripts/linkedSkills238.mjs";' +
    native
      .replace("clubs: 8, playoffClubs: 4, games: 28", "clubs: 32, playoffClubs: 16, games: 84")
      .replace("const file = await seal(l, g, s, log, report);", "")
      .replace("saveGame(await pack(file))", "saveGame(packed)"),
);
write(
  "run.mjs",
  lab("transportRun238.mjs")
    .replace("scripts/transportWindow238.cjs", "trials/sprint238/window.cjs")
    .replaceAll('"./transport', '"../../scripts/transport')
    .replace("scripts/transportWorker", "trials/sprint238/transportWorker")
    .replace("scripts/transportNative", "trials/sprint238/transportNative"),
);
console.log(version);
write(
  "window.cjs",
  once(
    lab("transportWindow238.cjs"),
    lab("transportWindow238.cjs").slice(
      lab("transportWindow238.cjs").indexOf("await w.webContents.executeJavaScript("),
      lab("transportWindow238.cjs").indexOf("    );" + String.fromCharCode(10) + "    app.exit"),
    ),
    `
await (async()=>{
let extra=null;
if(process.env.CHAYKA_QA_RATES && process.env.CHAYKA_QA_TABLES){
 if(process.argv.at(-1)==="write"){
 const {supplied}=await import("../../scripts/linkedRoster238.mjs");
 const {l,records}=supplied(process.env.CHAYKA_QA_TABLES,process.env.CHAYKA_QA_RATES);
 extra={l,records:[...records]};
 }else extra=true;
}
return w.webContents.executeJavaScript("window.run("+JSON.stringify(process.argv.at(-1))+","+JSON.stringify(extra)+")");
})(),
 `,
  ),
);
