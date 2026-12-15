import { useReducer, useRef } from 'react';
import { EMOJI, initialPreviewState, previewReducer } from './previewState.js';
import './preview.css';

function FanPanel({user, state, dispatch}) {
  const other = user === 'A' ? 'B' : 'A';
  const touch = useRef(null);
  const selected = state.messages.find(m => m.id === state.replies[user]);
  const quote = id => state.messages.find(m => m.id === id);
  const goTo = id => document.getElementById(`${user}-${id}`)?.scrollIntoView({behavior: 'smooth', block: 'center'});
  return <section className="preview-fan" aria-label={`User ${user} chat`}>
    <header><div><strong>User {user}</strong><small>Simulated conversation with User {other}</small></div><label><input type="checkbox" checked={state.online[user]} onChange={e => dispatch({type:'online',user,value:e.target.checked})}/> Online</label></header>
    <div className="preview-connection" role="status">{state.room === 'ended' ? 'Simulated conversation ended' : !state.online[user] ? 'Simulated offline — sending disabled' : !state.online[other] ? `User ${other} is simulated offline` : 'Both users simulated online'}</div>
    <div className="preview-messages" aria-label={`Messages for User ${user}`}>
      {!state.messages.length && <p className="preview-empty">Start the simulation with a message.</p>}
      {state.messages.map(m => <article id={`${user}-${m.id}`} key={m.id} className={`preview-bubble ${m.sender === user ? 'own' : ''}`}
        onTouchStart={e => { touch.current = {x:e.touches[0].clientX,y:e.touches[0].clientY}; }}
        onTouchEnd={e => { if (!touch.current) return; const dx=e.changedTouches[0].clientX-touch.current.x, dy=Math.abs(e.changedTouches[0].clientY-touch.current.y); touch.current=null; if(dx>65 && dx>dy*1.5) dispatch({type:'reply',user,id:m.id}); }}>
        <small>User {m.sender}</small>
        {m.replyTo && <button type="button" className="preview-quote" onClick={() => goTo(m.replyTo)} aria-label="Go to original message">↳ {quote(m.replyTo)?.body || 'Original unavailable'}</button>}
        <p>{m.body}</p>
        <div className="preview-actions"><button type="button" onClick={() => dispatch({type:'reply',user,id:m.id})}>Reply</button>
          <details><summary>React</summary><div className="preview-emojis">{EMOJI.map(emoji => <button key={emoji} type="button" aria-label={`React ${emoji}`} aria-pressed={m.reactions[user] === emoji} onClick={() => dispatch({type:'react',user,id:m.id,emoji})} disabled={!state.online[user] || state.room !== 'active'}>{emoji}</button>)}</div></details>
          <span aria-label="Reactions">{Object.values(m.reactions).filter(Boolean).join(' ')}</span></div>
      </article>)}
    </div>
    <p className="preview-typing" aria-live="polite">{state.online[other] && state.room === 'active' && state.drafts[other].trim() ? `User ${other} is typing… (simulated)` : '\u00a0'}</p>
    {selected && <div className="preview-reply">Replying to User {selected.sender}: {selected.body}<button type="button" onClick={() => dispatch({type:'reply',user,id:null})} aria-label="Cancel reply">×</button></div>}
    <form onSubmit={e => {e.preventDefault(); dispatch({type:'send',user});}}><label className="preview-sr-only" htmlFor={`draft-${user}`}>Message from User {user}</label><textarea id={`draft-${user}`} maxLength={2000} placeholder="Write a simulated message" value={state.drafts[user]} onChange={e => dispatch({type:'draft',user,value:e.target.value})}/><button type="submit" disabled={!state.online[user] || state.room !== 'active' || !state.drafts[user].trim()}>Send</button></form>
  </section>;
}
export default function TwoUserPreview() {
  const [state, dispatch] = useReducer(previewReducer, undefined, initialPreviewState);
  return <main className="preview-page"><div className="preview-top"><div><a href="/">← FANGER home</a><p className="preview-kicker">ISOLATED DEVELOPMENT PREVIEW</p><h1>One conversation. Two fans.</h1><p>Everything here is simulated in this page only. No Supabase, real users, persistence or production messaging.</p></div><div className="preview-controls"><button type="button" onClick={() => dispatch({type:'room',value:state.room === 'active' ? 'ended' : 'active'})}>{state.room === 'active' ? 'Simulate end' : 'Resume simulation'}</button><button type="button" onClick={() => dispatch({type:'reset'})}>Reset preview</button></div></div><div className="preview-grid">{['A','B'].map(user => <FanPanel key={user} user={user} state={state} dispatch={dispatch}/>)}</div><p className="preview-note">Use Reply or swipe right on a touch device. Offline, typing, delivery and room states are demonstrations, not evidence of live behaviour. Reload clears this preview.</p></main>;
}
