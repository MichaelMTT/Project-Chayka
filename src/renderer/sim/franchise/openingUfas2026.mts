// Dec 30, 2026. Eligibility is positive evidence, not a deduction from missing data.
// Local ID -> normalized name + original birth. See docs/validation/opening-ufas.md.
const verified = new Map([
  ["6399", "jamesvanriemsdyk1989-05-04"],
  ["6736", "travishamonic1990-08-16"],
  ["7552", "austinwatson1992-01-13"],
  ["8839", "tannerpearson1992-08-10"],
  ["10832", "jonathandrouin1995-03-28"],
]);

export function verifiedOpeningUfa(id: string, person: string) {
  return verified.get(id) === person;
}
