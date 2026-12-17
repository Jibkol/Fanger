import Skeleton from '../components/Skeleton.jsx';
import { ownerRouteSegment } from '../lib/ownerRoutes.js';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity, AlertTriangle, ArrowLeft, ArrowRight, BarChart3, Bell, ChevronDown,
  CircleHelp, Clock3, Command, Download, Globe2, LayoutDashboard,
  LockKeyhole, LogOut, Menu, MessageCircle, MoreHorizontal, Search, Settings2, ShieldCheck,
  ShieldEllipsis, Signal, Sparkles, Users, WalletCards, X, Zap,
} from 'lucide-react';
import './owner.css';
import './light-theme-overrides.css';
import { GOAT_CHOICES } from '../onboardingData.js';

const NAV = [
  { label: 'Overview', path: '', icon: LayoutDashboard, group: 'Command' },
  { label: 'Global audience', path: 'audience', icon: Globe2, group: 'Intelligence' },
  { label: 'Club intelligence', path: 'clubs', icon: ShieldEllipsis, group: 'Intelligence' },
  { label: 'Fan management', path: 'fans', icon: Users, group: 'Intelligence' },
  { label: 'Chat & matching', path: 'conversations', icon: MessageCircle, group: 'Product' },
  { label: 'Analytics & growth', path: 'analytics', icon: BarChart3, group: 'Product' },
  { label: 'Safety & moderation', path: 'safety', icon: ShieldCheck, group: 'Trust' },
  { label: 'System operations', path: 'operations', icon: Activity, group: 'Trust' },
  { label: 'Advertising', path: 'advertising', icon: Zap, group: 'Business' },
  { label: 'Finance', path: 'finance', icon: WalletCards, group: 'Business' },
  { label: 'Reports & exports', path: 'reports', icon: Download, group: 'Business' },
  { label: 'Settings & security', path: 'settings', icon: Settings2, group: 'Admin' },
];

const META = {
  '': ['Owner Command Centre', 'A measured view of FANGER across the live data source.'],
  audience: ['Global audience', 'Understand reach without confusing connection location with identity.'],
  clubs: ['Club intelligence', 'Explore the catalogue; supporter metrics await verified event data.'],
  fans: ['Fan management', 'Manage anonymous fan identities without opening private conversations.'],
  conversations: ['Chat & matching', 'Reliability signals for the one-to-one fan experience.'],
  analytics: ['Analytics & growth', 'Defined funnels and cohorts, once event collection is connected.'],
  safety: ['Safety & moderation', 'A privacy-first view of reports and moderation operations.'],
  operations: ['System operations', 'Capacity is a test result—not a target displayed as fact.'],
  advertising: ['Advertising', 'AdSense is the first planned revenue integration.'],
  finance: ['Finance', 'USD reporting with an auditable source for every amount.'],
  reports: ['Reports & exports', 'Generate reports only from verified records.'],
  settings: ['Settings & security', 'Owner access, auditability and operating preferences.'],
};

const METRICS = [
  ['Total registered fan identities', 'registered_fans', 'Profiles table'], ['Unique visitors', 'unique_visitors', 'Privacy-reviewed visitor analytics'],
  ['Daily active fans', 'daily_active_fans', 'Versioned activity events'], ['Weekly active fans', 'weekly_active_fans', 'Versioned activity events'],
  ['Monthly active fans', 'monthly_active_fans', 'Versioned activity events'], ['Fans currently online', 'fans_online', 'Realtime heartbeat telemetry'],
  ['Active conversations', 'active_chat_sessions', 'Active, unexpired session records'], ['New fan registrations', 'new_registrations', 'Profiles created in selected range'],
  ['Countries represented', 'countries_represented', 'Coarse connection-location aggregate'], ['Advertising revenue', 'adsense_revenue', 'AdSense reporting API'],
  ['Infrastructure expenses', 'infrastructure_expenses', 'Verified invoices / expense entries'], ['Net operating result', 'net_operating_result', 'Revenue less recorded expenses'],
];

