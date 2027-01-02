// Optional historical input from a clean local v1.0.4 checkout. Generated league only.
import { execFileSync } from "node:child_process";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
export async function historical(dir) {
  const git = (...args) => execFileSync("git", ["-C", dir, ...args], { encoding: "utf8" }).trim();
  if (
    git("rev-parse", "HEAD") !== "a5a9cb4fe102d023c06a7079a2268ec5032aa765" ||
    git("status", "--porcelain", "--", "src/renderer/sim", "src/renderer/engine")
  )
    throw Error("Expected clean v1.0.4 simulator");
  const load = (name) => import(pathToFileURL(resolve(dir, "src/renderer/sim", name + ".mts")));
  const { createLeague, defaultConfig } = await load("franchise/create");
  const { advance, userGame, recordWatched } = await load("franchise/season");
  const { liveEngine } = await load("engine/liveEngine");
  const { setupFor } = await load("franchise/lines");
  const { archive } = await load("franchise/replay");
  const start = createLeague({
    ...defaultConfig(),
    seed: 2387003,
    clubs: 8,
    playoffClubs: 4,
    games: 28,
  });
  const { league } = await advance(start, liveEngine, "game");
  const game = userGame(league),
    s = setupFor(league, game);
  const r = await liveEngine.result(s, []);
  return { career: recordWatched(league, game.id, r, s), file: archive(league, game, s, [], r) };
}
