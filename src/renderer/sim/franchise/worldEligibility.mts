import { finnishU20 } from "./finnishU20.mts";
import { czechELJ } from "./czechELJ.mts";
import { swedenU20 } from "./swedenU20.mts";
/** Junior eligibility is a birth cohort, not age on the day of the game.
 * No club assignment, draft or employment rights follow from this screen. */
export function eligibility(league: string, birth: string, season: number) {
  const cohort = season - Number(birth.slice(0, 4));
  if (["OHL", "WHL", "QMJHL", "USHL"].includes(league)) {
    if (cohort > 20) return { hold: true, note: "Aged out of junior. Next team unknown." };
    if (cohort < 16)
      return { hold: true, note: "Exceptional status or call-up needs confirmation." };
    if (cohort === 20) return { hold: false, note: "Overage cohort. Club limits require review." };
    return { hold: false, note: "Junior age cohort only. Registration unverified." };
  }
  if (league === "IIHF World Junior Championship") {
    const year = cohort + 1;
    return year < 15 || year > 20
      ? { hold: true, note: "Outside the World Junior age window." }
      : { hold: false, note: "World Junior age only. National eligibility unverified." };
  }
  if (league === "IIHF World Championship" || league === "IIHF Women's World Championship")
    return {
      hold: cohort + 1 < 18,
      note:
        cohort + 1 < 18
          ? "Senior waiver or age evidence required."
          : "National eligibility unverified.",
    };
  if (league === "MHL (Russia)" && season === 2026)
    return {
      hold: birth < "2006-06-01" || cohort < 17,
      note: "Russian junior eligibility and dispensations require review.",
    };
  // SIF 2026–27 series rules §U20 Nationell p.21. No verified
  // registrations for the additional three skaters and one goalie at 20.
  if (league === swedenU20)
    return {
      hold: cohort < 17 || cohort > 19,
      note:
        cohort === 20
          ? "Overage registration unconfirmed. Up to three skaters and one goalie."
          : cohort < 17 || cohort > 19
            ? "Outside the standard U20 cohorts."
            : "Standard Swedish U20 cohort. Registration unverified.",
    };
  // https://www.finhockey.fi/tuomarille/saannot-ja-tulkinnat/kilpailusaannot
  // Model the ordinary U20 and U19 birth years. No overage registration assumed.
  if (league === finnishU20) {
    const valid =
      /^\d{4}-\d{2}-\d{2}$/.test(birth) &&
      Number.isFinite(Date.parse(birth)) &&
      new Date(birth).toISOString().slice(0, 10) === birth;
    const hold = !valid || !Number.isInteger(season) || season < 2026 || cohort < 18 || cohort > 19;
    return {
      hold,
      note: hold
        ? "Outside the two simulated Finnish junior cohorts. No special registration assumed."
        : "Simulated Finnish junior cohort. No senior registration inferred.",
    };
  }
  // Czech Hockey technical rules 2026/27, articles 1-6. No inferred exceptions.
  // https://www.czehockey.cz/competition/format/1
  if (league === czechELJ) {
    const valid =
      /^\d{4}-\d{2}-\d{2}$/.test(birth) &&
      Number.isFinite(Date.parse(birth)) &&
      new Date(birth).toISOString().slice(0, 10) === birth;
    const hold = !valid || season < 2026 || !Number.isInteger(season) || cohort < 18 || cohort > 19;
    return {
      hold,
      note: hold
        ? "Outside the standard junior cohorts. No exception assumed."
        : "Standard Czech junior cohort. Registration is simulated.",
    };
  }
  if (league === "SuperElit U20 (Sweden)" && season === 2026)
    return { hold: cohort > 20, note: "Junior category and exceptions require review." };
  if (league === "NCAA")
    return { hold: false, note: "College eligibility and seasons used are unknown." };
  return { hold: false, note: "League registration and eligibility unverified." };
}
