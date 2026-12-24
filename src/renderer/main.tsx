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

import { Shell } from "./components/Shell";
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
import type { League, Player } from "./types";

const useStore = create<{
  league?: League;
  previous?: League;
  busy: boolean;
  message: string;
}>(() => ({ busy: false, message: "" }));

async function run(action: "open" | "refresh" | "export", checkpoint?: string) {
  useStore.setState({ busy: true, message: "" });
  try {
    if (action === "export")
      useStore.setState({ message: (await window.ice.save()) || "" });
    else {
      const league = await window.ice.open(checkpoint ?? action === "refresh");
      if (league)
        useStore.setState((s) => ({
          league,
          previous:
            action === "refresh"
              ? league.version === s.league?.version
                ? s.previous
                : s.league
              : undefined,
        }));
    }
  } catch (e) {
    useStore.setState({ message: String(e) });
  } finally {
    useStore.setState({ busy: false });
  }
}

function App() {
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
  const [profile, open] = useState<Player>();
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
      open((old) =>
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
    open(undefined);
  };
  React.useEffect(() => {
    if (league) syncOnline(league);
    if (league && written.current === league) {
      written.current = null;
      return;
    }
    if (page !== "Results" && page !== "Online") navigate("Overview");
    else open(undefined);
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
        <div className="tools p-3 bg-slate-800" role="status">
          Blue Line {newVersion} is available
          <button disabled={busy} onClick={() => navigate("Settings")}>
            Review update
          </button>
        </div>
      )}
      {(message || busy) && (
        <div role="status" className="p-4 bg-slate-800">
          {message || "Verifying save and loading franchise…"}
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
      <div className="workspace-source" hidden={!!profile}>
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
          <Results
            openPlayer={open}
            key={league.version}
            d={league}
            previous={previous}
            status={status}
            busy={busy}
            reload={() => run("refresh")}
          />
        ) : page === "Roster" ? (
          <Roster key={league.version} d={league} open={open} contracts={() => navigate("Contracts")} />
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
        <StartMenu busy={busy} open={(slot) => run("open", slot)} choose={() => run("open")} online={() => navigate("Online")} />
      )}
      </div>
    </>
  );
}

createRoot(document.getElementById("root")!).render(<App />);

if (new URLSearchParams(location.search).get("home") === "yes")
  void run("refresh");
