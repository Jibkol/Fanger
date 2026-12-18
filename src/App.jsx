import Skeleton from './components/Skeleton.jsx';
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUpRight, Check, CheckCheck, ChevronDown, LockKeyhole, Menu, Search, ShieldCheck, WifiOff, X, Flag } from 'lucide-react';
const OwnerPortal = lazy(() => import('./owner/OwnerPortal.jsx'));
const TrustCentre = lazy(() => import('./trust/TrustCentre.jsx'));
const Fixtures = lazy(() => import('./fixtures/Fixtures.jsx'));
const Dashboard = lazy(() => import('./dashboard/Dashboard.jsx'));
import TimeCreditRow from './timeCredit/TimeCreditRow.jsx';
import TimeCreditAdModal from './timeCredit/TimeCreditAdModal.jsx';
import { timeCredit, useTimeCredit } from './timeCredit/creditStore.js';
const Groups = lazy(() => import('./dashboard/Groups.jsx'));
import { saveProfileToCloud, deleteCloudProfile } from './lib/supabase.js';
import { clubStories, playerMoments } from './landingGalleryData.js';
import { GOAT_CHOICES } from './onboardingData.js';
import { FEATURED_CLUBS } from './featuredClubs.js';
import { chatThemeFor, chatTextColor } from './chatThemes.js';
import { supabase } from './lib/supabase.js';
import { mergeChatMessages } from './lib/chatMessages.js';
import { realtimeNotice, realtimeChannelState } from './lib/realtimeStatus.js';
import { isOwnerPath } from './lib/ownerRoutes.js';
import { screenForPath } from './lib/navigation.js';
import { acquireSingleFlight } from './lib/singleFlight.js';
import { isCurrentConversation } from './lib/conversationGuard.js';
import { messageAttempt } from './lib/messageAttempt.js';
import { messageFailureText } from './lib/messageErrors.js';
import { DEMONYMS, SUPPORTER_IDENTITIES, clubSupporterName, countryDisplay, countryFromName } from './lib/fanIdentity.js';
import {DashboardNav} from './dashboard/Dashboard.jsx';
import { summarizeReactions, nextReaction } from './lib/reactionUtils.js';
import { updateReplySwipe } from './lib/replySwipe.js';
import { FANGER_REACTIONS, loadFangerReactions, setFangerReaction, subscribeToFangerReactions, submitFangerReport, endFangerMatch, getFangerMatchPartner, getFangerSessionStatus, heartbeatFangerChat, openFangerTypingChannel, getFangerActiveCount, leaveFangerQueue, loadFangerMessages, lookupFangerChat, requestFangerMatch, sendFangerMessage, subscribeToFangerMessages } from './lib/chatService.js';