const PAGE_COPY = {
  audience: {
    eyebrow: 'AUDIENCE INTELLIGENCE',
    metrics: ['Unique visitors', 'Fan identities', 'New fans', 'Returning fans', 'Active fans', 'Countries represented', 'Visitor → identity conversion'],
    panels: [['Geographic distribution', 'Connection location is an estimate—not nationality, citizenship or confirmed residence.'], ['Audience breakdown', 'Device, browser and acquisition-source data are not currently collected by a verified analytics integration.'], ['Country retention', 'Registered-fan cohort retention requires timestamped activity events.']],
  },
  clubs: {
    eyebrow: 'FOOTBALL INTELLIGENCE',
    metrics: [],
    panels: [['Supporter distribution', 'No verified profile aggregation is connected. The local catalogue is not a count of FANGER supporters.'], ['Favourite players & GOAT', 'Profile-level preference analytics are not exposed until a privacy-reviewed aggregation exists.'], ['Country communities', 'Country-by-club breakdown requires approved, coarse location data.']],
  },
  fans: {
    eyebrow: 'ANONYMOUS FAN CARE',
    metrics: ['Fan identities', 'Active accounts', 'Suspended accounts', 'Open moderation cases'],
    panels: [['Fan directory', 'Search is unavailable until a server-authorised, paginated fan endpoint is connected. No fan records are displayed here.'], ['Privacy boundary', 'Routine fan management will not expose private chat content. No real-world identity is inferred.'], ['Account actions', 'Suspend, ban and reinstate controls remain disabled until audited server-side actions are implemented.']],
  },
  conversations: {
    eyebrow: 'MATCHING & CHAT RELIABILITY',
    metrics: ['Matching requests', 'Successful matches', 'Median wait time', 'Active conversations', 'Delivery latency', 'Recovery acceptance'],
    panels: [['Matching health', 'Queue, success and abandonment events are not currently instrumented.'], ['Delivery reliability', 'Message contents are excluded. Acknowledgement, retry and catch-up telemetry is not connected.'], ['Recovery lifecycle', 'Active · interrupted · ended · pending · expired states are not yet backed by the approved recovery workflow.']],
  },
  analytics: {
    eyebrow: 'ACQUISITION · ENGAGEMENT · RETENTION',
    metrics: ['Landing visits', 'Onboarding completion', 'First match conversion', 'Day 1 retention', 'Day 7 retention', 'Day 30 retention'],
    panels: [['Acquisition funnel', 'Funnel steps require versioned, server-timestamped events; missing steps will not be inferred.'], ['Cohort retention', 'Registered-fan retention must be computed separately from visitor return rate.'], ['Engagement', 'No activity event pipeline is connected.']],
  },
  safety: {
    eyebrow: 'TRUST & MODERATION',
    metrics: ['Reports received', 'Awaiting review', 'Resolved', 'Median resolution time', 'Blocks', 'Repeat offenders'],
    panels: [['Moderation queue', 'No server-authorised moderator queue or assignment workflow is connected.'], ['Private conversation boundary', 'Message contents are not available in this module. Exceptional access requires a separate audited process.'], ['Operational readiness', 'No review ownership, escalation policy or response-time telemetry is configured.']],
  },
  operations: {
    eyebrow: 'SERVICE HEALTH & CAPACITY',
    metrics: ['Connected clients', 'Active conversations', 'Tested capacity', 'Gateway utilisation', 'Database utilisation', 'Queue utilisation'],
    panels: [['Live service health', 'Current source status: not connected. Supabase project health metadata is not live application telemetry.'], ['Capacity envelope', 'No load-tested capacity or headroom is available. The 500,000-fan / 250,000-conversation figures are targets only.'], ['Incidents & background jobs', 'Incident records, alert thresholds and job-health telemetry are not connected.']],
  },
  advertising: {
    eyebrow: 'GOOGLE ADSENSE · FIRST NETWORK',
    metrics: ['Estimated earnings', 'Finalised earnings', 'Impressions', 'Clicks', 'Page RPM', 'Payments received'],
    panels: [['Connection status', 'AdSense reporting is pending. No API credentials, account link or imported report is configured.'], ['Placement registry', 'Planned placements are limited to public surfaces; private conversations remain ad-free.'], ['Policy health', 'AdSense policy and account warnings are unavailable until a permitted reporting integration exists.']],
  },
  finance: {
    eyebrow: 'USD REPORTING · VERIFIED RECORDS',
    metrics: ['Estimated revenue', 'Finalised revenue', 'Payments received', 'Operating expenses', 'Net operating result', 'Outstanding earnings'],
    panels: [['Revenue & payout ledger', 'No AdSense payment integration or verified payout records are connected.'], ['Operating expenses', 'No invoice import or owner-entered expense ledger exists yet.'], ['NGN estimate', 'Not shown: no approved exchange-rate source or timestamp is configured.']],
  },
  reports: {
    eyebrow: 'BUSINESS REPORTING',
    metrics: ['Daily operations', 'Weekly business', 'Monthly business', 'Safety review'],
    panels: [['Available reports', 'Reports are unavailable until verified source datasets and permission-scoped queries are implemented.'], ['Export controls', 'CSV/PDF export is disabled until data access and export audit logging are implemented.'], ['Privacy guarantee', 'Routine reports will not contain private message contents.']],
  },
  settings: {
    eyebrow: 'OWNER ACCESS · SECURITY · PREFERENCES',
    metrics: ['Owner sessions', 'MFA assurance', 'Audit events', 'Staff roles'],
    panels: [['Owner access', 'The owner account is created once through first-time setup on this portal. Nothing is pre-provisioned and no operator email is built into the product.'], ['Staff permissions', 'RBAC roles and scoped permissions require a reviewed migration and server-side implementation.'], ['Audit trail', 'Sign-in, setup and owner actions are recorded in the server audit log; the dashboard pipeline for it is pending.']],
  },
};

async function requestOwner(path, options = {}) {
  const response = await fetch(`/api/owner/${path}`, {
    credentials: 'same-origin', cache: 'no-store', ...options,
    headers: { ...(options.body ? { 'Content-Type': 'application/json', 'X-Fanger-Owner-Request': '1' } : {}), ...options.headers },
  });
  const contentType = response.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) return { response: { ok: false, status: 503 }, payload: { error: 'owner_auth_not_configured' } };
  const payload = await response.json().catch(() => ({}));
  return { response, payload };
}

function BrandMark() {
  return <span className="oc-brand-lockup"><img className="oc-logo-image" src="/fanger-logo.png" alt="" aria-hidden="true"/><span>FANGER<span className="oc-brand-dot">.</span></span></span>;
}

