import type { League } from "../types";
import type { Boards } from "./rosterModel.mjs";
export function currentDraft(d: League, boards: Boards) {
  return JSON.stringify({
    schema: 1,
    career: "Local session",
    name: "Current boards",
    team: d.controlledTeam,
    revision: d.version,
    boards,
  });
}
export async function validate(
  version: string,
  raw: string,
  review: Window["ice"]["lineupReview"],
) {
  if (new TextEncoder().encode(raw).length > 65536)
    throw Error("Choose a draft up to 64 KiB.");
  const draft = JSON.parse(raw);
  if (draft.revision !== version)
    throw Error(
      "Different save revision. Review the changes locally, then check the current boards.",
    );
  const response = await review(version, raw);
  if (
    !response ||
    response.name !== draft.name ||
    response.career !== draft.career ||
    !["NHL", "AHL"].every((k) => {
      const list = response.issues?.[k as "NHL" | "AHL"];
      return Array.isArray(list) && list.every((x) => typeof x === "string");
    })
  )
    throw Error("Unexpected lineup review response. Reload and try again.");
  return response.issues;
}
