const test = require("node:test");
const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");

test("paired breakout workers use the requested forecheck and seed range", () => {
  const run = (...args) => {
    const output = execFileSync(
      process.execPath,
      [
        require.resolve("../../scripts/effects.mjs"),
        "3",
        "1",
        "--only=Reverse",
        "--version=0.8.0",
        "--raw=yes",
        ...args,
      ],
      { encoding: "utf8" },
    );
    return output.split("\n").filter((line) => line.includes("+-"));
  };
  const normal = run("--from=600");
  const pressure = run("--from=600", "--pressure");
  assert.ok(pressure.some((line) => line.includes("ownZoneGiveaways")));
  assert.notDeepEqual(normal, pressure);
  assert.notDeepEqual(normal, run("--from=601"));
});
