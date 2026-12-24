import { sweater } from "./cardModel.mts";
import { clubNamed } from "./nhlClubs.mts";

/** A background for any club that white text can sit on. */
export const clubField = (name: string | undefined) => clubNamed(name)?.field ?? sweater(name ?? "").base;
