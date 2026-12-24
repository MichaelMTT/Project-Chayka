import { createRoot } from "react-dom/client";
import React, { useState } from "react";
import { create } from "zustand";

import "@fontsource-variable/manrope";
import "@fontsource/barlow-condensed/latin-600.css";
import "@fontsource/barlow-condensed/latin-700.css";
import "@fontsource/barlow-condensed/latin-800.css";
import "./styles/style.css";
import "./styles/franchise.css";
import "./styles/workspace-theme.css";
import "./styles/blue-line-design.css";
import "./styles/broadcast.css";
import "./styles/arena.css";
import "./styles/rink.css";
import "./styles/motion.css";

import { Shell, tabs } from "./components/Shell";
import { SlotList } from "./components/SlotList";
import { closeWorkspacePage } from "./components/WorkspacePanels";
import { Contracts } from "./pages/Contracts";
import { Browser, type View } from "./pages/League";
import { FrontOffice } from "./pages/FrontOffice";
import { Online, syncOnline } from "./pages/Online";
import Overview from "./pages/Overview";
import { Profile } from "./pages/Profile";
import { Results } from "./pages/Results";
import { Roster } from "./pages/Roster";
import { Settings } from "./pages/Settings";
import { StartMenu } from "./pages/StartMenu";
import { Statistics } from "./pages/Statistics";
import { Studio } from "./pages/Studio";
import { carryPortrait, usePageMotion } from "./state/motion";
import { rememberBoxes } from "./state/gameBoxes.mts";
import type { League, Player } from "./types";

const useStore = create<{
  league?: League;
  previous?: League;
  busy: boolean;
  message: string;
}>(() => ({ busy: false, message: "" }));

async function run(action: "open" | "refresh", checkpoint?: string) {
  useStore.setState({ busy: true, message: "" });
  try {
    const league = await window.ice.open(checkpoint ?? action === "refresh");
    if (league) {
      const last = useStore.getState().league;
      rememberBoxes(league);
      useStore.setState((s) => ({
        league,
        previous: action !== "refresh" ? undefined : league.version === last?.version ? s.previous : last,
      }));
    }
  } catch (e) {
    useStore.setState({ message: String(e) });
  } finally {
    useStore.setState({ busy: false });
  }
}

