import {fixtureStatus} from './status.js';
import {discussionState} from './discussionState.js';

export default function DiscussionHeader({fixture,room,onOpen}){
 const discussion=discussionState(room);
 const knownTeams=fixture?.home?.name || fixture?.away?.name;
 const score=Number.isInteger(fixture?.score?.home)&&Number.isInteger(fixture?.score?.away)
   ? `${fixture.score.home} – ${fixture.score.away}` : 'Score unavailable';
 return <button type="button" className="match-discussion-header" onClick={onOpen} aria-label="Open match centre">
  <span className="match-discussion-caption">MATCH DISCUSSION · {discussion.label}</span>
  <span className="match-header-teams">{fixture?.home?.logo&&<img src={fixture.home.logo} alt="" referrerPolicy="no-referrer" onError={e=>{e.currentTarget.style.visibility='hidden'}}/>}<strong>{knownTeams?`${fixture?.home?.name||'Home team unavailable'} vs ${fixture?.away?.name||'Away team unavailable'}`:room?.name||'Match information unavailable'}</strong>{fixture?.away?.logo&&<img src={fixture.away.logo} alt="" referrerPolicy="no-referrer" onError={e=>{e.currentTarget.style.visibility='hidden'}}/>}</span>
  <span>{score} · {fixtureStatus(fixture)}</span>
  <small>{fixture?'Open Match Centre · fixture details may be out of date':'Open Match Centre · match details unavailable'}</small>
 </button>;
}