function AuthGate({ status, onSignIn, onSetup, onVerify, onRefresh, onBack, onDemo }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [pendingMfa, setPendingMfa] = useState(false);
  const [backendReady, setBackendReady] = useState(true);

  useEffect(() => { if (status === 'unconfigured') setBackendReady(false); }, [status]);
  const submitLogin = async event => {
    event.preventDefault(); setBusy(true); setError('');
    const result = await onSignIn(email, password);
    setBusy(false);
    if (result.ok && result.mfa) setPendingMfa(true);
    else if (!result.ok) { setBackendReady(result.code !== 'owner_auth_not_configured'); setError(result.message); }
  };
  const setupMode = status === 'setup';
  const submitSetup = async event => {
    event.preventDefault(); setBusy(true); setError('');
    if (password.length < 12) { setBusy(false); setError('Use a password of at least 12 characters.'); return; }
    if (password !== confirmPassword) { setBusy(false); setError('The passwords do not match.'); return; }
    const result = await onSetup(email, password);
    setBusy(false);
    if (!result.ok) setError(result.message);
  };
  const submitMfa = async event => {
    event.preventDefault(); setBusy(true); setError('');
    const result = await onVerify(code);
    setBusy(false);
    if (!result.ok) setError(result.message); else setPendingMfa(false);
  };

  return <main className="oc-auth-screen">
    <button className="oc-auth-back" onClick={onBack}><ArrowLeft size={15}/> Back to FANGER</button>
    <div className="oc-auth-card">
      <BrandMark/>
      <div className="oc-auth-overline"><span className="oc-live-dot"/> PRIVATE OPERATIONS</div>
      <h1>FANGER Owner<br/><em>Command Centre</em></h1>
      {setupMode
        ? <p className="oc-auth-copy"><b>One-time owner setup.</b> The account you create now becomes the FANGER owner account. No email or password is built into the product — this form appears only while no owner account exists.</p>
        : <p className="oc-auth-copy">Sign in with the owner account created during first-time setup. Access is restricted and every sign-in is audited.</p>}
      {!backendReady && <div className="oc-inline-alert"><AlertTriangle size={16}/><span>Owner authentication is not configured in this environment. No dashboard data is available.</span></div>}
      {setupMode ? <form className="oc-auth-form" onSubmit={submitSetup}>
        <label htmlFor="owner-setup-email">Owner email</label>
        <input id="owner-setup-email" type="email" autoComplete="username" value={email} onChange={e=>setEmail(e.target.value)} required placeholder="owner@yourdomain.com"/>
        <label htmlFor="owner-setup-password">Password</label>
        <input id="owner-setup-password" type="password" autoComplete="new-password" minLength={12} value={password} onChange={e=>setPassword(e.target.value)} required placeholder="At least 12 characters"/>
        <label htmlFor="owner-setup-confirm">Confirm password</label>
        <input id="owner-setup-confirm" type="password" autoComplete="new-password" minLength={12} value={confirmPassword} onChange={e=>setConfirmPassword(e.target.value)} required placeholder="Repeat the password"/>
        <p className="oc-auth-hint">This is the only time this form is offered. Choose a strong password you keep safely — it protects the whole operation.</p>
        <button className="oc-primary-btn" disabled={busy}>{busy?'Creating owner account…':'Create owner account'}<ArrowRight size={16}/></button>
      </form> : pendingMfa ? <form className="oc-auth-form" onSubmit={submitMfa}>
        <label htmlFor="owner-code">Authenticator verification code</label>
        <input id="owner-code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6,8}" maxLength={8} value={code} onChange={e=>setCode(e.target.value)} required placeholder="000 000"/>
        <p className="oc-auth-hint">Enter the code from the verified authenticator enrolled on your owner account.</p>
        <button className="oc-primary-btn" disabled={busy||code.length<6}>{busy?'Verifying…':'Verify and continue'}<ArrowRight size={16}/></button>
      </form> : <form className="oc-auth-form" onSubmit={submitLogin}>
        <label htmlFor="owner-email">Owner email</label>
        <input id="owner-email" type="email" autoComplete="username" value={email} onChange={e=>setEmail(e.target.value)} required placeholder="owner@yourdomain.com"/>
        <label htmlFor="owner-password">Password</label>
        <input id="owner-password" type="password" autoComplete="current-password" value={password} onChange={e=>setPassword(e.target.value)} required placeholder="••••••••••••"/>
        <button className="oc-primary-btn" disabled={busy}>{busy?'Verifying access…':'Sign in securely'}<ArrowRight size={16}/></button>
      </form>}
      {error && <p className="oc-auth-error" role="alert">{error}</p>}
      <div className="oc-auth-foot"><LockKeyhole size={13}/><span>Server-verified role · Authenticator MFA when enrolled · Activity audited</span></div>
      <button className="oc-retry-link" onClick={onRefresh}>Check access again</button>
      {import.meta.env.DEV&&<div className="oc-local-demo-entry"><span>Need a walkthrough?</span><button type="button" onClick={onDemo}>Open local UI demo</button><small>Preview only. This does not sign you in or load live data.</small></div>}
    </div>
    <span className="oc-auth-version">FANGER OPERATIONS · ACCESS CONTROLLED</span>
  </main>;
}

function DataStamp({ children = 'Source not connected' }) {
  return <span className="oc-data-stamp"><Clock3 size={12}/>{children}</span>;
}

function EmptyPanel({ title, detail, icon: Icon = BarChart3, height = 'chart' }) {
  return <section className={`oc-panel oc-empty-panel oc-${height}`}>
    <div className="oc-panel-heading"><div><span className="oc-section-eyebrow">DATA SOURCE</span><h3>{title}</h3></div><DataStamp/></div>
    <div className="oc-empty-content"><span className="oc-empty-icon"><Icon size={18}/></span><b>Waiting for a verified data source</b><p>{detail}</p><span className="oc-source-tag">NOT CONNECTED</span></div>
  </section>;
}

function MetricCard({ title, source, data, accent = false }) {
  const measured = data?.status === 'measured' && Number.isFinite(data.value);
  const value = measured ? data.value.toLocaleString() : '—';
  const stateLabel = measured ? 'Measured' : data?.status === 'unavailable' ? 'Unavailable' : 'Not connected';
  const previous=data?.comparison?.status==='measured'&&Number.isFinite(data.comparison.value)?data.comparison.value:null;
  let comparisonLabel='';
  if(previous!==null&&measured){
    if(previous===0)comparisonLabel=data.value===0?'0 vs 0 prior':'New vs 0 prior';
    else {const change=((data.value-previous)/previous)*100;comparisonLabel=`${change>0?'+':''}${change.toFixed(1)}% vs prior`;}
  }
  return <article className={`oc-metric-card ${accent?'oc-metric-accent':''}`}>
    <div className="oc-metric-top"><span>{title}</span><button aria-label={`${title} information`} title={`Source: ${data?.source || source}`}><CircleHelp size={14}/></button></div>
    <strong className={`oc-metric-value ${measured?'oc-measured-value':''}`}>{value}</strong>
    <div className="oc-metric-foot"><span className={`oc-unavailable-pill ${measured?'oc-measured-pill':''}`}><i/>{stateLabel}</span><span className="oc-metric-source" title={data?.source || source}>{data?.source || source}</span></div>
    <small className="oc-metric-updated">{data?.updated_at?`Updated ${new Date(data.updated_at).toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'})}`:'Awaiting first update'}{comparisonLabel&&<span className="oc-metric-comparison"> · {comparisonLabel}</span>}</small>
  </article>;
}

function HealthRow({ label, detail }) {
  return <div className="oc-health-row"><span className="oc-health-state"><i/>Not connected</span><div><b>{label}</b><small>{detail}</small></div><MoreHorizontal size={16}/></div>;
}

