import Skeleton from '../components/Skeleton.jsx';
import {useCallback,useEffect,useRef,useState} from 'react';
import {supabase} from '../lib/supabase.js';
import {DashboardNav} from './Dashboard.jsx';
import Fixtures from '../fixtures/Fixtures.jsx';
import MatchCentre from '../fixtures/MatchCentre.jsx';
import DiscussionHeader from '../fixtures/DiscussionHeader.jsx';
import './dashboard.css';

// Opt-in only after the community migration, Realtime and security gates are reviewed.
export default function Community({navigate,active=true}){
 const [groups,setGroups]=useState([]),[selected,setSelected]=useState(null),[messages,setMessages]=useState([]),[body,setBody]=useState(''),[status,setStatus]=useState('Loading communities…'),[uid,setUid]=useState(null),[pending,setPending]=useState(false);
 const selectedRef=useRef(null),streamRef=useRef(null),scrollTimer=useRef(null),restoredRef=useRef(null);selectedRef.current=selected?.id||null;
 const [groupState,setGroupState]=useState({});
 const [showFixtures,setShowFixtures]=useState(false),[fixture,setFixture]=useState(null),[matchCentre,setMatchCentre]=useState(false);
 const discover=useCallback(async()=>{
  if(!supabase){setStatus('Community service is unavailable.');return}
  try {
  const {data:{session},error:sessionError}=await supabase.auth.getSession();
  if(sessionError||!session?.user?.id){setStatus('Sign in through FANGER before opening communities.');return}
  setUid(session.user.id);const {data,error}=await supabase.rpc('football_discover');
  if(error||!Array.isArray(data)){setStatus('Community service is unavailable.');return}
  const archives=await supabase.rpc('football_my_archives');const all=archives.error||!Array.isArray(archives.data)?data:[...data,...archives.data];
  const stateResult=await supabase.rpc('football_my_group_state');if(!stateResult.error&&Array.isArray(stateResult.data))setGroupState(Object.fromEntries(stateResult.data.map(row=>[row.group_id,row])));
  setGroups(all);const target=sessionStorage.getItem('fanger-open-football-room')||localStorage.getItem('fanger-last-football-group');if(target){sessionStorage.removeItem('fanger-open-football-room');const found=all.find(g=>g.id===target&&g.joined);if(found){setSelected(found);try{const saved=JSON.parse(sessionStorage.getItem('fanger-open-fixture')||'null');if(saved&&String(saved.id)===String(found.fixture_id))setFixture(saved)}catch{}sessionStorage.removeItem('fanger-open-fixture');localStorage.setItem('fanger-last-football-group',found.id)}}setStatus(archives.error?'Archived conversations could not be loaded.':'');
  } catch { setStatus('Community service is unavailable. Please try again later.'); }
 },[]);
 useEffect(()=>{if(active)discover()},[discover,active]);
 const history=useCallback(async(group)=>{
  try { const {data,error}=await supabase.from('football_group_messages').select('id,group_id,sender_id,body,created_at').eq('group_id',group).order('created_at',{ascending:false}).order('id',{ascending:false}).limit(100);
  if(selectedRef.current!==group)return;
  if(error){setStatus('Messages could not be loaded.');return}setMessages(data.reverse());
  } catch {if(selectedRef.current===group)setStatus('Messages could not be loaded.');}
 },[]);
 useEffect(()=>{
  if(!selected?.joined||!supabase)return;
  if(selected.archived){history(selected.id);setStatus('This match discussion is archived. Its history is read-only.');return}
  let active=true;history(selected.id);setStatus('Connecting to updates…');
  const channel=supabase.channel(`football:${selected.id}`).on('postgres_changes',{event:'*',schema:'public',table:'football_group_messages',filter:`group_id=eq.${selected.id}`},()=>{if(active)history(selected.id)}).subscribe(s=>{if(active)setStatus(s==='SUBSCRIBED'?'':s==='CHANNEL_ERROR'||s==='TIMED_OUT'||s==='CLOSED'?'Live updates unavailable. Reopen the group to refresh.':'Connecting to updates…')});
  return()=>{active=false;supabase.removeChannel(channel);setMessages([])};
 },[selected?.id,selected?.joined,selected?.archived,history]);
 useEffect(()=>{restoredRef.current=null;return()=>clearTimeout(scrollTimer.current)},[selected?.id]);
 useEffect(()=>{
  const box=streamRef.current,saved=groupState[selected?.id];if(!active||!box||!messages.length||restoredRef.current===selected?.id)return;
  restoredRef.current=selected.id;
  const node=[...box.querySelectorAll('[data-message-id]')].find(el=>el.dataset.messageId===saved?.scroll_message_id);
  if(node)box.scrollTop+=node.getBoundingClientRect().top-box.getBoundingClientRect().top-(saved.scroll_offset||0);
 },[active,messages,selected?.id,groupState]);
 function saveScroll(){
  clearTimeout(scrollTimer.current);if(!active||!selected?.joined||document.visibilityState!=='visible')return;const groupId=selected.id;
  scrollTimer.current=setTimeout(async()=>{const box=streamRef.current;if(!box||document.visibilityState!=='visible'||selectedRef.current!==groupId)return;
   const items=[...box.querySelectorAll('[data-message-id]')],rect=box.getBoundingClientRect();if(!items.length)return;
   const atBottom=box.scrollHeight-box.scrollTop-box.clientHeight<24;
   const item=atBottom?items.at(-1):items.find(el=>el.getBoundingClientRect().bottom>=rect.top)||items[0];
   const offset=Math.max(-50000,Math.min(50000,Math.round(item.getBoundingClientRect().top-rect.top)));
   const saved=await supabase.rpc('football_save_position',{p_group:groupId,p_message:item.dataset.messageId,p_offset:offset,p_mark_read:atBottom});
   if(!saved.error&&atBottom){const state=await supabase.rpc('football_my_group_state');if(!state.error&&Array.isArray(state.data))setGroupState(Object.fromEntries(state.data.map(row=>[row.group_id,row])))}
  },400);
 }
 async function membership(group,join){if(pending||!supabase)return;setPending(true);try{const {error}=await supabase.rpc('football_membership',{p_group:group.id,p_join:join});if(error)throw error;await discover();if(join)localStorage.setItem('fanger-last-football-group',group.id);else localStorage.removeItem('fanger-last-football-group');setSelected(join?{...group,joined:true}:null)}catch{setStatus('Membership could not be updated. The discussion may be closed or unavailable.')}finally{setPending(false)}}
 async function send(e){e.preventDefault();if(pending||!body.trim()||!selected?.joined)return;if(!globalThis.crypto?.randomUUID){setStatus('Secure message creation is unavailable.');return}setPending(true);const text=body.trim(),id=crypto.randomUUID();try{const {error}=await supabase.rpc('football_send',{p_group:selected.id,p_client_id:id,p_body:text});if(error)throw error;setBody('');await history(selected.id)}catch{setStatus('Message could not be confirmed. Refresh before retrying.')}finally{setPending(false)}}
 async function report(id){const reason=window.prompt('Why are you reporting this message?');if(!reason?.trim())return;try{const {error}=await supabase.rpc('football_report',{p_message:id,p_reason:reason.trim()});setStatus(error?'Report could not be submitted.':'Report submitted.')}catch{setStatus('Report could not be submitted.')}}
 if(showFixtures)return <Fixtures navigate={navigate} onHome={()=>setShowFixtures(false)} onOpenRoom={(room,match)=>{setFixture(match);setSelected(room);setShowFixtures(false);setMatchCentre(false);localStorage.setItem('fanger-last-football-group',room.id)}}/>;
 if(matchCentre&&selected?.kind==='fixture')return <main className="fixtures-page"><MatchCentre fixture={fixture||{id:selected.fixture_id}} stale={true} onBack={()=>setMatchCentre(false)} backLabel="Back to discussion"/></main>;
 return <main className="dash">{selected?<DashboardNav navigate={navigate} active="group"/>:<header className="dash-header"><button className="dash-logo" onClick={()=>navigate('/dashboard')}><img className="dash-brand-image" src="/fanger-logo.png" alt="" aria-hidden="true"/>FANGER<span>.</span></button><DashboardNav navigate={navigate} active="group"/></header>}<div className={`dash-main groups-main ${selected?'discussion-view':''}`}>{!selected&&<><p className="dash-kicker">THE COMMUNITY / DISCOVER</p><h1>Football is better<br/><em>together.</em></h1><p className="groups-notice">FANGER is currently starting with selected major clubs and major fixtures. Some clubs and matches are not available yet. We're expanding coverage.</p>{status==='Loading communities…'?<Skeleton label={status}/>:status&&<p role="status">{status}</p>}</>}{!selected?<section><button className="community-fixtures-link" type="button" onClick={()=>setShowFixtures(true)}>Browse football fixtures</button><h2>Explore conversations</h2><Fixtures embedded navigate={navigate} onHome={()=>{}} onOpenRoom={(room,match)=>{setFixture(match);setSelected(room);setMatchCentre(false);localStorage.setItem('fanger-last-football-group',room.id)}}/>{groups.length===0&&!status&&<p>No communities are available yet.</p>}{groups.map(g=><article key={g.id} className="groups-message"><strong>{g.name}</strong><p>{g.archived?'Archived match':g.kind==='fixture'?'Match conversation':'Football community'} · {g.member_count} members{Number(groupState[g.id]?.unread_count)>0?` · ${groupState[g.id].unread_count} unread`:''}</p><button onClick={()=>{setFixture(null);setSelected(g);if(g.joined)localStorage.setItem('fanger-last-football-group',g.id)}}>Open</button></article>)}</section>:<section className="discussion-room">{selected.kind==='fixture'?<DiscussionHeader fixture={fixture} room={selected} onOpen={()=>setMatchCentre(true)}/>:<h2>{selected.name}</h2>}<div className="discussion-toolbar"><button onClick={()=>{localStorage.removeItem('fanger-last-football-group');setFixture(null);setSelected(null)}}>← All communities</button>{selected.joined&&<button disabled={pending} onClick={()=>membership(selected,false)}>Leave group</button>}</div>{status&&<p role="status" className="discussion-status">{status}</p>}{selected.kind==='fixture'&&<p className="discussion-window">Matchday: 00:00 to the following midnight, Africa/Lagos. The server decides whether joining and sending are available.</p>}{selected.joined?<><div ref={streamRef} onScroll={saveScroll} className="community-stream" aria-live="polite">{messages.length===0&&<p className="discussion-empty">No messages to show. History may still be loading or unavailable.</p>}{messages.map(m=><article key={m.id} data-message-id={m.id} className="groups-message"><strong>{m.sender_id===uid?'You':'Community member'}</strong><p>{m.body}</p><time>{new Date(m.created_at).toLocaleString()}</time>{m.sender_id!==uid&&<button onClick={()=>report(m.id)}>Report</button>}</article>)}</div>{!selected.archived&&<form onSubmit={send} className="discussion-composer"><label>Message <input maxLength={1000} value={body} onChange={e=>setBody(e.target.value)}/></label><button disabled={pending||!body.trim()}>Send</button></form>}</>:<button disabled={pending} onClick={()=>membership(selected,true)}>Join group</button>}</section>}</div></main>;
}
