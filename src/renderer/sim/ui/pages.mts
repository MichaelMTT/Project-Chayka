/*
 * Every page and its tabs, in one place. A page is a job the user comes to do, and its tabs are the
 * steps of that job. Links in messages name a page and a tab, so a test compares them with this list.
 */
export const pages = [
  "Home",
  "Inbox",
  "Social",
  "Calendar",
  "Roster",
  "Coaching",
  "Contracts",
  "Trades",
  "Free agents",
  "Draft",
  "League",
  "Statistics",
  "Front office",
  "Settings",
] as const;
export type Page = (typeof pages)[number];
export const tabsOf = {
  /** What invented accounts say about the league */
  Social: ["Everything", "Your club", "Insiders", "Hot takes", "Memes"],
  /** Who is in the organization */
  Roster: ["Players", "Affiliate", "Development", "Injuries"],
  /** How they play */
  Coaching: ["Lines", "Ice time", "Tactics", "Instructions", "Captains"],
  /** What they cost, and who has to sign */
  Contracts: ["Payroll", "Extensions", "Restricted", "Unsigned picks", "Agents", "League caps"],
  Trades: ["Trade", "Offers", "Conditional picks", "Log"],
  /** Everyone who can join without a trade */
  "Free agents": ["Available", "Everyone", "Offer sheets", "Waivers"],
  Draft: ["Overview", "Prospects", "Shortlist", "Compare", "Boards", "Mocks", "Scouts"],
  League: ["Standings", "Playoffs", "Awards", "Clubs", "Other leagues", "History"],
  "Other leagues": ["Prospect leagues", "World juniors", "Affiliate league"],
  Statistics: ["Leaders", "Skaters", "Goalies", "Value", "Clubs", "Games"],
  "Front office": ["Owner", "Finances", "Staff"],
} as const;
/** The draft room has tabs of its own while the draft is held, and fewer once it is over. */
export const draftTabs = ["Board", "Prospects", "Boards", "Mocks", "Compare", "Picks"] as const;
export const afterDraft = ["Board", "Picks", "Mocks"] as const;
/** "Other leagues/World juniors" is a tab and the tab inside it. */
export function tabState(page: string, tab?: string): Record<string, string> {
  if (!tab) return {};
  const [first, inner] = tab.split("/");
  return { [page]: first, ...(inner && { [first]: inner }) };
}
/**
 * What the user is deciding on a page. The card beside a list answers that question first:
 * the price where contracts are made, the role where lines are set.
 */
export type Topic = "player" | "contract" | "trade" | "coaching" | "growth" | "health" | "numbers";
const topics: Record<string, Topic> = {
  Contracts: "contract",
  "Free agents": "contract",
  Trades: "trade",
  Coaching: "coaching",
  Statistics: "numbers",
  League: "numbers",
  "Roster/Development": "growth",
  "Roster/Injuries": "health",
  "Roster/Affiliate": "growth",
};
export const topicOf = (page: string, tab?: string): Topic =>
  topics[`${page}/${tab}`] ?? topics[page] ?? "player";