let partnerCatalogCache=null;
const loadPartnerCatalog=()=>partnerCatalogCache||(partnerCatalogCache=import('./clubCatalog.js').then(m=>m.CLUB_CATALOG).catch(()=>[]));
const normClub=v=>String(v||'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
const findCatalogClub=(name,catalog)=>{const n=normClub(name);return catalog?.find(c=>normClub(c.name)===n||normClub(c.sourceName)===n)||catalog?.find(c=>(c.aliases||[]).some(a=>normClub(a)===n))||null;};

function ProfilePage({profile,navigate,onEdit,onDelete}) {
  const [confirmDelete,setConfirmDelete]=useState(false);
  const club=profile?.club;
  const items=[['Favourite player',profile?.player],['Supporting for',profile?.years],['Greatest of all time',profile?.goat]];
  return <main className="fan-profile wrap">
    <button className="fp-back" onClick={()=>navigate('/dashboard')}><ArrowLeft size={16}/> Back to home</button>
    <div className="fp-heading"><div><p className="fp-kicker">YOUR CORNER OF FOOTBALL</p><h1>Your fan identity<span>.</span></h1><p>A little about the football that means the most to you.</p></div><button className="fp-edit" onClick={onEdit}>Edit identity <ArrowUpRight size={17}/></button></div>
    <section className="fp-hero" aria-label="Your club and supporter identity"><div className="fp-hero-copy"><p className="fp-kicker">THE CLUB YOU STAND WITH</p><h2>{club?.name||'Your club'}</h2><span className="fp-badge">{clubSupporterName(club?.name)}</span><p>One club. Your own football story.</p></div><div className="fp-crest">{club?.crest?<img src={club.crest} alt={`${club.name} crest`}/>:<span aria-hidden="true">F</span>}</div></section>
    <div className="fp-section-title"><div><p className="fp-kicker">THE DETAILS</p><h2>Your football story</h2></div><span>01 — 03</span></div>
    <div className="fp-grid">{items.map(([label,value],i)=><article className="fp-card" key={label}><span className="fp-number">0{i+1}</span><p>{label}</p><h3>{value||'Not added yet'}</h3></article>)}</div>
    <section className="fp-memory"><div><p className="fp-kicker">A MOMENT THAT STAYS WITH YOU</p><h2>Your football memory</h2></div><p>{profile?.why||'No memory added yet. Edit your identity to share one.'}</p></section>
    <p className="fp-privacy"><ShieldCheck size={16}/> Your identity is saved on this device. Cloud availability depends on the connected service.</p>
    <section className="fp-delete" aria-label="Delete profile"><div><p className="fp-kicker">YOUR DATA</p><h2>Delete profile</h2><p>Removes your fan identity and answers from this device, and from the cloud when the connected service allows it. This cannot be undone.</p></div>{confirmDelete?<div className="fp-delete-confirm" role="group" aria-label="Confirm profile deletion"><p>Delete your profile? This cannot be undone.</p><button type="button" className="fp-delete-yes" onClick={()=>onDelete?.()}>Yes, delete it</button><button type="button" className="fp-delete-no" onClick={()=>setConfirmDelete(false)}>Keep my profile</button></div>:<button type="button" className="fp-delete-trigger" onClick={()=>setConfirmDelete(true)}>Delete profile</button>}</section>
  </main>;
}

function Brand({ inverse = false }) { return <span className={`brand ${inverse ? 'brand-inverse' : ''}`}><img className="brand-logo-image" src="/fanger-logo.png" alt="" aria-hidden="true"/><span>FANGER<span className="brand-dot">.</span></span></span>; }
function Crest({ club, large = false }) { return club?.crest ? <img className={`crest-image ${large ? 'crest-image-lg' : ''}`} src={club.crest} alt={`${club.name} authentic crest`}/> : <span className={`crest-empty ${large ? 'crest-empty-lg' : ''}`} aria-label={`Authentic ${club?.name || 'club'} crest unavailable locally`}/>; }
export default function App() {
  const [screen, setScreen] = useState(() => {let valid=false;try{valid=!!JSON.parse(localStorage.getItem('fanger-profile')||'null')?.club}catch{};if(valid&&window.location.pathname==='/')history.replaceState({},'', '/dashboard');return screenForPath(window.location.pathname,valid)});
  const [profile, setProfile] = useState(() => { try { return JSON.parse(localStorage.getItem('fanger-profile') || 'null'); } catch { return null; } });
  const [draft, setDraft] = useState({club:null, country:'', player:'', goat:'', years:'', why:'', nickname:''});
  const [editingIdentity,setEditingIdentity]=useState(false);
  const [online, setOnline] = useState(navigator.onLine);
  const [installPrompt, setInstallPrompt] = useState(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [banner, setBanner] = useState('');
  const [openedChat,setOpenedChat]=useState(false);
  const [openedGroups,setOpenedGroups]=useState(false);
  useEffect(()=>{if(screen==='chat')setOpenedChat(true);if(screen==='group')setOpenedGroups(true);},[screen]);

  useEffect(() => {
    const up = () => setOnline(true), down = () => setOnline(false);
    const install = e => { e.preventDefault(); setInstallPrompt(e); };
    window.addEventListener('online', up); window.addEventListener('offline', down); window.addEventListener('beforeinstallprompt', install);
    return () => { window.removeEventListener('online', up); window.removeEventListener('offline', down); window.removeEventListener('beforeinstallprompt', install); };
  }, []);
  useEffect(() => { if (!banner) return; const id=setTimeout(()=>setBanner(''),3200); return ()=>clearTimeout(id); }, [banner]);
  // One-time country backfill: profiles saved before the country columns existed
  // re-save once so the chat header can show the fan's country again.
  useEffect(() => {
    if (!profile || (!profile.country && !profile.countryIdentity)) return;
    if (localStorage.getItem('fanger-country-synced-v1')) return;
    let alive = true;
    saveProfileToCloud(profile).then(r => { if (alive && r?.ok) localStorage.setItem('fanger-country-synced-v1', '1'); });
    return () => { alive = false; };
  }, [profile]);
  useEffect(() => {
    const ownerPath = isOwnerPath(window.location.pathname);
    if (screen === 'owner' && !ownerPath) history.pushState({}, '', '/owner-portal');
    else if (screen !== 'owner' && ownerPath) history.pushState({}, '', '/');
    if (screen !== 'owner' && screen !== 'trust' && window.location.hash) history.replaceState(null, '', window.location.pathname);
  }, [screen]);
  useEffect(() => {
    const syncRoute = () => setScreen(screenForPath(window.location.pathname, !!localStorage.getItem('fanger-profile')));
    window.addEventListener('popstate', syncRoute);
    return () => window.removeEventListener('popstate', syncRoute);
  }, []);

  const navigate = (path) => { if (window.location.pathname !== path) history.pushState({}, '', path); setScreen(screenForPath(path, !!localStorage.getItem('fanger-profile'))); window.scrollTo(0, 0); };
  const startOnboarding = () => { setEditingIdentity(false);setDraft({club:null, country:'', player:'', goat:'', years:'', why:'', nickname:''}); setScreen('onboard'); };
  const editIdentity = () => { setDraft({club:profile?.club||null,country:profile?.country||'',player:profile?.player||'',goat:profile?.goat||'',years:profile?.years||'',why:profile?.why||'',nickname:profile?.nickname||''});setEditingIdentity(true);setScreen('onboard'); };
  const finishOnboarding = async () => {
    const person = {...draft, nickname: draft.nickname.trim() || clubSupporterName(draft.club?.name), createdAt: (editingIdentity&&profile?.createdAt)||new Date().toISOString()};
    try {
      localStorage.setItem('fanger-profile', JSON.stringify(person));
    } catch {
      return { ok: false, reason: 'local_save_failed' };
    }
    setProfile(person);
    navigate(editingIdentity?'/profile':'/dashboard');
    setEditingIdentity(false);
    // Privacy-safe fan count: one anonymous aggregate increment per device (club + country only).
    try {
      const clubName = person.club?.name || (typeof person.club === 'string' ? person.club : '');
      const countryLabel = (person.country && String(person.country).trim()) || person.countryIdentity || 'Unknown';
      if (supabase && clubName && !localStorage.getItem('fanger-fan-counted')) {
        localStorage.setItem('fanger-fan-counted', '1');
        supabase.rpc('register_fan_club_country', { p_club_name: clubName, p_country_label: countryLabel }).then(() => {}, () => {});
      }
    } catch { /* counting is optional and silent */ }
    const cloud = await saveProfileToCloud(person);
    if (cloud.ok) setBanner('Identity saved on this device. Supported profile fields synced; country stays on this device.');
    else if (cloud.reason === 'anonymous_auth_unavailable') setBanner('Saved in this browser only. Cloud sync could not be completed because anonymous sign-in is disabled.');
    else if (cloud.reason === 'not_configured') setBanner('Saved in this browser only. Cloud sync is not configured.');
    else setBanner('Saved in this browser only. Cloud sync failed; no cloud save was confirmed.');
    return { ok: true, cloud };
  };
  const resetProfile = async () => {
    const cloud = await deleteCloudProfile();
    localStorage.removeItem('fanger-profile'); localStorage.removeItem('fanger-active-session'); setProfile(null); setScreen('home');
    setBanner(cloud.ok ? 'Your fan identity was removed from this device and cloud profile.' : 'Local identity removed. Cloud deletion could not be confirmed.');
  };
  const installApp = async () => { if (!installPrompt) { setBanner('To install: open your browser menu and choose “Add to Home Screen”.'); return; } await installPrompt.prompt(); setInstallPrompt(null); };

  return <div className="app-shell" data-screen={screen}>
    {!online && <div className="offline-banner"><WifiOff size={15}/> Offline — your local profile is still available; chat preview needs a connection.</div>}
    {banner && <div className="toast" role="status"><Check size={16}/>{banner}<button onClick={()=>setBanner('')} aria-label="Dismiss"><X size={16}/></button></div>}
    {screen === 'home' && <Landing onStart={startOnboarding} onOwner={()=>setScreen('owner')} onInstall={installApp} onFixtures={()=>navigate('/fixtures')} onGroup={()=>navigate('/group-chat')} hasProfile={!!profile} onResume={()=>navigate('/chat')} menuOpen={menuOpen} setMenuOpen={setMenuOpen}/>}
    {screen === 'onboard' && <Onboarding draft={draft} setDraft={setDraft} editing={editingIdentity} onBack={()=>{setScreen(editingIdentity?'profile':'home');setEditingIdentity(false)}} onFinish={finishOnboarding}/>}
    {profile && ['chat','fixtures','profile'].includes(screen) && <DashboardNav navigate={navigate} active={screen}/>}
    {profile && (openedChat||screen==='chat') && <div hidden={screen!=='chat'}><Chat profile={profile} onHome={()=>navigate('/dashboard')}/></div>}
    {screen === 'fixtures' && <Suspense fallback={<Skeleton page label="Loading fixtures…"/>}><Fixtures navigate={navigate} onHome={()=>navigate('/dashboard')}/></Suspense>}
    {screen === 'dashboard' && <Suspense fallback={<Skeleton page label="Loading dashboard…"/>}><Dashboard profile={profile} navigate={navigate}/></Suspense>}
    {(openedGroups||screen==='group') && <div hidden={screen!=='group'}><Suspense fallback={<Skeleton page label="Loading groups…"/>}><Groups navigate={navigate} active={screen==='group'}/></Suspense></div>}
    {screen === 'profile' && <ProfilePage profile={profile} navigate={navigate} onEdit={editIdentity} onDelete={resetProfile}/>}
    {screen === 'trust' && <Suspense fallback={<Skeleton page label="Loading Trust Centre…"/>}><TrustCentre/></Suspense>}
    {screen === 'owner' && <Suspense fallback={<Skeleton page label="Loading FANGER Owner Command Centre…"/>}><OwnerPortal onHome={()=>setScreen('home')}/></Suspense>}
  </div>;
}

function Landing({onStart,onOwner,onInstall,onFixtures,onGroup,hasProfile,onResume,menuOpen,setMenuOpen}) {
  const cta = hasProfile ? onResume : onStart;
  const ctaLabel = hasProfile ? 'Find your next football friend' : 'Create your fan identity';
  return <main className="landing">
    <header className="site-header wrap">
      <a className="brand-link" href="#top" aria-label="Fanger home"><Brand/></a>
      <nav id="landing-navigation" className={`main-nav ${menuOpen?'nav-open':''}`} aria-label="Main navigation">
        <a href="/" aria-current="page">Home</a>
        <a href="/chat" onClick={e=>{e.preventDefault();setMenuOpen(false);hasProfile?onResume():onStart();}}>One-to-one chat</a>
        <a href="/fixtures" onClick={e=>{e.preventDefault();setMenuOpen(false);onFixtures();}}>Fixtures</a>
        <a href="/group-chat" onClick={e=>{e.preventDefault();setMenuOpen(false);onGroup();}}>Group chat <small>Coming soon</small></a>
        <a href="#how" onClick={()=>setMenuOpen(false)}>How it works</a>
        <a href="#safety" onClick={()=>setMenuOpen(false)}>A safer kind of stranger chat</a>
        <button className="nav-quiet" onClick={()=>{setMenuOpen(false);onInstall();}}>Install app <ArrowDown size={14}/></button>
      </nav>
      {menuOpen&&<button type="button" className="nav-backdrop" aria-label="Close menu" onClick={()=>setMenuOpen(false)}/>}
      <div className="header-actions">
        <button className="button button-dark button-small" onClick={cta}>{hasProfile?'Chat anonymously':'Find your people'}<ArrowUpRight size={15}/></button>
        <button className="menu-button" aria-label="Toggle menu" aria-controls="landing-navigation" aria-expanded={menuOpen} onClick={()=>setMenuOpen(!menuOpen)}>{menuOpen?<X/>:<Menu/>}</button>
      </div>
    </header>

    <section id="top" className="hero wrap" aria-labelledby="hero-title">
      <div className="hero-main">
        <div className="hero-copy">
          <div className="eyebrow"><span className="eyebrow-line"/> NOT JUST MATCHDAY PEOPLE <span className="eyebrow-number">01 / 04</span></div>
          <h1 id="hero-title">Football brings us together.<br/><em>The conversation can go anywhere.</em></h1>
          <p className="hero-deck">A global community for fans who have more to say than the final score. Meet one supporter at a time, talk football, culture, music, life—whatever feels like you, through a pseudonymous fan identity.</p>
          <div className="hero-footnote"><span className="footnote-mark">✳</span><span>One shared shirt.<br/>A thousand different stories.</span><span className="footnote-rule"/></div>
        </div>
        <div className="ball-stage" role="img" aria-label="An illustrated footballer juggling a football">
          <span className="ball-stage-kicker">THE GAME KEEPS MOVING</span>
          <img className="player-juggling-image" src="/images/landing-juggling-player.jpg" alt="" aria-hidden="true" width="736" height="1104" fetchpriority="high" decoding="async"/>
          <div className="ball-stage-caption"><span>ONE SHARED GAME</span><span>✳</span></div>
        </div>
      </div>
      <div className="hero-bottom-cta">
        {hasProfile ? <div className="hero-chat-choices" aria-label="Choose a conversation">
          <div className="hero-group-choice"><button className="button button-primary" onClick={onResume}>Find a Football Friend <ArrowRight size={17}/></button><span>Meet another football fan through anonymous one-to-one random chat.</span></div>
          <div className="hero-group-choice"><button className="button hero-group-button" onClick={onGroup}>Join a Group Chat <ArrowRight size={17}/></button><span>Connect with multiple football fans in a shared conversation. Coming soon.</span></div>
        </div> : <button className="button button-primary" onClick={cta}>{ctaLabel}<ArrowRight size={17}/></button>}
        <span className="microcopy"><LockKeyhole size={13}/> No email. No real name. Just your club.</span>
      </div>
      <div className="hero-index">01 <span>—</span> 04</div>
    </section>

    <section className="ticker" aria-label="Fanger values"><div className="ticker-track"><span>ONE FAN AT A TIME</span><i>✳</i><span>NO FOLLOWER COUNTS</span><i>✳</i><span>MORE THAN THE SCORE</span><i>✳</i><span>ONE FAN AT A TIME</span><i>✳</i><span>NO FOLLOWER COUNTS</span></div></section>

    <section className="gallery-section" aria-labelledby="gallery-title">
      <div className="gallery-heading wrap">
        <div><span className="section-kicker">THE GAME IS GLOBAL <span className="section-line"/></span><h2 id="gallery-title">Different ends.<br/><em>One shared language.</em></h2></div>
        <p>From the stands to the players who made the moments. Football stories belong to fans everywhere.</p>
      </div>
      <GalleryMarqueeRow label="Clubs, teams and fan culture" items={clubStories} direction="left"/>
      <GalleryMarqueeRow label="Players and unforgettable moments" items={playerMoments} direction="right"/>
      <p className="gallery-note wrap">Photography credits and license links are attached to every image. Images are locally hosted; credits: Wikimedia Commons contributors.</p>
    </section>

    <section id="how" className="how-section wrap"><div className="section-kicker"><span>02 / THE IDEA</span><span className="section-line"/></div><div className="how-grid"><h2>One game.<br/><em>Millions of voices.</em><br/>Find your people.</h2><div className="how-copy"><p>Pick the badge you carry. We’ll make space for a one-to-one chat with another fan. Football gets you through the door; the rest is up to you.</p><div className="how-points"><div><span className="point-num">01</span><span><b>Choose your colours</b><small>One club. A pseudonymous fan identity that stays yours on this device.</small></span></div><div><span className="point-num">02</span><span><b>Meet across the aisle</b><small>Live-service goal: introduce fans in under 5 seconds. Live matching availability depends on the connected service.</small></span></div><div><span className="point-num">03</span><span><b>Take the chat anywhere</b><small>Football is the common ground. Talk culture, music, daily life—or the match.</small></span></div></div></div></div><div className="quote-strip"><span>“</span><p>You can argue about the midfield and still ask how their day went.</p><span>FANGER FIELD NOTE — 01</span></div></section>
    <section id="safety" className="safety-section"><div className="wrap safety-inner"><div className="safety-icon"><ShieldCheck size={25}/></div><div><span className="section-kicker light">03 / YOUR SPACE, YOUR CALL</span><h2>Strangers, with<br/><em>the right boundaries.</em></h2><p>Fanger is designed around privacy, not promises of perfect anonymity. Your chat is not shown to other fans or used for ads. Leave any conversation when you choose. The real connection and safety systems are still being built.</p></div><div className="safety-note"><div className="safety-note-top"><span>THE GROUND RULES</span><span>✳</span></div><ul><li><Check size={15}/> No real name required</li><li><Check size={15}/> No ads inside conversations</li><li><Check size={15}/> Leave, anytime</li></ul><span className="safety-small">Local prototype — no live matching</span></div></div></section>
    <section className="cta-section wrap"><div><span className="section-kicker">04 / YOUR TURN</span><h2>Find your people.<br/><em>Keep your privacy.</em></h2></div><button className="button button-primary" onClick={cta}>{hasProfile?'Return to your identity':'Create your fan identity'}<ArrowRight size={17}/></button></section>
    <footer className="site-footer wrap"><Brand/><span>Made for the love of the game, and everything beyond it.</span><a href="/trust">Trust &amp; Privacy</a><span className="footer-copy">© 2026 Fanger.</span></footer>
  </main>;
}

function GalleryMarqueeRow({label,items,direction}) {
  return <div className={`gallery-row gallery-row-${direction}`} role="group" aria-label={label}>
    <div className="gallery-track">
      {[false,true].map(duplicate=><div className="gallery-set" key={`${label}-${duplicate?'duplicate':'primary'}`} aria-hidden={duplicate||undefined}>
        {items.map(item=><figure className="gallery-card" key={item.src}>
          <img src={`/images/fan-gallery/${item.src}`} alt={duplicate?'':item.alt} width="960" height="640" loading="lazy" decoding="async" aria-hidden={duplicate||undefined}/>
          <figcaption><span className="gallery-card-title">{item.title}</span><span className="gallery-credit"><a href={item.source} target="_blank" rel="noreferrer" tabIndex={duplicate?-1:undefined}>{item.creator}</a><span>·</span><a href={item.licenseUrl} target="_blank" rel="noreferrer" tabIndex={duplicate?-1:undefined}>{item.license}</a></span></figcaption>
        </figure>)}
      </div>)}
    </div>
  </div>;
}

function Onboarding({draft,setDraft,onBack,onFinish,editing=false}) {
  const [clubQuery,setClubQuery]=useState('');
  const [clubLimit,setClubLimit]=useState(60);
  const [clubCatalog,setClubCatalog]=useState([]);
  const [catalogError,setCatalogError]=useState('');
  const [errors,setErrors]=useState({});
  const [saving,setSaving]=useState(false);
  const [agreed,setAgreed]=useState(()=>{try{return Boolean(localStorage.getItem('fanger-terms-accepted-v1'));}catch{return false;}});
  const [saveError,setSaveError]=useState('');
  const [playerConfirmed,setPlayerConfirmed]=useState(false);
  useEffect(()=>{
    let active=true;
    import('./clubCatalog.js').then(({CLUB_CATALOG})=>{if(active)setClubCatalog(CLUB_CATALOG);}).catch(()=>{if(active)setCatalogError('The club list could not be loaded. Featured clubs remain available.');});
    return ()=>{active=false;};
  },[]);
  const availableClubs=clubCatalog.length?clubCatalog:FEATURED_CLUBS;
  const filteredClubs=useMemo(()=>{const norm=v=>String(v||'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase();return availableClubs.filter(c=>norm(`${c.name} ${c.sourceName||''} ${c.country} ${c.league||''} ${(c.aliases||[]).join(' ')}`).includes(norm(clubQuery.trim())));},[availableClubs,clubQuery]);
  const shownClubs=filteredClubs.slice(0,clubLimit);
  const clubSearchActive=Boolean(clubQuery.trim());
  const visibleClubResults=clubSearchActive?shownClubs:FEATURED_CLUBS;
  const update=(key,value)=>{setDraft(d=>({...d,[key]:value}));setErrors(e=>({...e,[key]:''}));setSaveError('');};
  const submit=async e=>{
    e.preventDefault();
    const next={};
    if(!draft.club)next.club='Choose one club to continue.';
    if(!draft.player.trim())next.player='Choose your favorite player to continue.';
    if(!draft.years)next.years='Choose how long you have supported your team.';
    if(!agreed)next.terms='Please agree to the Terms and Privacy Policy to continue.';
    setErrors(next);
    if(Object.keys(next).length){document.getElementById(`${Object.keys(next)[0]}-group`)?.focus();return;}
    try{if(!localStorage.getItem('fanger-terms-accepted-v1'))localStorage.setItem('fanger-terms-accepted-v1',new Date().toISOString());}catch{}
    setSaving(true);setSaveError('');
    try {
      const result=await onFinish();
      if(!result?.ok)setSaveError('We could not save your fan identity on this device. Please check browser storage settings and try again.');
    } catch {
      setSaveError('We could not save your fan identity. Please try again.');
    } finally {setSaving(false);}
  };
  const fieldError=key=>errors[key]?<p className="field-error" id={`${key}-error`} role="alert">{errors[key]}</p>:null;
  return <main className="onboard-page onboard-page-single">
    <header className="onboard-header wrap"><button className="brand-link plain" onClick={onBack} aria-label="Return to Fanger home"><Brand/></button><div className="onboard-step-label">YOUR FAN IDENTITY <span>•</span> ABOUT 2 MINUTES</div><button className="text-button" onClick={onBack}><X size={16}/> Exit setup</button></header>
    <form className="onboard-form" onSubmit={submit} noValidate>
      <div className="onboard-intro"><div className="section-kicker"><span className="eyebrow-line"/> BEFORE KICK-OFF <span className="section-line"/></div><h1>{editing?'Edit your fan identity.':'Set up your fan identity.'}</h1><p>Choose your club, favorite player, and support history. Add a GOAT and a memory if you like.</p></div>
      <section className="onboard-section" aria-labelledby="club-heading">
        <div className="question-head"><span className="question-num">01</span><div><span className="step-overline">CLUB · REQUIRED</span><h2 id="club-heading">Which club do you support?</h2><p>Choose one club. Search by club name, country, or alias.</p></div></div>
        <label className="search-field onboard-search"><Search size={18}/><input id="club-search" value={clubQuery} onChange={e=>{setClubQuery(e.target.value);setClubLimit(60);}} placeholder="Search clubs" aria-label="Search clubs"/></label>
        <div className="featured-label" aria-live="polite"><span>{clubSearchActive?'SEARCH RESULTS':'FEATURED CLUBS'}</span><span>{clubSearchActive?(clubCatalog.length?`${filteredClubs.length.toLocaleString()} found`:'Searching…'):'12 clubs'}</span></div>
        <div id="club-group" tabIndex={-1} className="featured-clubs" role="group" aria-label={clubSearchActive?'Club search results':'Featured football clubs'} aria-describedby={errors.club ? 'club-error' : undefined} aria-invalid={!!errors.club}>
          {visibleClubResults.map(c=><button type="button" key={c.id} className={`featured-club ${draft.club?.id===c.id?'selected':''}`} aria-pressed={draft.club?.id===c.id} onClick={()=>update('club',c)}>
            <ClubBadge club={c}/><span className="featured-club-name">{c.name}</span><small className="search-club-meta" aria-hidden="true">{c.country}</small>{draft.club?.id===c.id&&<Check size={16} className="club-selected-icon"/>}
          </button>)}
        </div>
        {clubSearchActive&&!clubCatalog.length&&!catalogError&&<Skeleton label="Searching clubs…" rows={2}/>}
        {clubSearchActive&&clubCatalog.length>0&&!filteredClubs.length&&<div className="empty-search club-empty-search">No club found. Try a different name, country or alias.</div>}
        {clubSearchActive&&clubCatalog.length>0&&filteredClubs.length>shownClubs.length&&<button type="button" className="show-more-clubs" onClick={()=>setClubLimit(limit=>Math.min(limit+60,filteredClubs.length))}>Show {Math.min(60,filteredClubs.length-shownClubs.length)} more results</button>}
        {catalogError&&<p className="field-error" role="alert">{catalogError}</p>}
        {draft.club&&<div className="club-selection-summary" role="status"><ClubBadge club={draft.club}/><span><small>SELECTED CLUB</small><b>{draft.club.name}</b></span></div>}
        <aside className="club-rights-notice" aria-label="Club crest copyright and trademark notice"><ShieldCheck size={18}/><p><b>Club crest notice</b> — These marks are shown only to help fans identify their club. They belong to their respective rights holders. <strong>No copyright infringement is intended.</strong> FANGER is not affiliated with or endorsed by any club.</p></aside>
        {draft.club&&<button type="button" className="clear-choice club-clear" onClick={()=>update('club',null)}>Clear club selection</button>}
        <details className="asset-credits"><summary>Source links for the {visibleClubResults.length} visible crests</summary><ul>{visibleClubResults.map(c=><li key={c.id}><b>{c.name}</b> — <a href={c.source} target="_blank" rel="noreferrer">individual record / crest source</a></li>)}</ul></details>
        <details className="asset-credits"><summary>Club image sources and rights</summary><p>Most roster crests were sourced from FootyLogos; supplemental marks came from the football-logos repository. Individual record URLs are retained with each club. Some sources do not grant a reuse license for the marks themselves; the marks remain the property of their respective rights holders. Confirm permissions before public or commercial distribution.</p><ul><li><a href="https://www.footylogos.com/packs" target="_blank" rel="noreferrer">FootyLogos catalog</a></li><li><a href="https://www.footylogos.com/logo-usage-right" target="_blank" rel="noreferrer">FootyLogos usage rights</a></li><li><a href="https://github.com/JoseArroyave/football-logos" target="_blank" rel="noreferrer">Supplemental repository</a> · <a href="https://github.com/JoseArroyave/football-logos/blob/main/LICENSE" target="_blank" rel="noreferrer">MIT repository license</a></li></ul></details>
        {fieldError('club')}
      </section>
      <section className="onboard-section" aria-labelledby="player-heading">
        <div className="question-head"><span className="question-num">02</span><div><span className="step-overline">FAVORITE PLAYER · REQUIRED</span><h2 id="player-heading">Who is your favorite player?</h2><p>Enter any footballer's name.</p></div></div>
        <div id="player-group" tabIndex={-1} className="player-name-field" role="group" aria-label="Favorite player" aria-describedby={errors.player ? 'player-error' : undefined} aria-invalid={!!errors.player}>
          <label htmlFor="favorite-player">Player name</label>
          <div className="player-input-row">
            <input id="favorite-player" className="plain-input" value={draft.player} onChange={e=>{setPlayerConfirmed(false);update('player',e.target.value)}} maxLength={80} placeholder="Type any player's name" autoComplete="off"/>
            <button type="button" className={`player-tick ${playerConfirmed?'confirmed':''}`} aria-label="Confirm favourite player" aria-pressed={playerConfirmed} disabled={!draft.player.trim()} onClick={()=>setPlayerConfirmed(true)}><Check size={20}/></button>
          </div>
          {playerConfirmed&&<p className="player-confirmed" role="status"><Check size={15}/> {draft.player.trim()} — selected</p>}
          {fieldError('player')}
        </div>
      </section>
      <section className="onboard-section compact-section" aria-labelledby="years-heading">
        <div className="question-head"><span className="question-num">03</span><div><span className="step-overline">YEARS SUPPORTED · REQUIRED</span><h2 id="years-heading">How long have you been supporting your team?</h2><p>Choose one range.</p></div></div>
        <div id="years-group" tabIndex={-1} className="years-options" role="group" aria-label="Years supported" aria-describedby={errors.years ? 'years-error' : undefined} aria-invalid={!!errors.years}>
          {['Less than 1 year','1–3 years','4–7 years','8–15 years','16+ years'].map(y=><button type="button" key={y} className={`year-option ${draft.years===y?'selected':''}`} aria-pressed={draft.years===y} onClick={()=>update('years',y)}>{y}{draft.years===y&&<Check size={15}/>}</button>)}
        </div>{fieldError('years')}
      </section>
      <section className="onboard-section compact-section" aria-labelledby="goat-heading">
        <div className="question-head"><span className="question-num">04</span><div><span className="step-overline">GOAT · OPTIONAL</span><h2 id="goat-heading">Who is the GOAT?</h2><p>Choose one or skip this question.</p></div></div>
        <div className="goat-grid" role="group" aria-label="Optional greatest footballer choice">
          {GOAT_CHOICES.map(g=><button type="button" key={g.name} className={`goat-card ${draft.goat===g.name?'selected':''}`} aria-pressed={draft.goat===g.name} onClick={()=>update('goat',draft.goat===g.name?'':g.name)}><img src={g.image} alt={g.imageAlt} loading="eager" decoding="async"/><span>{g.name}</span>{draft.goat===g.name&&<Check size={15}/>}</button>)}
        </div><button type="button" className="clear-choice" onClick={()=>update('goat','')}>Clear GOAT choice</button>
      </section>
      <section className="onboard-section compact-section" aria-labelledby="memory-heading">
        <div className="question-head"><span className="question-num">05</span><div><span className="step-overline">MEMORY · OPTIONAL</span><h2 id="memory-heading">What is your favorite memory of your team?</h2><p>Write one short memory if you like.</p></div></div>
        <label className="sr-only" htmlFor="fan-memory">Your football memory (optional)</label><textarea id="fan-memory" className="plain-input textarea memory-input" maxLength={180} value={draft.why} onChange={e=>update('why',e.target.value)} placeholder="A family tradition, one impossible goal, the smell of the stadium…"/><div className="memory-meta"><span>Optional · up to 180 characters</span><span aria-live="polite">{draft.why.length}/180</span></div>
      </section>
      <div className="submission-panel"><div className="privacy-box"><LockKeyhole size={16}/><p>Your answers create your fan identity. We’ll clearly tell you if a save or cloud sync cannot be confirmed.</p></div><label className="terms-agree"><input type="checkbox" checked={agreed} onChange={e=>{setAgreed(e.target.checked);if(e.target.checked)setErrors(x=>({...x,terms:undefined}));}} aria-describedby="terms-error"/><span>I am 13 or older and I agree to the <a href="/terms.html" target="_blank" rel="noopener">Terms &amp; Conditions</a> and <a href="/privacy.html" target="_blank" rel="noopener">Privacy Policy</a>.</span></label>{errors.terms&&<p id="terms-error" className="field-error" role="alert">{errors.terms}</p>}{saveError&&<p className="save-error" role="alert">{saveError}</p>}<button className="button button-primary create-identity-button" type="submit" disabled={saving}>{saving?'Saving…':editing?'Save changes':'Create My Fan Identity'}<ArrowRight size={17}/></button><p className="required-hint">Club, favourite player and years supported are required. You can change these later.</p></div>
    </form>
  </main>;
}

function ClubBadge({club}) {
  return club.crest ? <img className="club-badge" src={club.crest} alt="" aria-hidden="true" title={`Crest source: ${club.source}`} loading="eager" decoding="async"/> : <span className="badge-unavailable" aria-label={`Authentic ${club.name} crest unavailable locally`} title="Authentic crest unavailable locally"/>;
}

function Chat({profile,onHome}) {
  const [text,setText]=useState('');
  const [sendPending,setSendPending]=useState(false);
  const attemptRef=useRef(null);
  const sendingRef=useRef(false);
  const [replyTo,setReplyTo]=useState(null);
  const [reactions,setReactions]=useState([]);
  const [interactionReady,setInteractionReady]=useState(false);
  const [reactionPicker,setReactionPicker]=useState(null);
  const [actionsFor,setActionsFor]=useState(null);
  const [reportOpen,setReportOpen]=useState(false);
  const [reportReason,setReportReason]=useState('');
  const [reportDetails,setReportDetails]=useState('');
  const [reportSending,setReportSending]=useState(false);
  const reportInFlight=useRef(false);
  const [reportError,setReportError]=useState('');
  const [cancelPending,setCancelPending]=useState(false);
  const [menuOpen,setChatMenuOpen]=useState(false);
  const messageTouch=useRef(null);
  const [replySwipe,setReplySwipe]=useState({id:null,offset:0,armed:false,dragging:false});
  const [messages,setMessages]=useState([]);
  const streamRef=useRef(null);
  const [typing,setTyping]=useState(false);
  const [skipMode,setSkipMode]=useState(false);
  const [swipeProgress,setSwipeProgress]=useState(0);
  const [isFinding,setIsFinding]=useState(false);
  const [chatEnded,setChatEnded]=useState(false);
  const [matchFeedback,setMatchFeedback]=useState('');
  const [timeExpired,setTimeExpired]=useState(false);
  const [expireAd,setExpireAd]=useState(false);
  const [sessionId,setSessionId]=useState(null);
  const [liveUserId,setLiveUserId]=useState(null);
  const [livePartner,setLivePartner]=useState(null);
  const [hasRealChatHistory,setHasRealChatHistory]=useState(false);
  const [isOnline,setIsOnline]=useState(()=>navigator.onLine);
  const [connectionStatus,setConnectionStatus]=useState('connected');
  const [realtimeStatus,setRealtimeStatus]=useState('idle');
  const [restoreAttempt,setRestoreAttempt]=useState(0);
  const [recoveryChecked,setRecoveryChecked]=useState(import.meta.env.VITE_SERVER_RECOVERY_ENABLED!=='true');
  const skipModeTimer=useRef(null);
  const matchOperation=useRef(0);
  const skipInFlight=useRef(false);
  const swipeRef=useRef(null);
  const suppressClickRef=useRef(false);
  const skipModeRef=useRef(false);
  const sessionRef=useRef(null);
  const mountedRef=useRef(true);
  const themeColor=chatThemeFor(profile?.club?.name);
  const themeText=chatTextColor(themeColor);
  const [partnerCatalog,setPartnerCatalog]=useState(null);
  useEffect(()=>{if(!livePartner?.primary_club)return;let alive=true;loadPartnerCatalog().then(c=>{if(alive)setPartnerCatalog(c)});return()=>{alive=false}},[livePartner?.primary_club]);
  const participantClub=livePartner?.primary_club
    ? (FEATURED_CLUBS.find(club=>club.name===livePartner.primary_club)||findCatalogClub(livePartner.primary_club,partnerCatalog)||{name:livePartner.primary_club,crest:''})
    : {name:'No active match',crest:''};
  const partner={
    country:livePartner?'Global':'—',
    flag:livePartner?'🌍':'—',
    nickname:livePartner ? clubSupporterName(participantClub.name) : '',
    club:participantClub,
  };
  const identityCountry=(livePartner?.country_identity||'').toUpperCase() || null;
  const partnerCountry=countryDisplay(identityCountry) || countryFromName(livePartner?.country) || countryFromName(participantClub?.country) || null;
  const countryLabel=partnerCountry?.demonym || partnerCountry?.name || identityCountry || livePartner?.country || (livePartner ? 'Global fan' : 'No active match');
  const clubNameLabel=SUPPORTER_IDENTITIES[partner.club?.name]?.preferred || partner.club?.name || 'Fan';
  const clubFiller=SUPPORTER_IDENTITIES[partner.club?.name]?.preferred ? '' : ' supporter';
  const chooseReply=message=>{
    if((sessionId && interactionReady && !chatEnded)) {setReplyTo(message);setMatchFeedback('');return;}
    setMatchFeedback(sessionId ? 'Replies are unavailable until the chat interaction service is enabled.' : 'Replies are available in an active conversation.');
  };

  const startReplySwipe=(event,message)=>{
    if(event.touches.length!==1 || event.target.closest('button,a,input,textarea,select') || window.getSelection()?.toString()) return;
    if(!((sessionId && interactionReady && !chatEnded))) return;
    const touch=event.touches[0];
    messageTouch.current={id:message.id,x:touch.clientX,y:touch.clientY,mode:'pending'};
  };
  const moveReplySwipe=(event,message)=>{
    const gesture=messageTouch.current;
    if(!gesture||gesture.id!==message.id||event.touches.length!==1)return;
    const touch=event.touches[0];
    const next=updateReplySwipe(touch.clientX-gesture.x,touch.clientY-gesture.y,gesture.mode);
    gesture.mode=next.mode;
    if(next.mode==='horizontal')setReplySwipe({id:message.id,offset:next.offset,armed:next.armed,dragging:true});
  };
  const endReplySwipe=(event,message,cancelled=false)=>{
    const gesture=messageTouch.current;
    messageTouch.current=null;
    if(gesture?.id===message.id && !cancelled && event.changedTouches.length){
      const touch=event.changedTouches[0];
      const result=updateReplySwipe(touch.clientX-gesture.x,touch.clientY-gesture.y,gesture.mode);
      if(result.mode==='horizontal'&&result.armed)chooseReply(message);
    }
    setReplySwipe(previous=>({...previous,offset:0,armed:false,dragging:false}));
  };

  const cancelSkipMode=()=>{
    clearTimeout(skipModeTimer.current);skipModeRef.current=false;setSkipMode(false);setSwipeProgress(0);
  };
  const activateSkipMode=()=>{
    if(isFinding||!isOnline)return;
    clearTimeout(skipModeTimer.current);skipModeRef.current=true;setSkipMode(true);
    skipModeTimer.current=setTimeout(()=>{skipModeRef.current=false;setSkipMode(false);setSwipeProgress(0);},4000);
  };
  useEffect(()=>{sessionRef.current=sessionId;if(sessionId) localStorage.setItem('fanger-active-session',sessionId);},[sessionId]);
  // Keep the newest message visible: whenever a message is sent or received the view stays at the bottom.
  useEffect(()=>{const el=streamRef.current;if(!el)return;requestAnimationFrame(()=>{el.scrollTop=el.scrollHeight;});},[messages,sessionId,typing]);
  // Restore only a previously joined room. Never call matchmaking as part of restoration.
  useEffect(()=>{
    let saved=localStorage.getItem('fanger-active-session');
    const serverRecovery=import.meta.env.VITE_SERVER_RECOVERY_ENABLED==='true';
    if((!saved&&!serverRecovery)||!supabase)return;
    let cancelled=false;
    (async()=>{
      if(saved)setHasRealChatHistory(true);setMatchFeedback('Checking your previous conversation…');
      const {data:{user},error}=await supabase.auth.getUser();
      if(cancelled)return;
      if(error||!user){setMatchFeedback('Could not verify your existing chat identity. Try again when connected.');return;}
      if(serverRecovery){
        const found=await lookupFangerChat(saved||null);if(cancelled)return;
        if(!found.ok||['ambiguous','unavailable'].includes(found.status)){setRecoveryChecked(false);setMatchFeedback('Could not safely verify your conversation. Reconnect before searching.');return;}
        if(found.status==='none'){setRecoveryChecked(true);setMatchFeedback('');return;}
        if(found.status==='ended'){setRecoveryChecked(true);localStorage.removeItem('fanger-active-session');setChatEnded(true);setMatchFeedback('Your previous conversation has ended.');return;}
        saved=found.sessionId;localStorage.setItem('fanger-active-session',saved);setHasRealChatHistory(true);
        const heartbeat=await heartbeatFangerChat(saved);if(cancelled)return;
        if(heartbeat.ok&&!heartbeat.active){localStorage.removeItem('fanger-active-session');setRecoveryChecked(true);setSessionId(null);setChatEnded(true);setMatchFeedback('Your previous conversation has ended.');return;}
        if(!heartbeat.ok){setRecoveryChecked(false);setMatchFeedback('Could not confirm this conversation is still recoverable. Tap Find a fan to try again.');return;}
      }
      const status=await getFangerSessionStatus(saved);
      if(cancelled)return;
      if(!status.ok){setMatchFeedback('Could not verify your previous conversation yet. Try again when connected.');return;}
      if(status.status!=='active'||new Date(status.expiresAt)<=new Date()){
        localStorage.removeItem('fanger-active-session');setRecoveryChecked(true);setChatEnded(true);setMessages([]);setMatchFeedback('Your previous conversation has ended.');return;
      }
      const partner=await getFangerMatchPartner(saved);
      const history=await loadFangerMessages(saved);
      if(cancelled)return;
      if(!partner.ok||!history.ok){setMatchFeedback('Your previous conversation could not be loaded yet. Try again when connected.');return;}
      setLiveUserId(user.id);setLivePartner(partner.participant);setSessionId(saved);setRecoveryChecked(true);setChatEnded(false);
      setMessages(history.messages.map(item=>({id:item.id,from:item.sender_id===user.id?'you':'other',text:item.body,createdAt:item.created_at,replyToId:item.reply_to_message_id})));
      setMatchFeedback('Previous conversation restored.');
    })();
    return()=>{cancelled=true;};
  },[restoreAttempt]);
  useEffect(()=>{
    mountedRef.current=true;
    const offline=()=>{
      setIsOnline(false);setConnectionStatus('reconnecting');cancelSkipMode();
    };
    const online=()=>{
      setIsOnline(true);
      setConnectionStatus(previous=>previous==='connected'?'connected':'restored');
      if(!sessionRef.current&&(localStorage.getItem('fanger-active-session')||import.meta.env.VITE_SERVER_RECOVERY_ENABLED==='true'))setRestoreAttempt(value=>value+1);
    };
    window.addEventListener('offline',offline);window.addEventListener('online',online);
    if(!navigator.onLine)offline();
    return()=>{
      mountedRef.current=false;clearTimeout(skipModeTimer.current);
      window.removeEventListener('offline',offline);window.removeEventListener('online',online);
      matchOperation.current+=1;
    };
  },[]);
  useEffect(()=>{
    if(!sessionId||!liveUserId||!supabase)return;
    let active=true, subscriptionRevision=0;
    setRealtimeStatus('connecting');
    const current=()=>active&&mountedRef.current&&sessionRef.current===sessionId;
    const channel=subscribeToFangerMessages(sessionId,message=>{
      if(!current())return;
      setMessages(previous=>mergeChatMessages(previous,[{id:message.id,from:message.sender_id===liveUserId?'you':'other',text:message.body,createdAt:message.created_at,replyToId:message.reply_to_message_id}]));
    },async status=>{
      if(!current())return;
      const next=realtimeChannelState(status);
      if(!next)return;
      const revision=++subscriptionRevision;
      setRealtimeStatus(next);
      if(status!=='SUBSCRIBED')return;
      // Re-fetch after each confirmed subscription; actual recovery needs staging tests.
      const history=await loadFangerMessages(sessionId);
      if(!current()||revision!==subscriptionRevision)return;
      if(history.ok){
        setMessages(previous=>mergeChatMessages(previous,mapServerMessages(history.messages,liveUserId)));
        setRealtimeStatus(previous=>previous==='recovering'?'connected':previous);
      }else setRealtimeStatus(previous=>previous==='recovering'?'history_unavailable':previous);
    });
    if(!channel)setRealtimeStatus('unavailable');
    return()=>{active=false;if(channel)supabase.removeChannel(channel);};
  },[sessionId,liveUserId]);
  useEffect(()=>{
    setReactions([]);setInteractionReady(false);setReplyTo(null);setReactionPicker(null);
    if(!sessionId||!supabase)return;
    let active=true;
    const refresh=async()=>{const result=await loadFangerReactions(sessionId);if(active&&result.ok){setReactions(result.reactions);setInteractionReady(true);}};
    const channel=subscribeToFangerReactions(sessionId,refresh,status=>{if(status==='SUBSCRIBED')refresh();});
    refresh();
    // Realtime DELETE may not be delivered with row filters: reconcile periodically.
    const timer=setInterval(refresh,15000);
    return()=>{active=false;clearInterval(timer);if(channel)supabase.removeChannel(channel);};
  },[sessionId]);
  useEffect(()=>{
    if(import.meta.env.VITE_SERVER_RECOVERY_ENABLED!=='true'||!sessionId)return;
    let active=true,inFlight=false;
    const beat=async()=>{if(inFlight||!navigator.onLine)return;inFlight=true;const result=await heartbeatFangerChat(sessionId);inFlight=false;if(!active||sessionRef.current!==sessionId)return;if(!result.ok||!result.active)setMatchFeedback('Could not confirm the conversation remains active. Checking the server…');};
    beat();const timer=setInterval(beat,20000);return()=>{active=false;clearInterval(timer)};
  },[sessionId]);
  useEffect(()=>{
    if(!sessionId)return;
    let checking=false, active=true;
    const checkSession=async()=>{
      if(checking||!navigator.onLine)return;checking=true;
      const result=await getFangerSessionStatus(sessionId);checking=false;
      if(!active||sessionRef.current!==sessionId||!result.ok||!mountedRef.current)return;
      if(result.status!=='active'||new Date(result.expiresAt)<=new Date()){
        localStorage.removeItem('fanger-active-session');setSessionId(null);setLiveUserId(null);setChatEnded(true);setTyping(false);
        setMatchFeedback(result.status==='expired'?'This chat has expired.':'The other fan left the chat.');
      }
    };
    const interval=setInterval(checkSession,5000);
    return()=>{active=false;clearInterval(interval);};
  },[sessionId]);
  useEffect(()=>{
    if(connectionStatus!=='restored'||!sessionId||!liveUserId)return;
    let cancelled=false;
    (async()=>{
      const status=await getFangerSessionStatus(sessionId);
      if(cancelled||!mountedRef.current)return;
      if(!status.ok){setMatchFeedback('Connection restored, but the chat status could not be verified yet.');return;}
      if(status.status!=='active'||new Date(status.expiresAt)<=new Date()){
        localStorage.removeItem('fanger-active-session');setSessionId(null);setLiveUserId(null);setChatEnded(true);setTyping(false);
        setMatchFeedback(status.status==='expired'?'This chat has expired.':'The other fan left the chat.');return;
      }
      const history=await loadFangerMessages(sessionId);
      if(cancelled||!mountedRef.current)return;
      if(!history.ok){setMatchFeedback('Chat status is active, but missed messages could not be loaded yet.');return;}
      setMessages(previous=>mergeChatMessages(previous,mapServerMessages(history.messages,liveUserId)));
      setMatchFeedback('');setConnectionStatus('connected');
    })();
    return()=>{cancelled=true;};
  },[connectionStatus,sessionId,liveUserId]);

  const delay=milliseconds=>new Promise(resolve=>setTimeout(resolve,milliseconds));
  const mapServerMessages=(items,userId)=>items.map(item=>({id:item.id,from:item.sender_id===userId?'you':'other',text:item.body,createdAt:item.created_at,replyToId:item.reply_to_message_id}));
  const finishWithMatch=async(result,operation)=>{
    // Save the room before network-dependent setup so a transient failure does not lose it.
    localStorage.setItem('fanger-active-session',result.sessionId);
    const participant=await getFangerMatchPartner(result.sessionId);
    const loaded=await loadFangerMessages(result.sessionId);
    if(!participant.ok||!loaded.ok){localStorage.setItem('fanger-active-session',result.sessionId);setHasRealChatHistory(true);return false;}
    if(operation!==matchOperation.current||!mountedRef.current){localStorage.setItem('fanger-active-session',result.sessionId);return false;}
    setSessionId(result.sessionId);setLiveUserId(result.userId);setLivePartner(participant.participant);setHasRealChatHistory(true);setChatEnded(false);
    setMessages(mapServerMessages(loaded.messages,result.userId));setMatchFeedback('');setIsFinding(false);setTyping(false);setText('');cancelSkipMode();
    return true;
  };
  const confirmSkip=async()=>{
    if(isFinding||!navigator.onLine)return;
    if(!recoveryChecked){
      const probe=import.meta.env.VITE_SERVER_RECOVERY_ENABLED==='true'?await lookupFangerChat(localStorage.getItem('fanger-active-session')||null):{ok:true,status:'none'};
      if(probe.ok&&['none','ended'].includes(probe.status)){localStorage.removeItem('fanger-active-session');setRecoveryChecked(true);}
      else{setMatchFeedback('Your conversation status has not been verified. Check your connection and try again.');return;}
    }
    if(!sessionRef.current&&localStorage.getItem('fanger-active-session')){setMatchFeedback('Your previous conversation has not been verified yet. Reload when connected before finding another fan.');return;}
    const release=acquireSingleFlight(skipInFlight);
    if(!release)return;
    try {
    clearTimeout(skipModeTimer.current);skipModeRef.current=false;setSkipMode(false);setSwipeProgress(0);
    setIsFinding(true);setMatchFeedback('');setMessages([]);setLivePartner(null);
    const operation=++matchOperation.current;
    const previousSession=sessionRef.current;
    if(previousSession){
      const ended=await endFangerMatch(previousSession);
      if(operation!==matchOperation.current||!mountedRef.current)return;
      if(!ended.ok){setIsFinding(false);setMatchFeedback('Your chat could not be closed safely. Please try again.');return;}
      localStorage.removeItem('fanger-active-session');setSessionId(null);setLiveUserId(null);setLivePartner(null);setMessages([]);setChatEnded(true);
    }
    const startTime=Date.now();
    let result=await requestFangerMatch();
    while(result.ok&&result.status==='queued'&&Date.now()-startTime<5000&&operation===matchOperation.current&&mountedRef.current&&navigator.onLine){
      await delay(2100);
      if(operation!==matchOperation.current||!mountedRef.current)return;
      result=await requestFangerMatch();
    }
    if(operation!==matchOperation.current||!mountedRef.current){if(result?.ok&&result.status==='matched')localStorage.setItem('fanger-active-session',result.sessionId);return;}
    if(!navigator.onLine){await leaveFangerQueue();setIsFinding(false);setMatchFeedback('Connection lost while finding a fan. No new chat was connected.');return;}
    if(result.ok&&result.status==='matched'){
      let loaded=await finishWithMatch(result,operation);
      if(!loaded&&operation===matchOperation.current&&mountedRef.current){await delay(700);loaded=await finishWithMatch(result,operation);}
      if(!loaded&&operation===matchOperation.current&&mountedRef.current){setIsFinding(false);setChatEnded(true);setMatchFeedback('A match was found, but their chat details could not be loaded. Please try again.');}
      return;
    }
    if(result.ok&&result.status==='queued'){
      const leftQueue=await leaveFangerQueue();
      if(!mountedRef.current)return;
      setIsFinding(false);setMatchFeedback(!leftQueue.ok?'Search ended locally, but leaving the queue could not be confirmed. Reconnect and check your conversation before searching again.':previousSession?'No fan was available. Your previous chat has ended. Try again in a moment.':'No fan is available right now. Try again in a moment.');
      return;
    }
    setIsFinding(false);
    const previousEnded=Boolean(previousSession);
    setMatchFeedback(result.reason==='not_configured'
      ? 'Live matching is not connected in this preview. No new fan was found.'
      : result.reason==='not_authenticated'
        ? 'Your fan identity is not connected for live matching yet.'
        : result.reason==='network_unavailable'
          ? previousEnded?'Connection lost after your previous chat ended. A new match could not be confirmed.':'Connection lost. A new match could not be confirmed.'
          : previousEnded?'Your previous chat has ended, but matching is unavailable right now. Please try again later.':'Matching is unavailable right now. Please try again later.');
    } catch {
      if(mountedRef.current){setIsFinding(false);setMatchFeedback('The chat or search status could not be confirmed. Check your connection before trying again.');}
    } finally {release();}
  };
  const handleSkipClick=()=>{if(isFinding||!navigator.onLine)return;if(!sessionRef.current)confirmSkip();else activateSkipMode();};
  const handleActiveSkipClick=()=>{
    if(suppressClickRef.current){suppressClickRef.current=false;return;}
    if(skipModeRef.current&&!isFinding)confirmSkip();
  };
  const onSkipPointerDown=e=>{
    if(isFinding||!navigator.onLine||e.button!==0)return;
    swipeRef.current={pointerId:e.pointerId,startX:e.clientX,moved:false,progress:0};
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onSkipPointerMove=e=>{
    const swipe=swipeRef.current;
    if(!swipe||swipe.pointerId!==e.pointerId||!e.currentTarget.hasPointerCapture(e.pointerId))return;
    const delta=e.clientX-swipe.startX;
    if(delta>8){swipe.moved=true;activateSkipMode();e.preventDefault();}
    const travel=Math.max(120,e.currentTarget.getBoundingClientRect().width-44);
    swipe.progress=Math.max(0,Math.min(100,delta/travel*100));setSwipeProgress(swipe.progress);
  };
  const onSkipPointerUp=e=>{
    const swipe=swipeRef.current;if(!swipe||swipe.pointerId!==e.pointerId)return;
    swipeRef.current=null;
    if(e.currentTarget.hasPointerCapture(e.pointerId))e.currentTarget.releasePointerCapture(e.pointerId);
    if(!swipe.moved){setSwipeProgress(0);return;}
    suppressClickRef.current=true;setTimeout(()=>{suppressClickRef.current=false;},0);
    if(!navigator.onLine){setSwipeProgress(0);cancelSkipMode();return;}
    if(swipe.progress>=85)confirmSkip();else setSwipeProgress(0);
  };
  const onSkipPointerCancel=e=>{swipeRef.current=null;if(e.currentTarget.hasPointerCapture(e.pointerId))e.currentTarget.releasePointerCapture(e.pointerId);setSwipeProgress(0);cancelSkipMode();};
  const send=async()=>{
    const value=text.trim();if(!value||isFinding||chatEnded||!navigator.onLine||sendingRef.current)return;
    if(!sessionId){setMatchFeedback('Find a fan before sending a message.');return;}
    let attempt;
    try {
      attempt=messageAttempt(attemptRef.current,{sessionId,body:value,replyToId:replyTo?.id},globalThis.crypto?.randomUUID?.bind(globalThis.crypto));
    } catch {setMatchFeedback('Secure message sending is unavailable in this browser.');return;}
    attemptRef.current=attempt;sendingRef.current=true;setSendPending(true);
    try {
      const result=await sendFangerMessage(sessionId,value,attempt.replyToId,attempt.id);
      if(!isCurrentConversation(mountedRef.current,sessionRef.current,attempt.sessionId))return;
      if(!result.ok){
        setMatchFeedback(messageFailureText(result.reason));
        return;
      }
      setMessages(previous=>mergeChatMessages(previous,[{id:result.message.id,from:'you',text:result.message.body,createdAt:result.message.created_at,replyToId:result.message.reply_to_message_id}]));
      attemptRef.current=null;setText('');setReplyTo(null);setMatchFeedback('');
    } finally {sendingRef.current=false;if(mountedRef.current)setSendPending(false);}
  };
  const react=async(messageId,emoji)=>{
    const room=sessionId;
    const mine=reactions.find(r=>r.message_id===messageId&&r.user_id===liveUserId);
    const result=await setFangerReaction(room,messageId,nextReaction(mine?.emoji,emoji));
    if(!isCurrentConversation(mountedRef.current,sessionRef.current,room))return;
    if(!result.ok){setMatchFeedback('Reaction could not be saved. Please try again.');return;}
    const refreshed=await loadFangerReactions(room);
    if(!isCurrentConversation(mountedRef.current,sessionRef.current,room))return;
    if(refreshed.ok)setReactions(refreshed.reactions);setReactionPicker(null);
  };
  const submitReport=async event=>{
    event.preventDefault();if(reportSending||!reportReason||!sessionId)return;
    const release=acquireSingleFlight(reportInFlight);if(!release)return;
    const room=sessionId;setReportSending(true);setReportError('');
    try {
      const result=await submitFangerReport(room,reportReason,reportDetails);
      if(!isCurrentConversation(mountedRef.current,sessionRef.current,room))return;
      if(!result.ok){setReportError('Report could not be submitted. Please try again.');return;}
      setReportOpen(false);setReportDetails('');setReportReason('');localStorage.removeItem('fanger-active-session');
      setSessionId(null);setLiveUserId(null);setLivePartner(null);setChatEnded(true);
      setMatchFeedback(result.status==='already_submitted'?'This report was already submitted.':'Report submitted. The conversation has ended.');
    } catch {
      if(isCurrentConversation(mountedRef.current,sessionRef.current,room))setReportError('Report could not be confirmed. Please check the conversation before retrying.');
    } finally {release();if(mountedRef.current)setReportSending(false);}
  };
  const cancelSearch=async()=>{
    if(cancelPending)return;
    matchOperation.current+=1;setCancelPending(true);setMatchFeedback('Stopping search…');
    const result=await leaveFangerQueue();
    if(!mountedRef.current)return;
    setCancelPending(false);setIsFinding(false);
    setMatchFeedback(result.ok?'Search stopped. A match already in progress may still need checking.':'Could not confirm leaving the queue. Reconnect and check your conversation before searching again.');
  };
  // Chat time credit: runs only while a chat session is active; never resets on navigation or conversation change.
  const credit=useTimeCredit();
  useEffect(()=>{timeCredit.setActive(!!sessionId && !chatEnded && isOnline && !timeExpired);},[sessionId,chatEnded,isOnline,timeExpired]);
  useEffect(()=>()=>timeCredit.setActive(false),[]);
  useEffect(()=>timeCredit.onExpire(()=>{
    const sid=sessionRef.current;
    setChatEnded(true);setTimeExpired(true);
    localStorage.removeItem('fanger-active-session');
    if(sid)endFangerMatch(sid).catch(()=>{});
  }),[]);
  useEffect(()=>{if(timeExpired&&credit.secs>0)setTimeExpired(false);},[timeExpired,credit.secs]);
  const typingChannelRef=useRef(null);const typingTimerRef=useRef(null);const [activeCount,setActiveCount]=useState(null);
  useEffect(()=>{let alive=true;const load=async()=>{const n=await getFangerActiveCount();if(alive)setActiveCount(n)};load();const i=setInterval(load,30000);return()=>{alive=false;clearInterval(i)}},[]);
  useEffect(()=>{if(!sessionId||chatEnded)return;const ch=openFangerTypingChannel(sessionId,()=>{setTyping(true);clearTimeout(typingTimerRef.current);typingTimerRef.current=setTimeout(()=>setTyping(false),3500)});typingChannelRef.current=ch;return()=>{clearTimeout(typingTimerRef.current);ch?.close();typingChannelRef.current=null;setTyping(false)}},[sessionId,chatEnded]);
  useEffect(()=>{const vv=window.visualViewport;if(!vv)return;const set=()=>{document.documentElement.style.setProperty('--app-vh',`${vv.height}px`);const el=streamRef.current;if(el)requestAnimationFrame(()=>{el.scrollTop=el.scrollHeight})};set();vv.addEventListener('resize',set);return()=>{vv.removeEventListener('resize',set);document.documentElement.style.removeProperty('--app-vh')}},[]);
  const focusedFeedback=connectionStatus==='reconnecting'?'Connection lost. Your chat is paused; this is not a Skip.':connectionStatus==='restored'&&sessionId?'Connection restored. Checking chat status and missed messages…':connectionStatus==='restored'?'Connection restored.':'';
  const disconnected=!isOnline;
  return <main className="chat-page" style={{'--team-chat':themeColor,'--team-chat-text':themeText}}>
    <section className="conversation conversation-redesigned" aria-label="Fan chat">
      <header className="partner-bar">
        <button className="chat-back" onClick={onHome} aria-label="Back to Fanger"><ArrowLeft size={18}/></button>
        <div className="partner-country" aria-label={livePartner?`Fan country: ${countryLabel}`:'No active match'}><span className="country-flag" aria-hidden="true">{partnerCountry?.flag || (livePartner ? '🌍' : '—')}</span><span>{countryLabel}</span></div>
        <div className="partner-club" aria-label={`Supports ${partner.club.name}`}><Crest club={partner.club}/><span>{!livePartner?'—':<>{clubNameLabel}{clubFiller&&<span className="partner-club-filler">{clubFiller}</span>}</>}</span></div>
        
        <div className="active-users-count" role="status" aria-label={activeCount===null?"Online count unavailable":`${activeCount} fans online`}><span className="active-users-bar" aria-hidden="true"/><span className="active-users-copy"><b>ONLINE</b><strong>{activeCount===null?"—":activeCount}</strong></span></div>
        <div className="chat-menu"><button type="button" className="chat-menu-trigger" aria-label="Chat menu" aria-expanded={menuOpen} onClick={()=>setChatMenuOpen(!menuOpen)}>⋮</button>{menuOpen&&<><button type="button" className="sheet-backdrop" aria-label="Close menu" onClick={()=>setChatMenuOpen(false)}/><div className="chat-menu-list sheet" role="menu"><span className="sheet-handle" aria-hidden="true"/><button type="button" role="menuitem" className="sheet-item sheet-danger" onClick={()=>{setChatMenuOpen(false);setReportError('');setReportOpen(true);}}><Flag size={18}/><span><b>Report this fan</b><small>Tell us about abuse or anything unsafe</small></span></button><button type="button" className="sheet-cancel" onClick={()=>setChatMenuOpen(false)}>Cancel</button></div></>}</div>
      </header>
      <TimeCreditRow compact/>
      <div ref={streamRef} className={`message-stream${messages.length===0?' is-empty':''}`} aria-live="polite" aria-label="Conversation messages">
        <div className="day-divider"><span>{sessionId?'CHAT':hasRealChatHistory?'CHAT ENDED':'NO ACTIVE CHAT'}</span></div>{sendPending&&<p className="connection-notice" role="status">Sending message…</p>}
        {timeExpired&&<div className="tc-expire-card" role="alert"><div><b>Chat time expired</b><p>This conversation ended automatically. Watch an advertisement to get more time — then find a new fan to chat with.</p></div><button type="button" className="tc-row-add" onClick={()=>setExpireAd(true)}><span className="tc-ad-chip">AD</span> Add Time</button></div>}
        {messages.map(message=>{const original=messages.find(m=>m.id===message.replyToId);const mine=reactions.find(r=>r.message_id===message.id&&r.user_id===liveUserId);const {counts}=summarizeReactions(reactions,message.id,liveUserId);const menuOpen=actionsFor===message.id;return <div id={`message-${message.id}`} key={message.id} className={`message-row ${message.from==='you'?'message-own':''}`} onTouchStart={e=>startReplySwipe(e,message)} onTouchMove={e=>moveReplySwipe(e,message)} onTouchEnd={e=>endReplySwipe(e,message)} onTouchCancel={e=>endReplySwipe(e,message,true)}><div className={`message-swipe-content ${replySwipe.id===message.id&&replySwipe.dragging?'is-swiping':''}`} style={{'--reply-swipe-x':`${replySwipe.id===message.id?replySwipe.offset:0}px`,'--reply-swipe-opacity':replySwipe.id===message.id?Math.min(1,replySwipe.offset/32):0}}><span className={`reply-swipe-cue ${replySwipe.id===message.id&&replySwipe.armed?'is-armed':''}`} aria-hidden="true">↩</span><span className="message-author">{message.from==='you'?'You':partner.nickname||'Fan'}</span><div className="message-bubble" onClick={()=>{setActionsFor(menuOpen?null:message.id);if(reactionPicker===message.id)setReactionPicker(null)}}>{message.replyToId&&<button type="button" className="quoted-message" onClick={e=>{e.stopPropagation();document.getElementById(`message-${message.replyToId}`)?.scrollIntoView({behavior:'smooth',block:'center'})}}><b>{original?(original.from==='you'?'You':partner.nickname||'Fan'):'Original message unavailable'}</b><span>{original?.text?.slice(0,100)||''}</span></button>}<p>{message.text}<span className="message-bubble-meta"><time>{message.createdAt?new Date(message.createdAt).toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'}):'Time unavailable'}</time>{message.from==='you'&&<><CheckCheck aria-hidden="true"/><span className="sr-only">Saved · delivery unconfirmed</span></>}</span></p>{Object.keys(counts).length>0&&<div className="reaction-badge">{Object.entries(counts).map(([emoji,count])=><button type="button" key={emoji} aria-label={`${emoji}, ${count} reactions${mine?.emoji===emoji?", your reaction":""}`} aria-pressed={mine?.emoji===emoji} onClick={e=>{e.stopPropagation();react(message.id,emoji)}}>{emoji} {count}</button>)}</div>}{menuOpen&&reactionPicker!==message.id&&sessionId&&interactionReady&&<div className="message-actions-floating"><button type="button" onClick={e=>{e.stopPropagation();setReactionPicker(message.id)}} aria-label="React to message" aria-expanded={reactionPicker===message.id}>React</button></div>}{reactionPicker===message.id&&<div className="reaction-picker" aria-label="Choose a reaction">{FANGER_REACTIONS.map(emoji=><button type="button" key={emoji} aria-pressed={mine?.emoji===emoji} aria-label={`React ${emoji}`} onClick={e=>{e.stopPropagation();react(message.id,emoji);setReactionPicker(null);setActionsFor(null)}}>{emoji}</button>)}</div>}</div></div></div>})}
        {typing&&<div className="message-row message-typing" role="status" aria-label="Fan is typing"><div><span className="message-author">Fan</span><div className="typing-bubble" aria-hidden="true"><i/><i/><i/></div><span className="sr-only">Fan is typing</span></div></div>}
        {focusedFeedback&&<p className="connection-notice" role="status">{focusedFeedback}</p>}
        {sessionId&&isOnline&&realtimeNotice(realtimeStatus)&&<p className="connection-notice" role="status">{realtimeNotice(realtimeStatus)}</p>}
        {matchFeedback&&<p className={`match-notice ${chatEnded?'conversation-ended-notice':''}`} role="status">{matchFeedback}</p>}
        {isFinding&&<div className="finding-state" role="status"><Skeleton label={cancelPending?'Stopping search…':'Finding another fan…'} rows={1}/>{cancelPending?'Stopping search…':'Finding another fan…'}<button type="button" disabled={cancelPending} onClick={cancelSearch}>Cancel search</button></div>}
      </div>
      <div className="composer-wrap composer-wrap-redesigned">
        {replyTo&&<div className="reply-preview" role="status"><span><b>Replying to {replyTo.from==='you'?'yourself':partner.nickname||'Fan'}</b><br/>{replyTo.text.slice(0,100)}</span><button type="button" onClick={()=>setReplyTo(null)} aria-label="Cancel reply">×</button></div>}
        <span className="composer-note">Be kind. Swipe a message to reply.</span>
        <div className={`composer composer-integrated ${skipMode?'skip-mode-active':''}`}>
          {skipMode ? <div className="full-swipe-surface" role="slider" tabIndex={0} aria-label="Swipe all the way to the right to skip" aria-describedby="skip-help" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(swipeProgress)} aria-valuetext={swipeProgress>=85?'Ready to skip. Tap or press Enter to confirm.':'Swipe from left to right to skip, or tap again to confirm.'} onClick={handleActiveSkipClick} onKeyDown={event=>{if(event.key==='Escape'){event.preventDefault();cancelSkipMode();}else if(event.key==='ArrowRight'){event.preventDefault();setSwipeProgress(value=>Math.min(100,value+20));}else if(event.key==='ArrowLeft'){event.preventDefault();setSwipeProgress(value=>Math.max(0,value-20));}else if(event.key==='Enter'||event.key===' '){event.preventDefault();confirmSkip();}}} onPointerDown={onSkipPointerDown} onPointerMove={onSkipPointerMove} onPointerUp={onSkipPointerUp} onPointerCancel={onSkipPointerCancel} style={{'--swipe-progress':`${swipeProgress}%`}}>
            <span className="full-swipe-track" aria-hidden="true"/><span className="full-swipe-fill" aria-hidden="true" style={{width:`${swipeProgress}%`}}/><span className="full-swipe-copy" aria-hidden="true">Swipe to skip →</span><span className="full-swipe-handle" style={{left:`calc(${swipeProgress}% - ${swipeProgress*0.36}px)`}} aria-hidden="true"><ArrowRight size={17}/></span>
            <span id="skip-help" className="sr-only">This control fills the message area. Swipe from the far left to the far right, or tap again to confirm. Press Escape to cancel.</span>
          </div> : <>
            <button type="button" className="skip-button" aria-label={sessionId?'Skip to another fan':'Find a fan'} aria-pressed="false" disabled={isFinding||disconnected} onClick={handleSkipClick}>
              <ArrowRight size={16}/><span>{sessionId?'Skip':'Find a fan'}</span>
            </button>
            <textarea value={text} onChange={event=>{setText(event.target.value);if(event.target.value)typingChannelRef.current?.notify()}} onFocus={cancelSkipMode} onPointerDown={cancelSkipMode} onKeyDown={event=>{if(event.key==='Enter'&&!event.shiftKey){event.preventDefault();send();}}} maxLength={2000} placeholder="Type a message..." aria-label="Type a message" disabled={!sessionId||sendPending||isFinding||chatEnded||disconnected}/>
            <button className="send-button" onClick={send} disabled={!sessionId||sendPending||!text.trim()||isFinding||chatEnded||disconnected} aria-label="Send message" style={{backgroundColor:themeColor,color:themeText}}><ArrowRight size={18}/></button>
          </>}
        </div>
      </div>
      <footer className="conversation-footer conversation-footer-redesigned"><span><ShieldCheck size={14}/> Football banter, respectfully. · {sessionId?'Live messages are deleted after the chat ends.':'Connect with another fan to start a conversation.'}</span></footer>
    </section>
    {expireAd&&<TimeCreditAdModal onClose={({claimed})=>{setExpireAd(false);setMatchFeedback(claimed?'1 hour added to your chat time. Find a fan to start a new conversation.':'Closed early — no chat time was added.');}}/>}
    {reportOpen&&<div className="report-overlay" onClick={()=>!reportSending&&setReportOpen(false)}><section className="report-dialog" role="dialog" aria-modal="true" aria-labelledby="report-title" onKeyDown={e=>{if(e.key==='Escape'&&!reportSending)setReportOpen(false);}} onClick={e=>e.stopPropagation()}><h2 id="report-title">Report this fan</h2><p>{sessionId?'Reports are stored for safety and abuse review. Submitting ends this conversation. A review workflow has not yet been confirmed.':'There is no active conversation to report.'}</p><form onSubmit={submitReport}><label>Reason<select autoFocus required value={reportReason} onChange={e=>setReportReason(e.target.value)}><option value="">Choose a reason</option><option value="harassment">Harassment or bullying</option><option value="hate_speech">Hate speech</option><option value="sexual_content">Sexual harassment or inappropriate behaviour</option><option value="threat">Threats or intimidation</option><option value="spam">Spam or scams</option><option value="other">Other</option></select></label><label>Explanation (optional)<textarea maxLength={1000} value={reportDetails} onChange={e=>setReportDetails(e.target.value)}/></label>{reportError&&<p className="field-error" role="alert">{reportError}</p>}<div><button type="button" disabled={reportSending} onClick={()=>setReportOpen(false)}>Cancel</button><button type="submit" disabled={reportSending||!reportReason||!sessionId}>{reportSending?'Submitting…':'Submit report'}</button></div></form></section></div>}
  </main>;
}


