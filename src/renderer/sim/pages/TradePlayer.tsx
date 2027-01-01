import { useLayoutEffect, useRef } from "react";
import { ageOf, clubName, clubOf, hit, money, overall } from "../franchise/core.mts";
import { listedPositions } from "../franchise/positions.mts";
import { roleAt } from "../franchise/tradeRole.mts";
import { rightsKnowledge } from "../franchise/viewerKnowledge.mts";
import type { TradeFit } from "../franchise/tradeFit.mts";
import type { League, Player } from "../franchise/types.mts";
import { Radar, Badge } from "../ui/PlayerCard";
import "./tradePlayer.css";

export function tradeStats(l: League, p: Player) {
  const s = l.stats?.[p.id];
  if (!s || s.season !== l.season || !s.gp) return "";
  return (
    (s.playoffs ? "Playoffs · " : "") +
    s.gp +
    " GP · " +
    (p.position === "G"
      ? s.w + " W · " + s.so + " SO"
      : s.g + " G · " + s.a + " A · " + (s.a + s.g) + " PTS")
  );
}

export function TradePlayer({
  l,
  p,
  to,
  fit,
  origin,
  close,
  openProfile,
}: {
  l: League;
  p: Player;
  to: string;
  fit: TradeFit | null;
  origin: HTMLButtonElement;
  close: () => void;
  openProfile: (detail: number) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const knowledge = rightsKnowledge(l, p);
  useLayoutEffect(() => {
    const d = dialog.current!;
    d.showModal();
    return () => {
      d.close();
      if (origin.isConnected) origin.focus({ preventScroll: true });
    };
  }, [origin]);
  return (
    <dialog
      className="trade-player-info"
      ref={dialog}
      aria-labelledby="trade-player-title"
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onKeyDown={(e) => e.stopPropagation()}
    >
      <div className="trade-profile-heading">
        <Badge p={p} l={l} size="big" />
        <h2 id="trade-player-title">{p.name}</h2>
        <button onClick={close}>Close</button>
      </div>
      <div className="trade-profile-body">
        {!knowledge && <Radar p={p} />}
        <div>
          <b>
            {listedPositions(p)} · Age {ageOf(l, p)} ·{" "}
            {knowledge ? `Scouted OVR ${knowledge.label}` : `${overall(p)} OVR`}
          </b>
          <p>
            {p.contract
              ? money(hit(p)) +
                " cap hit · " +
                p.contract.years +
                (p.contract.years === 1 ? " year" : " years")
              : "Unsigned rights"}
          </p>
          <p>{tradeStats(l, p) || "No games recorded this season"}</p>
          {knowledge && (
            <p>
              Potential {knowledge.peak} · {knowledge.confidence}
              {knowledge.date && " - " + knowledge.date}
            </p>
          )}
          {!knowledge && fit && (
            <>
              <h3>
                Fit with {clubName(clubOf(l, to))} · {fit.label}
              </h3>
              <p>
                {roleAt(l, p, to).text} by overall · {fit.need}
              </p>
              {fit.signals.map((s) => (
                <p key={s.metric}>
                  <b>{s.source === "Team tactics" ? "Team system: " : "Observed usage: "}</b>
                  {s.reason}
                  <br />
                  {s.metric} · {s.playerRate.toFixed(1)} vs {s.leagueRate.toFixed(1)} league average
                </p>
              ))}
              <p>
                {fit.explanation}{" "}
                {fit.signals.length > 0 && fit.confidence + " confidence · " + fit.games + " GP."}
              </p>
              <p className="fx-muted">This comparison does not affect trade value.</p>
            </>
          )}
          <button
            onClick={(event) => {
              dialog.current?.close();
              origin.focus({ preventScroll: true });
              close();
              openProfile(event.detail);
            }}
          >
            Full profile
          </button>
        </div>
      </div>
    </dialog>
  );
}