const CareerView=React.lazy(async()=>{
  await import("./career/career.css");
  await import("./career/match.css");
  return {default:(await import("./career/Career")).Standalone}
})
function App() {
  const [inCareer,enterCareer]=useState(false);
  const { league, previous, busy, message } = useStore();
  const [status, setStatus] = useState("checking");
  React.useEffect(() => {
    if (!league) return;
    let alive = true;
    const poll = async () => {
      const next = await window.ice.status().catch(() => "unavailable");
      if (alive) setStatus(next);
    };
    poll();
    const timer = setInterval(poll, 5000);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, [league]);
  const [view, show] = useState<View | null>(null);
  const [page, setPage] = useState("Overview");
  const [profile, setProfile] = useState<Player>();
  const scroll = React.useRef(0);
  const latest = React.useRef(0);
  const motion = usePageMotion(tabs.findIndex(([name]) => name === page));
  const open = (player: Player | undefined) => {
    if (!profile) scroll.current = window.scrollY;
    // The transition applies the change a frame later, so a newer navigation must win.
    const request = ++latest.current;
    carryPortrait(() => { if (request === latest.current) setProfile(player); });
  };
  // A profile starts at the top. Closing it returns to the same place in the list.
  React.useLayoutEffect(() => {
    window.scrollTo(0, profile ? 0 : scroll.current);
  }, [profile?.offset]);
  const written = React.useRef<League | null>(null);
  React.useEffect(() => {
    const receive = (event: Event) => {
      const { league: next, backup } = (
        event as CustomEvent<{ league: League; backup: string }>
      ).detail;
      written.current = next;
      useStore.setState((s) => ({
        league: next,
        previous: s.league,
        message:
          "Saved and verified " +
          next.slot +
          " · Backup " +
          backup +
          " · Load this slot in NHL 27.",
      }));
      setProfile((old) =>
        old
          ? next.players.find(
              (p) => p.playerId === old.playerId && p.offset === old.offset,
            )
          : undefined,
      );
    };
    window.addEventListener("blue-overwritten", receive);
    return () => window.removeEventListener("blue-overwritten", receive);
  }, []);
  const [newVersion, setNewVersion] = useState<string>();
  React.useEffect(() => {
    if (!league) return;
    let active = true;
    const poll = () =>
      window.ice
        .updates("status")
        .then((r) => {
          if (active) setNewVersion(r.available);
        })
        .catch(() => {});
    poll();
    const timer = setInterval(poll, 10000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [league]);
  const navigate = (page: string, view: View | null = null) => {
    closeWorkspacePage();
    show(view);
    setPage(page);
    latest.current++;
    scroll.current = 0;
    window.scrollTo(0, 0);
    setProfile(undefined);
  };
  React.useEffect(() => {
    if (league) syncOnline(league);
    if (league && written.current === league) {
      written.current = null;
      return;
    }
    if (page !== "Results" && page !== "Online") navigate("Overview");
    else setProfile(undefined);
  }, [league]);
  return (
    <>
      {league ? (
        <Shell
          d={league}
          page={page}
          busy={busy}
          status={status}
          run={run}
          open={open}
          navigate={(tab) => navigate(tab, tab === "League" ? {} : null)}
        />
      ) : (
        page === "Online" && <header className="flex items-center"><button onClick={() => navigate("Overview")}>Back to franchises</button></header>
      )}
      {league && newVersion && page !== "Settings" && (
        <div className="app-status" role="status">
          Blue Line {newVersion} is available
          <button disabled={busy} onClick={() => navigate("Settings")}>
            Review update
          </button>
        </div>
      )}
      {(message || busy) && (
        <div role="status" className="app-status">
          {message || "Verifying save and loading franchise…"}
          {busy && <i className="busy-line" />}
        </div>
      )}
      {league && profile && (
        <Profile
          saved={
            message.startsWith("Saved and verified ") ? message : undefined
          }
          key={"profile-" + league.version + "-" + profile.offset}
          p={profile}
          d={league}
          close={() => open(undefined)}
        />
      )}
      <div id="workspace-page" hidden={!!profile} />
      <div className="workspace-source" ref={motion} hidden={!!profile}>
      {page === "Online" ? (
        <Online d={league} />
      ) : league ? (
        page === "Studio" ? (
          <Studio key={league.version} d={league} open={open} playerBrowser={<Browser data={league} open={open} view={{}} />} />
        ) : page === "Settings" ? (
          <Settings d={league} franchiseSlots={
            <SlotList
              open={(slot) => run("open", slot)}
              busy={busy}
              active={league.slot}
            />
          } />
        ) : page === "Results" ? (
          <Results openPlayer={open} key={league.version} d={league} previous={previous}
            status={status} busy={busy} reload={() => run("refresh")} />
        ) : page === "Roster" ? (
          <Roster key={league.version} d={league} open={open} />
        ) : page === "Statistics" ? (
          <Statistics key={league.version} d={league} open={open} />
        ) : page === "Front office" ? (
          <FrontOffice key={league.version} d={league} open={open} />
        ) : page === "Contracts" ? (
          <Contracts key={league.version} d={league} open={open} />
        ) : view ? (
          <Browser
            data={league}
            open={open}
            view={view}
            key={league.version + String(view.team)}
          />
        ) : (
          <Overview
            data={league}
            browse={(team, player) =>
              player ? open(player) : navigate("League", { team })
            }
          />
        )
      ) : (
        inCareer ? <React.Suspense fallback={<p>Opening career...</p>}><CareerView onBack={()=>enterCareer(false)}/></React.Suspense> :
        <StartMenu career={()=>enterCareer(true)} busy={busy} open={(slot) => run("open", slot)} choose={() => run("open")} online={() => navigate("Online")} />
      )}
      </div>
    </>
  );
}

createRoot(document.getElementById("root")!).render(<App />);

if (new URLSearchParams(location.search).get("home") === "yes")
  void run("refresh");
