/** Display copy only. Career links and saved tabs still use their original keys. */
const pageLabels = new Map<string, string>([
  ["Calendar", "Schedule"],
  ["Coaching", "Lines & Systems"],
  ["Contracts", "Contracts & Cap"],
  ["Free agents", "Free Agents & Waivers"],
  ["Draft", "Scouting & Draft"],
  ["Statistics", "Stats"],
  ["Front office", "Staff & Ownership"],
]);
export const pageLabel = (page: string) => pageLabels.get(page) ?? page;
const tabLabels = new Map<string, string>([
  ["Inbox/Club", "Team news"],
  ["Social/Your club", "Your team"],
  ["Coaching/Tactics", "Systems"],
  ["Coaching/Instructions", "Player instructions"],
  ["Contracts/Restricted", "RFAs"],
  ["Contracts/Unsigned picks", "Draft rights"],
  ["Contracts/League caps", "Cap tracker"],
  ["Trades/Trade", "Build trade"],
  ["Trades/Log", "Transactions"],
  ["Free agents/Available", "Best available"],
  ["Free agents/Everyone", "All free agents"],
  ["Draft/Shortlist", "Prospect Watchlist"],
  ["Draft/Boards", "Scout rankings"],
  ["Draft/Mocks", "Mock drafts"],
  ["League/Clubs", "Teams"],
  ["League/Other leagues", "Hockey World"],
  ["Other leagues/Prospect leagues", "Leagues and teams"],
  ["Other leagues/Statistics", "Prospect statistics"],
  ["Statistics/Clubs", "Teams"],
  ["Statistics/Value", "Player impact"],
  ["Statistics/Games", "Game analysis"],
  ["Front office/Owner", "Owner goals"],
]);
export const tabLabel = (page: string, tab: string) => tabLabels.get(page + "/" + tab) ?? tab;
