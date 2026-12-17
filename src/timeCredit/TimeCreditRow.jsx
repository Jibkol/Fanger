import { useEffect, useState } from 'react';
import { formatTC, useTimeCredit } from './creditStore.js';
import TimeCreditAdModal from './TimeCreditAdModal.jsx';
import './timeCredit.css';

/** Stopwatch illustration, reference-layout style, in FANGER colours. */
export function StopwatchIcon({ size = 46 }) {
  return (
    <svg className="tc-row-icon" width={size} height={size} viewBox="0 0 48 48" aria-hidden="true">
      <rect x="20.5" y="2" width="7" height="5" rx="1.6" fill="#073769" />
      <rect x="33" y="8.5" width="4.5" height="7" rx="2" transform="rotate(45 35 12)" fill="#073769" />
      <circle cx="24" cy="27" r="18" fill="#073769" />
      <circle cx="24" cy="27" r="14.2" fill="#F1EDE4" />
      <path d="M24 27 L24 16.5" stroke="#D37A58" strokeWidth="2.8" strokeLinecap="round" />
      <circle cx="24" cy="27" r="2.2" fill="#D37A58" />
      <path d="M24 15.5v2.2M33.5 27h-2.2M24 38.5v-2.2M14.5 27h2.2" stroke="#073769" strokeWidth="1.6" strokeLinecap="round" opacity=".55" />
    </svg>
  );
}

/**
 * The time-credit card row, laid out exactly like the reference:
 * stopwatch icon · "Time Credit:" label + bold balance · [AD] Add Time pill.
 * Used on the homepage card and as the in-chat strip (compact).
 */
export default function TimeCreditRow({ compact = false }) {
  const { secs } = useTimeCredit();
  const [adOpen, setAdOpen] = useState(false);
  const [toast, setToast] = useState('');

  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(''), 3400);
    return () => clearTimeout(id);
  }, [toast]);

  const stage = secs <= 60 ? 'critical' : secs <= 300 ? 'low' : '';
  const closeAd = ({ claimed }) => {
    setAdOpen(false);
    setToast(claimed ? '1 hour added to your chat time.' : 'Closed early — no chat time was added.');
  };

  return (
    <>
      <div className={`tc-row-card${compact ? ' tc-row-compact' : ''}${stage ? ` tc-row-${stage}` : ''}`} role="status" aria-label="Chat time credit">
        <StopwatchIcon size={compact ? 38 : 46} />
        <div className="tc-row-text">
          <span className="tc-row-label">Time Credit:</span>
          <strong className={`tc-row-value${stage ? ` tc-value-${stage}` : ''}`}>{formatTC(secs)}</strong>
        </div>
        <button type="button" className="tc-row-add" onClick={() => setAdOpen(true)}>
          <span className="tc-ad-chip">AD</span> Add Time
        </button>
      </div>
      {adOpen && <TimeCreditAdModal onClose={closeAd} />}
      {toast && <div className={`tc-toast${toast.startsWith('1 hour') ? ' tc-toast-ok' : ''}`} role="status">{toast}</div>}
    </>
  );
}
