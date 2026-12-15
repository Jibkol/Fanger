import './skeleton.css';

// Decorative placeholders are hidden from assistive technology; the status
// announces what is actually loading without inventing content or data.
export default function Skeleton({label='Loading…',page=false,rows=3}) {
 return <div className={`skeleton ${page?'skeleton-page':''}`} role="status" aria-label={label}>
  <span className="skeleton-sr">{label}</span>
  <div aria-hidden="true" className="skeleton-content">
   {page&&<><div className="skeleton-bar skeleton-brand"/><div className="skeleton-bar skeleton-title"/><div className="skeleton-bar skeleton-subtitle"/></>}
   <div className="skeleton-list">{Array.from({length:rows},(_,i)=><div className="skeleton-card" key={i}><div className="skeleton-bar skeleton-avatar"/><div className="skeleton-lines"><div className="skeleton-bar skeleton-line-long"/><div className="skeleton-bar skeleton-line-short"/></div></div>)}</div>
  </div>
 </div>;
}
