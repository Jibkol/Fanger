import {useEffect,useState} from 'react';
import {supabase} from '../lib/supabase.js';
import {localBounds,localDate,localTime} from './local-time.js';
import {fixtureStatus} from './status.js';
import {matchDetails} from './matchDetails.js';

// Read-only match following. No membership or chat state belongs here.
// Until the live-detail feed is implemented, show only cached fixture data and
// explicitly identify missing detail; never manufacture match events or a clock.
export default function MatchCentre({fixture,updatedAt,stale,onBack,backLabel='Back to fixtures'}){
 const [state,setState]=useState({fixture,updatedAt,stale});
 useEffect(()=>{
  let active=true,controller=null;async function refresh(){
   if(!supabase||!fixture.kickoff)return;controller?.abort();controller=new AbortController();
   try{const query=new URLSearchParams(localBounds(localDate(new Date(fixture.kickoff))));
    const {data,error}=await supabase.functions.invoke(`fixture-read?${query}`,{method:'GET',signal:controller.signal});
    if(!active)return;const match=Array.isArray(data?.fixtures)?data.fixtures.find(x=>x.id===fixture.id):null;
    if(error||!match){setState(s=>({...s,unavailable:true}));return}
    setState({fixture:match,updatedAt:data.updatedAt,stale:data.stale,unavailable:false});
   }catch{if(active)setState(s=>({...s,unavailable:true}))}
  }
  const timer=setInterval(refresh,30000);return()=>{active=false;controller?.abort();clearInterval(timer)};
 },[fixture.id,fixture.kickoff]);
 const f=state.fixture,hasScore=Number.isInteger(f.score?.home)&&Number.isInteger(f.score?.away),details=matchDetails(f);
 return <section className="fixtures-wrap" aria-label="Match centre">
  <button className="fixtures-back" onClick={onBack}>← {backLabel}</button>
  <p className="fixtures-eyebrow">MATCH CENTRE</p><h1>{f.home?.name||'Home team unavailable'} <span>vs</span> {f.away?.name||'Away team unavailable'}</h1>
  <p>{f.competition?.name||'Competition unavailable'} · {f.kickoff?`${localDate(new Date(f.kickoff))} ${localTime(f.kickoff)}`:'Kickoff unavailable'}</p>
  <div className="fixtures-message" role="status"><strong>{hasScore?`${f.score.home} – ${f.score.away}`:'Score unavailable'}</strong><p>{fixtureStatus(f)}</p>
   <p>{state.updatedAt?`Fixture cache updated ${new Date(state.updatedAt).toLocaleString()}.`:'Update time unavailable.'} {state.stale||state.unavailable?'Information may be out of date.':''}</p>
  </div>
  <div className="match-detail-grid">
   <section className="fixtures-message" aria-labelledby="match-stats"><h2 id="match-stats">Statistics</h2>{details.stats.length?<dl>{details.stats.map((item,i)=><div key={i}><dt>{item.label}</dt><dd>{item.value}</dd></div>)}</dl>:<p>Statistics are unavailable for this match.</p>}</section>
   <section className="fixtures-message" aria-labelledby="match-events"><h2 id="match-events">Events</h2>{details.events.length?<ol>{details.events.map((item,i)=><li key={i}>{item.minute&&<strong>{item.minute} </strong>}{item.description}</li>)}</ol>:<p>Match events are unavailable.</p>}</section>
   <section className="fixtures-message" aria-labelledby="match-lineups"><h2 id="match-lineups">Lineups</h2>{details.lineups.length?<ul>{details.lineups.map((name,i)=><li key={i}>{name}</li>)}</ul>:<p>Lineups are unavailable.</p>}</section>
  </div>
 </section>;
}