function Overview({ refreshedAt, overview }) {
  const registered=overview?.metrics?.registered_fans;
  const active=overview?.metrics?.active_chat_sessions;
  const summary=registered?.status==='measured'&&active?.status==='measured'
    ? `${registered.value.toLocaleString()} registered fan identities and ${active.value.toLocaleString()} active, unexpired chat-session records are measurable in the database.`
    : 'Operations snapshot is waiting on verified database telemetry.';
  return <>
    <div className="oc-overview-banner"><div className="oc-banner-icon"><Command size={19}/></div><div><span className="oc-section-eyebrow">COMMAND BRIEF · {new Date().toLocaleDateString(undefined,{weekday:'long',day:'numeric',month:'long'})}</span><h2>{summary}</h2><p>Visitors, active-fan cohorts, live sockets, matching outcomes, message delivery, revenue and expenses remain unconnected. Unavailable metrics are not shown as zero.</p></div><span className="oc-banner-status"><i/>{overview?.status==='partial_data'?'PARTIAL DATA':'SOURCES PENDING'}</span></div>
    <div className="oc-section-title"><div><span className="oc-section-eyebrow">THE BUSINESS AT A GLANCE</span><h2>Key indicators</h2></div><DataStamp>Checked {refreshedAt}</DataStamp></div>
    <div className="oc-metric-grid">{METRICS.map(([title,key,source],index)=><MetricCard key={key} title={title} source={source} data={overview?.metrics?.[key]} accent={index===10||index===11}/>)}</div>
    <div className="oc-content-grid oc-content-grid-main">
      <EmptyPanel title="Audience growth" detail="Visitor, identity and activity events are not connected. No trend line is being inferred."/>
      <EmptyPanel title="Daily active fans" detail="Registered-fan activity is not yet defined by a verified event stream."/>
      <EmptyPanel title="Geographic audience" detail="No privacy-reviewed connection-location aggregate is available. Location must not be read as nationality or residence." icon={Globe2}/>
      <EmptyPanel title="Club popularity" detail="The local club catalogue describes selectable clubs, not the distribution of actual FANGER fans." icon={ShieldEllipsis}/>
      <EmptyPanel title="Revenue & operating result" detail="AdSense earnings, received payments and recorded expenses are not connected. No financial figures are displayed." icon={WalletCards}/>
    </div>
    <div className="oc-content-grid oc-bottom-grid">
      <section className="oc-panel oc-health-panel"><div className="oc-panel-heading"><div><span className="oc-section-eyebrow">LIVE SERVICE STATUS</span><h3>Operational health</h3></div><span className="oc-outline-tag">TELEMETRY PENDING</span></div>
        <div className="oc-health-list"><HealthRow label="API availability" detail="Application-level probe not connected"/><HealthRow label="Realtime delivery" detail="Live connection and replication probe required"/><HealthRow label="Database" detail="Platform status is not app-level telemetry"/><HealthRow label="Matching queue" detail="Queue depth and match outcomes not instrumented"/><HealthRow label="Message delivery" detail="Acknowledgement and latency events not connected"/><HealthRow label="Background jobs" detail="Scheduler and purge health not reported"/><HealthRow label="Advertising" detail="AdSense integration pending"/></div>
      </section>
      <section className="oc-panel oc-events-panel"><div className="oc-panel-heading"><div><span className="oc-section-eyebrow">RECENT SIGNALS</span><h3>Alerts & events</h3></div><button className="oc-text-action" disabled>View event log<ArrowRight size={13}/></button></div>
        <div className="oc-event-empty"><span className="oc-event-empty-icon"><Bell size={17}/></span><b>Alert feed not connected</b><p>There are no verified incident or security-event records available to show.</p><DataStamp/></div>
      </section>
    </div>
    <div className="oc-footer-note"><ShieldCheck size={14}/><span>Privacy by design: the command centre does not expose routine private conversation content.</span><span>Last portal check · {refreshedAt}</span></div>
  </>;
}

function MetricStrip({ metrics = [] }) {
  return <div className="oc-metric-grid oc-sub-metric-grid">{metrics.map((name,i)=><MetricCard key={name} title={name} source="Verified aggregation not connected" accent={i===metrics.length-1}/>)}</div>;
}

