import Skeleton from '../components/Skeleton.jsx';
import ComingSoon from '../components/ComingSoon.jsx';
import {useEffect,useMemo,useState} from 'react';
import {Search} from 'lucide-react';
import {DashboardNav} from './Dashboard.jsx';
import './dashboard.css';
import Community from './Community.jsx';
import Fixtures from '../fixtures/Fixtures.jsx';
export function filterGroups(groups,query){const terms=query.toLocaleLowerCase().trim().replace(/\b(vs?\.?|versus)\b/g,' ').split(/\s+/).filter(Boolean);return groups.filter(g=>{let text=[g.name,g.competition,g.home,g.away].filter(Boolean).join(' ').toLocaleLowerCase();return terms.every(term=>text.includes(term))})}
export default function Groups(props){
 if(import.meta.env.VITE_COMMUNITIES_ENABLED==='true')return <Community {...props}/>;
 return <UnavailableGroups {...props}/>;
}
function UnavailableGroups({navigate}){
 const [query,setQuery]=useState('');const [result,setResult]=useState({loading:true});const [showFixtures,setShowFixtures]=useState(false);
 useEffect(()=>{const c=new AbortController();fetch('/api/groups',{signal:c.signal}).then(async r=>{if(!r.ok)throw Error(r.status===503?'not_ready':'unavailable');let data=await r.json();if(!Array.isArray(data.groups))throw Error('unavailable');setResult({groups:data.groups})}).catch(e=>{if(e.name!=='AbortError')setResult({error:e.message==='not_ready'?'not_ready':'unavailable'})});return()=>c.abort()},[]);
 const groups=useMemo(()=>filterGroups(result.groups||[],query),[result.groups,query]);
 if(showFixtures)return <Fixtures navigate={navigate} onHome={()=>setShowFixtures(false)}/>;
 return <main className="dash"><header className="dash-header"><button className="dash-logo" onClick={()=>navigate('/dashboard')}><img className="dash-brand-image" src="/fanger-logo.png" alt="" aria-hidden="true"/>FANGER<span>.</span></button><DashboardNav navigate={navigate} active="group"/></header><div className="dash-main groups-main"><p className="dash-kicker">THE COMMUNITY / DISCOVER</p><h1>Football is better<br/><em>together.</em></h1><p>Find a conversation about the clubs, matches and stories you care about.</p><p className="groups-notice">FANGER is currently starting with selected major clubs and major fixtures. Some clubs and matches are not available yet. We're expanding coverage.</p>{result.loading?<Skeleton label="Loading conversations…"/>:result.error?<ComingSoon variant="groups"/>:<><label className="groups-search"><Search size={20}/><span className="sr-only">Search groups and matches</span><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search clubs, fixtures or competitions"/></label><button className="community-fixtures-link" type="button" onClick={()=>setShowFixtures(true)}>Browse football fixtures</button><Fixtures embedded navigate={navigate} onHome={()=>{}}/><section aria-live="polite"><h2>Explore conversations</h2>{groups.length===0?<div className="groups-message">No groups match your search.</div>:groups.map(g=><article key={g.id} className="groups-message"><strong>{g.name}</strong><p>{g.competition||'Football conversation'}</p><span>Joining is not available yet.</span></article>)}</section></>}</div></main>
}
