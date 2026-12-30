import type { League } from "../franchise/types.mts";
import { tabsOf } from "../ui/pages.mts";
import { Tabs } from "../ui/parts";
import { useTab } from "../ui/store";
import { Finances } from "./Finances";
import { Owner } from "./Owner";
import { StaffPage } from "./StaffPage";

const list = tabsOf["Front office"];
const views = { Owner, Finances, Staff: StaffPage };
/** The people above and beside the user, and the money they work with */
export function FrontOffice({ l }: { l: League }) {
  const [tab, setTab] = useTab("Front office", list);
  const View = views[tab];
  return (
    <View l={l} tabs={<Tabs label="Front office" list={list} value={tab} onChange={setTab} />} />
  );
}