function ClubGoatMatrix({ authMode }) {
  const [state,setState]=useState(authMode==='authorised'?'loading':'unavailable');
  const [result,setResult]=useState(null);
  useEffect(()=>{
    if(authMode!=='authorised')return;
    let alive=true;
    setState('loading');
    requestOwner('club-goat-matrix').then(({response,payload})=>{
      if(!alive)return;
      if(response.ok&&payload.status==='measured'&&Array.isArray(payload.rows)){
        setResult(payload);setState('measured');
      }else setState('unavailable');
    }).catch(()=>alive&&setState('unavailable'));
    return()=>{alive=false;};
  },[authMode]);

  const options=GOAT_CHOICES.map(player=>player.name);
  const clubs=[...new Set((result?.rows||[]).map(row=>row.club_name))].sort((a,b)=>a.localeCompare(b));
  const getCount=(club,choice)=>(result?.rows||[]).find(row=>row.club_name===club&&row.goat_choice===choice)?.fan_count;
  return <section className="oc-panel oc-goat-matrix-panel">
    <div className="oc-panel-heading"><div><span className="oc-section-eyebrow">AGGREGATE PROFILE SIGNAL · NO CHAT CONTENT</span><h3>Club support × GOAT choice</h3></div><span className="oc-outline-tag">MINIMUM CELL · 5</span></div>
    {authMode!=='authorised'?<div className="oc-goat-matrix-state"><ShieldCheck size={16}/><span>Local UI demo: owner analytics are not requested and no server data is loaded.</span></div>
      :state==='loading'?<Skeleton label="Loading server-side aggregate…" rows={2}/>
        :state==='unavailable'?<div className="oc-goat-matrix-state"><AlertTriangle size={16}/><span>Aggregate unavailable. The owner endpoint and reviewed database function must both be configured.</span></div>
          :clubs.length===0?<div className="oc-goat-matrix-state"><Users size={16}/><span>No reportable club-choice groups yet. This does not distinguish zero choices from groups suppressed below five.</span></div>
            :<div className="oc-goat-matrix-table-wrap"><table className="oc-goat-matrix-table"><caption>Profiles grouped by primary club and optional GOAT choice</caption><thead><tr><th scope="col">Supported club</th>{options.map(choice=><th scope="col" key={choice}>{choice}</th>)}</tr></thead><tbody>{clubs.map(club=><tr key={club}><th scope="row">{club}</th>{options.map(choice=>{const count=getCount(club,choice);return <td key={choice}>{count===undefined?<abbr title="Zero or under-five group; intentionally not distinguishable">—</abbr>:count.toLocaleString()}</td>;})}</tr>)}</tbody></table></div>}
    <p className="oc-goat-matrix-foot">Only server-computed aggregate counts are returned. Cells below five are suppressed; a dash is not a measured zero. GOAT choice is separate from favourite-player text. Country breakdown is not collected.</p>
    {state==='measured'&&result?.generated_at&&<div className="oc-goat-matrix-stamp"><DataStamp>Aggregate checked {new Date(result.generated_at).toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'})}</DataStamp></div>}
  </section>;
}

function ModulePage({ slug, onNavigate, authMode }) {
  const copy = PAGE_COPY[slug] || PAGE_COPY.analytics;
  const [clubQuery, setClubQuery] = useState('');
  const [selectedClub, setSelectedClub] = useState(null);
  const [fanQuery, setFanQuery] = useState('');
  const [clubCatalogue,setClubCatalogue]=useState([]);
  useEffect(()=>{
    if(slug!=='clubs')return;
    let alive=true;
    import('../clubCatalogData.json').then(({default:records})=>alive&&setClubCatalogue(records)).catch(()=>alive&&setClubCatalogue([]));
    return()=>{alive=false;};
  },[slug]);
  const results = useMemo(() => {
    const q=clubQuery.trim().toLowerCase(); if(!q)return [];
    return clubCatalogue.filter(club=>`${club.name} ${club.country} ${club.league}`.toLowerCase().includes(q)).slice(0,8);
  },[clubQuery,clubCatalogue]);

  return <>
    <div className="oc-module-lead"><div><span className="oc-section-eyebrow">{copy.eyebrow}</span><h2>{META[slug]?.[0]}</h2><p>{META[slug]?.[1]}</p></div><span className="oc-module-state"><i/>DATA SOURCE PENDING</span></div>
    {slug==='clubs'&&<ClubGoatMatrix authMode={authMode}/>}
    {slug==='clubs'&&<section className="oc-panel"><div className="oc-panel-heading"><div><span className="oc-section-eyebrow">FIXTURES · SERVICE NOT CONNECTED</span><h3>Tracked clubs and synchronization</h3></div><span className="oc-outline-tag">UNAVAILABLE</span></div><p>Fixture mappings, last successful sync, failures and quota cannot be verified until the reviewed fixture service is connected. No provider key is displayed here.</p><div className="oc-empty-row"><button className="oc-secondary-btn" disabled>Add tracked club</button><button className="oc-secondary-btn" disabled>Remove tracked club</button><button className="oc-secondary-btn" disabled>Sync now</button></div></section>}
    {slug==='clubs'&&<section className="oc-panel oc-catalogue-panel"><div className="oc-panel-heading"><div><span className="oc-section-eyebrow">LOCAL CATALOGUE · NOT AUDIENCE DATA</span><h3>Club catalogue lookup</h3></div><span className="oc-outline-tag">{clubCatalogue.length?`${clubCatalogue.length.toLocaleString()} ENTRIES`:'CATALOGUE LOADING'}</span></div><div className="oc-catalogue-search"><Search size={16}/><input aria-label="Search existing club catalogue" value={clubQuery} onChange={e=>setClubQuery(e.target.value)} placeholder="Search club, country or league"/></div>{results.length>0&&<div className="oc-club-results">{results.map(club=><button key={club.id} onClick={()=>{setSelectedClub(club);setClubQuery('')}}><img src={club.crest} alt=""/><span><b>{club.name}</b><small>{club.country}{club.league?` · ${club.league}`:''}</small></span><ArrowRight size={14}/></button>)}</div>}{selectedClub&&<div className="oc-selected-club"><img src={selectedClub.crest} alt=""/><div><b>{selectedClub.name}</b><small>{selectedClub.id} · {selectedClub.country} · catalogue record only</small></div><button onClick={()=>setSelectedClub(null)} aria-label="Clear selected club"><X size={15}/></button></div>}<p className="oc-catalogue-foot">Catalogue entry is local reference data. It does not imply any registered supporters or club analytics.</p></section>}
    {slug==='fans'&&<section className="oc-panel oc-directory-panel"><div className="oc-panel-heading"><div><span className="oc-section-eyebrow">PRIVACY-SCOPED DIRECTORY</span><h3>Find an anonymous fan</h3></div><span className="oc-outline-tag">SERVER SEARCH REQUIRED</span></div><div className="oc-directory-search"><Search size={16}/><input aria-label="Search fan directory" value={fanQuery} onChange={e=>setFanQuery(e.target.value)} placeholder="Fan ID or club — search is not sent until authorised API is connected" disabled/><button disabled>Search</button></div><p className="oc-catalogue-foot">Search is disabled: no server-authorised, paginated fan-management endpoint is connected. No identities are downloaded to the browser.</p></section>}
    {slug==='settings'&&<div className="oc-settings-cards"><SettingCard icon={LockKeyhole} title="Owner access" status="MFA required" detail="No public registration. Access requires an existing, manually provisioned owner with a verified authenticator."/><SettingCard icon={ShieldCheck} title="Session security" status="HttpOnly cookie" detail="The owner API is designed to use an encrypted, HttpOnly, SameSite=Strict session cookie over HTTPS."/><SettingCard icon={Activity} title="Audit events" status="Integration pending" detail="Login audit writes require the server-only Supabase service key and a functioning audit table."/></div>}
    {slug==='operations'&&<div className="oc-capacity-note"><div className="oc-capacity-glyph"><Signal size={22}/></div><div><span className="oc-section-eyebrow">TARGET · NOT A CAPACITY CLAIM</span><b>500,000 connected fans / ~250,000 conversations</b><p>Current tested capacity is unavailable. A staged load-test result is required before showing headroom.</p></div><span className="oc-outline-tag">NOT LOAD-TESTED</span></div>}
    {slug==='safety'&&<div className="oc-privacy-callout"><ShieldCheck size={17}/><p><b>Conversation privacy boundary</b><br/>Routine moderation views do not expose private message content. Any exceptional safety investigation requires separate, time-limited authorization and an audit event.</p></div>}
    {slug==='advertising'&&<div className="oc-privacy-callout"><Sparkles size={17}/><p><b>AdSense is pending owner setup</b><br/>No credentials or account access are configured. No ads are placed in the private chat experience. This panel currently shows no revenue or policy status.</p></div>}
    {slug==='finance'&&<div className="oc-privacy-callout"><WalletCards size={17}/><p><b>USD is the reporting currency</b><br/>NGN conversion is hidden until an exchange-rate source and timestamp are recorded. Estimated earnings, finalised earnings and cash received will remain separate measures.</p></div>}
    {copy.metrics.length>0&&<MetricStrip metrics={copy.metrics}/>}
    <div className="oc-content-grid oc-module-panels">{copy.panels.map(([title,detail],i)=><EmptyPanel key={title} title={title} detail={detail} icon={i===0?Globe2:i===1?Activity:BarChart3} height="module"/>)}</div>
    {slug==='reports'&&<ReportsReview authMode="authorised"/>}
    {slug==='reports'&&<section className="oc-panel oc-report-list"><div className="oc-panel-heading"><div><span className="oc-section-eyebrow">REPORT CATALOGUE</span><h3>Scheduled & on-demand reports</h3></div><button className="oc-secondary-btn" disabled>Generate report</button></div><div className="oc-empty-row"><Clock3 size={16}/><span>Report generation is unavailable until source datasets and export audit logging are connected.</span></div></section>}
    <div className="oc-footer-note"><ShieldCheck size={14}/><span>No private conversation content is queried by this module.</span><button onClick={()=>onNavigate('')}>Back to overview<ArrowRight size={13}/></button></div>
  </>;
}

function ReportsReview({ authMode }) {
  const [state,setState]=useState(authMode==='authorised'?'loading':'unavailable');
  const [rows,setRows]=useState([]);
  const [busy,setBusy]=useState('');
  const load=()=>requestOwner('reports').then(({response,payload})=>{
    if(response.ok&&Array.isArray(payload.rows)){setRows(payload.rows);setState('ready');}else setState('unavailable');
  }).catch(()=>setState('unavailable'));
  useEffect(()=>{if(authMode==='authorised')load();},[authMode]);
  const review=async(id,status)=>{
    setBusy(id);
    const note=status==='actioned'||status==='dismissed'?(window.prompt?window.prompt('Optional note (max 500 characters)','')||'':''):'';
    await requestOwner('reports/review',{method:'POST',body:JSON.stringify({id,status,note})});
    setBusy('');load();
  };
  const open=rows.filter(r=>r.review_status==='open').length;
  return <section className="oc-panel oc-report-list"><div className="oc-panel-heading"><div><span className="oc-section-eyebrow">MODERATION</span><h3>User reports {state==='ready'&&`(${open} open of ${rows.length})`}</h3></div><button className="oc-secondary-btn" onClick={load}>Refresh</button></div>
    {state==='loading'&&<div className="oc-empty-row"><Clock3 size={16}/><span>Loading reports…</span></div>}
    {state==='unavailable'&&<div className="oc-empty-row"><AlertTriangle size={16}/><span>Reports are unavailable until owner sign-in and the database are connected.</span></div>}
    {state==='ready'&&rows.length===0&&<div className="oc-empty-row"><ShieldCheck size={16}/><span>No reports yet.</span></div>}
    {state==='ready'&&rows.map(r=><article key={r.id} style={{padding:'12px 14px',borderTop:'1px solid #ffffff14'}}>
      <div style={{display:'flex',justifyContent:'space-between',gap:10,fontSize:11,color:'#dce6f0'}}><b>{r.category}</b><span style={{color:'#8da1b8'}}>{new Date(r.created_at).toLocaleString()} · {r.review_status}</span></div>
      <p style={{fontSize:11,color:'#a8bed0',margin:'6px 0'}}>{r.details||'No explanation given.'}</p>
      <p style={{fontSize:10,color:'#7f93a9',margin:'0 0 8px'}}>Reported fan ref {r.reported_ref}{r.reviewer_note?` · Note: ${r.reviewer_note}`:''}</p>
      <div style={{display:'flex',gap:8,flexWrap:'wrap'}}>{['reviewed','dismissed','actioned','open'].filter(x=>x!==r.review_status).map(x=><button key={x} className="oc-secondary-btn" disabled={busy===r.id} onClick={()=>review(r.id,x)}>Mark {x}</button>)}</div>
    </article>)}
  </section>;
}


function SettingCard({ icon: Icon, title, status, detail }) {
  return <article className="oc-setting-card"><span className="oc-setting-icon"><Icon size={17}/></span><div><span className="oc-section-eyebrow">{status}</span><h3>{title}</h3><p>{detail}</p></div><MoreHorizontal size={16}/></article>;
}

function SearchBox({ onNavigate }) {
  const [query,setQuery]=useState('');
  const hits=useMemo(()=>query.trim()?NAV.filter(item=>item.label.toLowerCase().includes(query.toLowerCase())).slice(0,5):[],[query]);
  return <div className="oc-search-wrap"><Search size={16}/><input value={query} onChange={e=>setQuery(e.target.value)} aria-label="Search command centre" placeholder="Search modules…"/><kbd>⌘ K</kbd>{hits.length>0&&<div className="oc-search-results">{hits.map(item=><button key={item.path} onClick={()=>{onNavigate(item.path);setQuery('')}}>{item.label}<ArrowRight size={13}/></button>)}</div>}</div>;
}

function getRangeBounds(range, customStart, customEnd) {
  const now = new Date();
  const start = new Date(now);
  if (range === 'custom') {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(customStart) || !/^\d{4}-\d{2}-\d{2}$/.test(customEnd)) return null;
    const [sy,sm,sd]=customStart.split('-').map(Number),[ey,em,ed]=customEnd.split('-').map(Number);
    const from=new Date(sy,sm-1,sd),to=new Date(ey,em-1,ed+1);
    if(!Number.isFinite(from.getTime())||!Number.isFinite(to.getTime())||to<=from)return null;
    return {from:from.toISOString(),to:(to>now?now:to).toISOString(),previousFrom:new Date(from.getTime()-(to-from)).toISOString(),previousTo:from.toISOString()};
  }
  if (range === 'today') start.setHours(0,0,0,0);
  else if (range === 'yesterday') { start.setHours(0,0,0,0); start.setDate(start.getDate()-1); }
  else if (range === '7d') { start.setHours(0,0,0,0); start.setDate(start.getDate()-6); }
  else if (range === '30d') { start.setHours(0,0,0,0); start.setDate(start.getDate()-29); }
  else if (range === '90d') { start.setHours(0,0,0,0); start.setDate(start.getDate()-89); }
  else if (range === '12m') { start.setHours(0,0,0,0); start.setMonth(start.getMonth()-12); }
  const duration=now-start;
  return {from:start.toISOString(),to:now.toISOString(),previousFrom:new Date(start.getTime()-duration).toISOString(),previousTo:start.toISOString()};
}

function DateControls({ value, setValue, compare, setCompare, customStart, setCustomStart, customEnd, setCustomEnd }) {
  const [customOpen,setCustomOpen]=useState(false);
  return <div className="oc-date-controls"><label className="oc-date-select"><Clock3 size={14}/><select aria-label="Global date range" value={value} onChange={e=>{setValue(e.target.value);setCustomOpen(e.target.value==='custom')}}><option value="today">Today</option><option value="yesterday">Yesterday</option><option value="7d">Last 7 days</option><option value="30d">Last 30 days</option><option value="90d">Last 90 days</option><option value="12m">Last 12 months</option><option value="custom">Custom range</option></select><ChevronDown size={13}/></label>
    <label className="oc-compare-toggle"><input type="checkbox" checked={compare} onChange={e=>setCompare(e.target.checked)}/><span/>Compare</label>
    {customOpen&&<div className="oc-custom-dates"><label>From<input type="date" value={customStart} onChange={e=>setCustomStart(e.target.value)}/></label><label>To<input type="date" value={customEnd} onChange={e=>setCustomEnd(e.target.value)}/></label><button onClick={()=>setCustomOpen(false)} disabled={!customStart||!customEnd}>Apply</button></div>}
  </div>;
}

export default function OwnerPortal({ onHome }) {
  const [auth,setAuth]=useState('checking');
  const [route,setRoute]=useState(()=>ownerRouteSegment(window.location.pathname));
  const [collapsed,setCollapsed]=useState(false);
  const [mobileNav,setMobileNav]=useState(false);
  const [range,setRange]=useState('30d');
  const [compare,setCompare]=useState(false);
  const [customStart,setCustomStart]=useState('');
  const [customEnd,setCustomEnd]=useState('');
  const [alertsOpen,setAlertsOpen]=useState(false);
  const [accountOpen,setAccountOpen]=useState(false);
  const [refreshedAt,setRefreshedAt]=useState('—');
  const [overview,setOverview]=useState(null);
  const [apiError,setApiError]=useState('');

  const navigate=useCallback(path=>{
    const next=path?`/owner-portal/${path}`:'/owner-portal';
    if(window.location.pathname!==next)window.history.pushState({},'',next);
    setRoute(path||'');setMobileNav(false);window.scrollTo({top:0,behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
  },[]);
  const refresh=useCallback(async()=>{
    setAuth('checking');
    try{
      const {response,payload}=await requestOwner('session');
      if(response.ok&&payload.authenticated===true){setAuth('authorised');setApiError('');setRefreshedAt(new Date().toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'}));return true;}
      if(response.status===401){setAuth('signed-out');return false;}
      if(response.status===403){setAuth('denied');return false;}
      if(response.status===428){setAuth('mfa-required');return false;}
      setAuth('unconfigured');setApiError(payload.error||'owner_api_unavailable');return false;
    }catch{setAuth('unconfigured');setApiError('network_unavailable');return false;}
  },[]);
  useEffect(()=>{
    let alive=true;
    const check=async()=>{
      const {response,payload}=await requestOwner('session').catch(()=>({response:{ok:false,status:503},payload:{}}));
      if(!alive)return;
      setRefreshedAt(new Date().toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'}));
      if(response.ok&&payload.authenticated===true){setAuth('authorised');setApiError('');}
      else if(response.ok&&payload.setup_required===true)setAuth('setup');
      else if(response.status===401)setAuth('signed-out');
      else if(response.status===403)setAuth('denied');
      else if(response.status===428)setAuth('mfa-required');
      else {setAuth('unconfigured');setApiError(payload.error||'owner_api_unavailable');}
    };
    check();
    const pop=()=>{const path=ownerRouteSegment(window.location.pathname);setRoute(path);};
    window.addEventListener('popstate',pop);
    return()=>{alive=false;window.removeEventListener('popstate',pop);};
  },[]);
  useEffect(()=>{
    if(auth!=='authorised')return;
    let alive=true;
    const bounds=getRangeBounds(range,customStart,customEnd);
    const query=new URLSearchParams();
    if(bounds){query.set('from',bounds.from);query.set('to',bounds.to);if(compare){query.set('previous_from',bounds.previousFrom);query.set('previous_to',bounds.previousTo);}}
    requestOwner(`overview?${query.toString()}`).then(({response,payload})=>{
      if(!alive)return;
      if(response.ok&&payload.status==='partial_data'){setOverview(payload);setRefreshedAt(new Date(payload.generated_at).toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'}));}else if(response.status===401){setAuth('signed-out');}else setApiError(payload.error||'overview_unavailable');
    }).catch(()=>alive&&setApiError('network_unavailable'));
    return()=>{alive=false;};
  },[auth,range,compare,customStart,customEnd]);

  const login=async(email,password)=>{
    try{
      const {response,payload}=await requestOwner('login',{method:'POST',body:JSON.stringify({email,password})});
      if(response.ok&&payload.mfa_required===true)return {ok:true,mfa:true};
      if(response.ok&&payload.authenticated===true){setAuth('authorised');return {ok:true};}
      const errors={owner_auth_not_configured:'Owner sign-in is not configured yet.',owner_mfa_enrollment_required:'Enrol a verified authenticator on the owner account to continue.',access_denied:'Access could not be verified. Check your owner credentials.',audit_unavailable:'The audit service is unavailable; sign-in was not completed.'};
      return {ok:false,code:payload.error,message:errors[payload.error]||'Sign-in could not be completed. Try again later.'};
    }catch{return {ok:false,code:'network_unavailable',message:'The owner authentication service could not be reached.'};}
  };
  const setup=async(email,password)=>{
    try{
      const {response,payload}=await requestOwner('setup',{method:'POST',body:JSON.stringify({email,password})});
      if(response.ok&&payload.authenticated===true){setAuth('authorised');return {ok:true};}
      const errors={setup_closed:'The owner account already exists. Sign in instead.',email_in_use:'That email is already registered. Sign in instead.',weak_password:'Use a password of at least 12 characters.',invalid_email:'Enter a valid email address.',owner_auth_not_configured:'Owner setup is not configured in this environment.',audit_unavailable:'The audit service is unavailable; setup was not completed.',login_temporarily_limited:'Too many attempts. Wait a minute and try again.'};
      return {ok:false,code:payload.error,message:errors[payload.error]||'Setup could not be completed. Try again later.'};
    }catch{return {ok:false,code:'network_unavailable',message:'The owner setup service could not be reached.'};}
  };
  const verifyMfa=async code=>{
    try{
      const {response,payload}=await requestOwner('mfa',{method:'POST',body:JSON.stringify({code})});
      if(response.ok&&payload.authenticated===true){setAuth('authorised');return {ok:true};}
      return {ok:false,message:payload.error==='mfa_session_expired'?'This verification session expired. Sign in again.':'That code could not be verified. Try again.'};
    }catch{return {ok:false,message:'The MFA service could not be reached.'};}
  };
  const enterLocalDemo=()=>{setOverview(null);setApiError('');setRefreshedAt('—');setAuth('local-demo');};
  const logout=async()=>{
    if(auth!=='local-demo')try{await requestOwner('logout',{method:'POST',body:'{}'});}catch{}
    setOverview(null);setAuth('signed-out');setAccountOpen(false);navigate('');
  };

  if(auth==='checking')return <main className="oc-auth-screen"><div className="oc-checking-card"><Skeleton label="Verifying owner access…" rows={2}/><b>Verifying owner access</b><p>Checking server-authorised session and MFA assurance.</p></div></main>;
  if(auth!=='authorised'&&auth!=='local-demo'){
    if(auth==='denied')return <main className="oc-auth-screen"><div className="oc-checking-card"><span className="oc-denied-icon"><LockKeyhole size={20}/></span><h1>Access unavailable</h1><p>This portal is restricted. If you believe you should have access, contact the system owner.</p><button className="oc-primary-btn" onClick={onHome}>Return to FANGER<ArrowLeft size={15}/></button></div></main>;
    const status=auth==='unconfigured'?'unconfigured':auth;
    return <AuthGate status={status} onSignIn={login} onSetup={setup} onVerify={verifyMfa} onRefresh={refresh} onBack={onHome} onDemo={enterLocalDemo}/>;
  }

  const page=Object.hasOwn(META,route)?route:'';
  const meta=META[page];
  const dateLabel={today:'Today',yesterday:'Yesterday','7d':'Last 7 days','30d':'Last 30 days','90d':'Last 90 days','12m':'Last 12 months',custom:'Custom range'}[range];
  return <div className={`owner-console ${collapsed?'oc-sidebar-collapsed':''} ${mobileNav?'oc-mobile-nav-open':''}`}>
    <aside className="oc-sidebar">
      <div className="oc-sidebar-brand"><button className="oc-logo-button" onClick={()=>navigate('')} aria-label="FANGER Owner Command Centre home"><BrandMark/></button><button className="oc-sidebar-collapse" onClick={()=>setCollapsed(v=>!v)} aria-label={collapsed?'Expand navigation':'Collapse navigation'}><Menu size={16}/></button></div>
      <div className="oc-command-label"><span className="oc-command-dot"/>OWNER COMMAND CENTRE</div>
      <nav className="oc-nav" aria-label="Owner portal navigation">
        {['Command','Intelligence','Product','Trust','Business','Admin'].map(group=><div className="oc-nav-group" key={group}><span className="oc-nav-group-label">{group}</span>{NAV.filter(item=>item.group===group).map(item=>{const active=page===item.path;const Icon=item.icon;return <a key={item.path||'overview'} href={item.path?`/owner-portal/${item.path}`:'/owner-portal'} className={`oc-nav-item ${active?'active':''}`} aria-current={active?'page':undefined} title={collapsed?item.label:undefined} onClick={event=>{event.preventDefault();navigate(item.path)}}><Icon size={16}/><span>{item.label}</span>{item.path==='safety'&&<i className="oc-nav-status-dot"/>}</a>})}</div>)}
      </nav>
      <div className="oc-sidebar-bottom"><div className="oc-privacy-chip"><ShieldCheck size={15}/><span><b>Privacy by design</b><small>No routine chat-content access</small></span></div><button className="oc-back-product" onClick={onHome}><ArrowLeft size={15}/><span>Back to FANGER</span></button></div>
    </aside>
    {mobileNav&&<button className="oc-mobile-scrim" aria-label="Close navigation" onClick={()=>setMobileNav(false)}/>}
    <main className="oc-main">
      <header className="oc-topbar"><button className="oc-mobile-menu" aria-label="Open navigation" onClick={()=>setMobileNav(true)}><Menu size={19}/></button><div className="oc-breadcrumb"><span>FANGER</span><span>/</span><b>{page?meta[0]:'Command Centre'}</b></div><div className="oc-topbar-actions"><SearchBox onNavigate={navigate}/><DateControls value={range} setValue={setRange} compare={compare} setCompare={setCompare} customStart={customStart} setCustomStart={setCustomStart} customEnd={customEnd} setCustomEnd={setCustomEnd}/><div className="oc-topbar-pop"><button className={`oc-icon-btn ${alertsOpen?'selected':''}`} aria-label="Open alerts" onClick={()=>{setAlertsOpen(v=>!v);setAccountOpen(false)}}><Bell size={17}/><i/></button>{alertsOpen&&<div className="oc-popover"><b>Alert centre</b><p>Alerting is not connected. No incident state is being inferred.</p><DataStamp/></div>}</div><div className="oc-topbar-pop"><button className="oc-account-btn" onClick={()=>{setAccountOpen(v=>!v);setAlertsOpen(false)}}><span className="oc-avatar">{auth==='local-demo'?'D':'FO'}</span><span className="oc-account-copy"><b>{auth==='local-demo'?'Local UI demo':'Authorised owner'}</b><small>{auth==='local-demo'?'NO SERVER ACCESS':'OWNER · MFA'}</small></span><ChevronDown size={13}/></button>{accountOpen&&<div className="oc-popover oc-account-pop"><b>{auth==='local-demo'?'Local UI demo':'Owner session'}</b><p>{auth==='local-demo'?'No server authentication or owner session is active.':'Server-verified access. Session actions are recorded.'}</p><button onClick={logout}><LogOut size={14}/>{auth==='local-demo'?'Exit demo':'Sign out'}</button></div>}</div></div></header>
      <div className="oc-main-scroll"><section className="oc-page-heading"><div><span className="oc-section-eyebrow">{page?NAV.find(x=>x.path===page)?.group.toUpperCase():'PRIVATE OPERATIONS'}</span><h1>{meta[0]}<span className="oc-heading-period">{page?'':' / Overview'}</span></h1><p>{meta[1]}</p></div><div className="oc-heading-meta"><span className={`oc-command-version ${auth==='local-demo'?'oc-demo-session':''}`}><span className="oc-live-dot"/>{auth==='local-demo'?'LOCAL DEMO · NOT AUTHENTICATED':'OWNER SESSION ACTIVE'}</span><span className="oc-range-summary">{dateLabel}{compare?' · compared to prior period':''}</span></div></section>
        {auth==='local-demo'&&<div className="oc-local-demo-banner" role="status"><Sparkles size={16}/><span><b>Local UI demo — not authenticated.</b> This walkthrough uses no owner account, server session or live data. Metrics and connected features remain unavailable.</span><button onClick={logout}>Exit demo</button></div>}
        {apiError&&<div className="oc-api-warning"><AlertTriangle size={15}/><span>Dashboard data unavailable: {apiError==='owner_api_unavailable'?'the protected data API is not connected.':apiError==='network_unavailable'?'the API could not be reached.':'the integration is pending.'}</span><button onClick={()=>setApiError('')} aria-label="Dismiss message"><X size={14}/></button></div>}
        <div className="oc-page-content" key={page}>{page===''?<Overview refreshedAt={refreshedAt} overview={overview}/>:<ModulePage slug={page} onNavigate={navigate} authMode={auth}/>}</div>
        <footer className="oc-app-footer"><span><BrandMark/> <i>OWNER COMMAND CENTRE</i></span><span>USD reporting · Data sources: integration pending · Do not use for capacity claims</span><button onClick={()=>navigate('settings')}>Security<ArrowRight size={12}/></button></footer>
      </div>
    </main>
  </div>;
}
