import type { EngineInfo } from "./contract.mts";
export const drawVersion = "0.36.0-lab.draw204-9c1b65ecd851b8d9";
export const isDraw = (info?: Pick<EngineInfo, "id" | "version">) =>
  info?.id === "blue-line-live" && info.version === drawVersion;
