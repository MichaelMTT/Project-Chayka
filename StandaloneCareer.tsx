import { useEffect, useRef, useState } from "react";
import { ArrowLeft, Play, Pause, FastForward, CalendarDays, Users, Trophy, Settings2 } from "lucide-react";
import { availableClubs, careerKey, commitResult, completeDay, newCareer, nextDay, overall, readCareer, setTactic, simulate, standings,
  type Career, type Club, type Fixture, type Frame, type Match, type Tactic } from "./standalone.mjs";
import "./standalone.css";

function ClubMark({club}:{club:Club}) {
  return <span className="sa-mark" style={{background:club.color}}>{club.short}</span>;
}
const clock = (seconds:number) => Math.floor(seconds/60)+":"+String(seconds%60).padStart(2,"0");
function Rink({frame,home,away,speed}:{frame:Frame;home:Club;away:Club;speed:number}) {
  const puck=[frame.x,frame.y];
  const anchors=[[0,-18],[0,18],[-13,0],[-23,-15],[-23,15]];
  const team = (side:"home"|"away",club:Club) => {
    const sign=side==="home"?1:-1;
    const active=frame.side===side;
    const cx=active?frame.x-sign*6:frame.x+sign*8;
    const cy=active?frame.y:50;
    return <>
      {anchors.map(([x,y],i)=><span key={side+i} className="sa-player" style={{
        left:Math.max(12,Math.min(88,cx+sign*x))+"%",top:Math.max(13,Math.min(87,cy+y))+"%",
        background:club.color,transitionDuration:Math.min(800,10000/speed)+"ms",
      }}>{i+1}</span>)}
      <span className="sa-player sa-goalie" style={{left:side==="home"?"7%":"93%",top:"50%",background:club.color}}>G</span>
    </>;
  };
  return <div className="sa-rink" role="img" aria-label={home.name+" and "+away.name+" on ice. "+frame.text}>
    <div className="sa-centerline"/><div className="sa-blueline left"/><div className="sa-blueline right"/>
    <div className="sa-circle center"/>{["lt","lb","rt","rb"].map(p=><div key={p} className={"sa-circle "+p}/>)}
    <div className="sa-goalline left"/><div className="sa-goalline right"/><div className="sa-net left"/><div className="sa-net right"/>
    {team("home",home)}{team("away",away)}
    <span className="sa-puck" style={{left:puck[0]+"%",top:puck[1]+"%",transitionDuration:Math.min(800,10000/speed)+"ms"}}/>
    {frame.phase==="goal"&&<span className="sa-goal-pop">GOAL</span>}
  </div>;
}
function Spectator({career,fixture,match,onBack,onRecord}:{career:Career;fixture:Fixture;match:Match;onBack:()=>void;onRecord:()=>void}) {
  const [index,setIndex]=useState(0),[playing,setPlaying]=useState(false),[speed,setSpeed]=useState(60);
  const frame=match.frames[index], last=index===match.frames.length-1;
  const home=career.clubs.find(c=>c.id===fixture.home)!,away=career.clubs.find(c=>c.id===fixture.away)!;
  useEffect(()=>{
    if(!playing||last)return;
    const timer=window.setInterval(()=>setIndex(i=>Math.min(i+1,match.frames.length-1)),10000/speed);
    return ()=>clearInterval(timer);
  },[playing,last,speed,match]);
  const goals=match.frames.slice(0,index+1).filter(f=>f.phase==="goal").reverse();
  const period=frame.period===5?"SO":frame.period===4?"OT":"P"+frame.period;
  return <main className="sa-main sa-match">
    <div className="sa-title"><button onClick={()=>{if(last||index===0||window.confirm("Leave the match? Its result has not been recorded."))onBack();}}><ArrowLeft size={16}/> Fixtures</button><span className="sa-muted">ROUND {fixture.day} · LIVE SIMULATION</span></div>
    <section className="sa-scoreboard">
      <div className="sa-score-team"><ClubMark club={home}/><strong>{home.name}</strong></div>
      <div className="sa-score-center"><span>{last?"FINAL • "+match.result.finish:period+" · "+clock(frame.remaining)}</span><div>{frame.home}<i>:</i>{frame.away}</div><span>{frame.text}</span></div>
      <div className="sa-score-team away"><ClubMark club={away}/><strong>{away.name}</strong></div>
    </section>
    <div className="sa-match-grid">
      <section className="sa-ice-card">
        <Rink frame={frame} home={home} away={away} speed={speed}/>
        <div className="sa-progress"><span style={{width:(index/(match.frames.length-1)*100)+"%"}}/></div>
        <div className="sa-controls">
          <button className="primary" disabled={last} onClick={()=>setPlaying(p=>!p)}>{playing&&!last?<Pause size={17}/>:<Play size={17}/>} {playing&&!last?"Pause":"Play match"}</button>
          <label>Speed <select value={speed} onChange={e=>setSpeed(+e.target.value)}>{[8,24,60,120].map(s=><option key={s} value={s}>{s}×</option>)}</select></label>
          <button disabled={last} onClick={()=>{setPlaying(false);setIndex(match.frames.length-1)}}><FastForward size={17}/> Skip to result</button>
          {last&&<button className="primary" onClick={onRecord}>Record result</button>}
        </div>
        <p className="sa-muted">2D tactical representation · positions are illustrative, not a physics replay.</p>
      </section>
      <div className="sa-side">
        <section className="sa-panel"><h2>Match stats</h2><div className="sa-stat-row"><strong>{frame.homeShots}</strong><span>Shots on goal</span><strong>{frame.awayShots}</strong></div><div className="sa-stat-bar"><span style={{width:(frame.homeShots+frame.awayShots?frame.homeShots/(frame.homeShots+frame.awayShots)*100:50)+"%",background:home.color}}/><span style={{background:away.color}}/></div><div className="sa-stat-row"><strong>{frame.home}</strong><span>Goals</span><strong>{frame.away}</strong></div></section>
        <section className="sa-panel sa-events"><h2>Goal log</h2>{goals.length?goals.map((g,i)=><div key={g.time+"-"+i}><strong>{g.period===4?"OT":g.period===5?"SO":"P"+g.period} {clock(g.remaining)}</strong><span>{g.text}</span></div>):<p className="sa-muted">No goals yet.</p>}</section>
      </div>
    </div>
  </main>;
}
const initial = () => { try { return {career:readCareer(localStorage.getItem(careerKey)),error:""}; } catch {return {career:null,error:"The saved career could not be read. It is preserved until you explicitly start a new one."};} };
export function Standalone({onBack}:{onBack?:()=>void}) {
  const [state,setState]=useState(initial);
  const career=state.career;
  const [clubId,setClubId]=useState(availableClubs()[0].id);
  const [page,setPage]=useState<"Career"|"Roster"|"Standings">("Career");
  const [match,setMatch]=useState<{fixture:Fixture;match:Match}|null>(null);
  const [error,setError]=useState("");
  const importFile=useRef<HTMLInputElement>(null);
  function save(c:Career) {
    try { localStorage.setItem(careerKey,JSON.stringify(c)); setState({career:c,error:""});setError("");return true; }
    catch {setError("Could not save the career. No changes were recorded.");return false;}
  }
  function exportCareer() {
    if(!career)return;
    const url=URL.createObjectURL(new Blob([JSON.stringify(career,null,2)],{type:"application/json"}));
    const link=document.createElement("a");link.href=url;link.download="blue-line-career.json";link.click();
    window.setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  async function importCareer(file?:File) {
    if(!file)return;
    try {
      if(file.size>5*1024*1024)throw Error("Career file exceeds 5 MB.");
      const restored=readCareer(await file.text());
      if(!restored)throw Error("Empty career file.");
      if((career||state.error)&&!window.confirm("Replace the current standalone career with this file?"))return;
      if(save(restored))setPage("Career");
    } catch(e) {setError("Career import rejected: "+String(e));}
  }
  const controlled = career?.clubs.find(c=>c.id===career.controlled);
  const day = career?nextDay(career):null;
  const club=(id:string)=>career!.clubs.find(c=>c.id===id)!;
  const schedule=career?.fixtures.filter(f=>f.home===career.controlled||f.away===career.controlled)??[];
  const records=career?standings(career):[];
  const own=records.find(r=>r.clubId===career?.controlled);
  return <div className="sa-app">
    <input ref={importFile} type="file" accept="application/json,.json" hidden onChange={e=>{void importCareer(e.target.files?.[0]);e.target.value="";}}/>
    <header className="sa-header"><div className="sa-brand"><div className="sa-brand-symbol">BL</div><div><strong>BLUE LINE</strong><span>CAREER MODE</span></div></div><div className="sa-header-actions">{controlled&&<><ClubMark club={controlled}/><strong>{controlled.name}</strong></>}{onBack&&<button onClick={()=>{if(!match||window.confirm("Leave this match without recording its result?"))onBack();}}>Companion mode</button>}</div></header>
    {(state.error||error)&&<div className="sa-error" role="alert">{error||state.error}</div>}
    {!career?<main className="sa-main sa-start"><div className="sa-start-heading"><small>STANDALONE CAREER</small><h1>Build your own hockey legacy.</h1><p>Choose a club in an original six-team league. Manage your roster strategy, follow the season and watch matches without launching another game.</p></div><section className="sa-panel"><h2>Choose your club</h2><div className="sa-clubs">{availableClubs().map(c=><button key={c.id} className={clubId===c.id?"sa-chosen":""} aria-pressed={clubId===c.id} onClick={()=>setClubId(c.id)}><ClubMark club={c}/><strong>{c.name}</strong></button>)}</div><button className="primary" onClick={()=>{if(!state.error||window.confirm("Replace unreadable standalone career data?"))save(newCareer(clubId,Date.now()>>>0));}}>Start career</button> <button onClick={()=>importFile.current?.click()}>Import career</button></section></main>
    :match?<Spectator career={career} fixture={match.fixture} match={match.match} onBack={()=>setMatch(null)} onRecord={()=>{try{if(save(commitResult(career,match.fixture,match.match.result)))setMatch(null);}catch(e){setError(String(e));}}}/>
    :<main className="sa-main">
      <div className="sa-title"><div><small>SEASON 1</small><h1>{page==="Career"?"Club headquarters":page}</h1></div><span className="sa-round">{day?"Round "+day+" / "+career.fixtures.at(-1)!.day:"Season complete"}</span></div>
      <div className="sa-nav">{([["Career",CalendarDays],["Roster",Users],["Standings",Trophy]] as const).map(([label,Icon])=><button key={label} aria-current={page===label?"page":undefined} onClick={()=>setPage(label)}><Icon size={17}/>{label}</button>)}</div>
      {page==="Career"&&<>
        <div className="sa-kpis"><section><span>RECORD</span><strong>{own?.w}-{own?.l}-{own?.otl}</strong></section><section><span>LEAGUE POSITION</span><strong>#{records.findIndex(r=>r.clubId===career.controlled)+1}</strong></section><section><span>POINTS</span><strong>{own?.pts}</strong></section><section><span>GOAL DIFFERENTIAL</span><strong>{(own?.gf??0)-(own?.ga??0)}</strong></section></div>
        <div className="sa-career-grid">
          <section className="sa-panel"><div className="sa-panel-title"><h2>{day?"Round "+day+" fixtures":"Season complete"}</h2><button disabled={day===null} onClick={()=>save(completeDay(career))}>Simulate remaining round</button></div>
            {career.fixtures.filter(f=>f.day===day).map(f=>{const result=career.results.find(r=>r.fixtureId===f.id);return <div key={f.id} className="sa-fixture"><div><ClubMark club={club(f.home)}/><span>{club(f.home).name}</span></div><strong>{result?result.home+" – "+result.away:"vs"}</strong><div><ClubMark club={club(f.away)}/><span>{club(f.away).name}</span></div><button disabled={!!result} onClick={()=>setMatch({fixture:f,match:simulate(career,f)})}>{result?"Played":"Watch match"}</button></div>})}
            {!day&&<p>All regular-season fixtures have been completed. View the final standings.</p>}
          </section>
          <section className="sa-panel"><h2><Settings2 size={18}/> Tactical approach</h2><p className="sa-muted">Changes apply to future fixtures.</p><div className="sa-tactics">{(["Balanced","Pressure","Counter"] as Tactic[]).map(t=><button key={t} aria-pressed={career.tactics[career.controlled]===t} onClick={()=>save(setTactic(career,t))}><strong>{t}</strong><span>{t==="Balanced"?"Standard possession and shot selection.":t==="Pressure"?"More offensive-zone time and attempts; more risk.":"Fewer attacks; improved finishing opportunities."}</span></button>)}</div></section>
        </div>
        <section className="sa-panel"><h2>Club schedule</h2><table><thead><tr><th>Round</th><th>Opponent</th><th>Venue</th><th>Result</th></tr></thead><tbody>{schedule.map(f=>{const home=f.home===career.controlled;const opponent=club(home?f.away:f.home);const r=career.results.find(r=>r.fixtureId===f.id);return <tr key={f.id}><td>{f.day}</td><td>{opponent.name}</td><td>{home?"Home":"Away"}</td><td>{r?(home?r.home+"–"+r.away:r.away+"–"+r.home)+" "+r.finish:"Scheduled"}</td></tr>})}</tbody></table></section>
      </>}
      {page==="Roster"&&<section className="sa-panel"><h2>{controlled?.name} roster</h2><table><thead><tr>{["Player","Pos","Age","OVR","Offense","Defense","Skating","Salary","Years","Goals"].map(x=><th key={x}>{x}</th>)}</tr></thead><tbody>{career.players.filter(p=>p.clubId===career.controlled).map(p=><tr key={p.id}><td>{p.name}</td><td>{p.position}</td><td>{p.age}</td><td>{overall(p)}</td><td>{p.offense}</td><td>{p.defense}</td><td>{p.skating}</td><td>${p.salary.toLocaleString()}</td><td>{p.years}</td><td>{career.results.flatMap(r=>r.goals).filter(g=>g.playerId===p.id).length}</td></tr>)}</tbody></table></section>}
      {page==="Standings"&&<section className="sa-panel"><h2>League standings</h2><table><thead><tr>{["#","Club","GP","W","L","OTL","PTS","GF","GA"].map(x=><th key={x}>{x}</th>)}</tr></thead><tbody>{records.map((r,i)=><tr key={r.clubId} className={r.clubId===career.controlled?"selected":""}><td>{i+1}</td><td><ClubMark club={club(r.clubId)}/> {club(r.clubId).name}</td>{[r.gp,r.w,r.l,r.otl,r.pts,r.gf,r.ga].map((v,i)=><td key={i}>{v}</td>)}</tr>)}</tbody></table></section>}
      <footer className="sa-footer"><span>Career saved locally · Original prototype · 10-round regular season</span><div className="sa-footer-actions"><button onClick={exportCareer}>Export career</button><button onClick={()=>importFile.current?.click()}>Import career</button><button onClick={()=>{if(window.confirm("Start over? This replaces this standalone career only.")){if(save(newCareer(career.controlled,Date.now()>>>0)))setPage("Career");}}}>Restart career</button></div></footer>
    </main>}
  </div>;
}

