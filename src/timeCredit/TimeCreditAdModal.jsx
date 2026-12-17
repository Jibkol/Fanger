import { useEffect, useState } from 'react';
import { timeCredit } from './creditStore.js';

/**
 * Rewarded-ad demonstration. Clearly labelled as a demonstration:
 * no real ad network is connected and no revenue is generated.
 * Completing it adds exactly +1 hour; closing early adds nothing.
 */
export default function TimeCreditAdModal({ onClose }) {
  const [phase, setPhase] = useState('watching'); // watching -> claimable
  const [left, setLeft] = useState(6);

  useEffect(() => {
    if (phase !== 'watching') return;
    if (left <= 0) { setPhase('claimable'); return; }
    const id = setTimeout(() => setLeft(l => l - 1), 1000);
    return () => clearTimeout(id);
  }, [phase, left]);

  const claim = () => {
    timeCredit.addSeconds(3600); // exactly +01h:00m:00s
    onClose({ claimed: true });
  };
  const cancel = () => onClose({ claimed: false });

  return (
    <div className="tc-ad-backdrop" onClick={cancel}>
      <div className="tc-ad-modal" role="dialog" aria-modal="true" aria-label="Advertisement demonstration" onClick={e => e.stopPropagation()}>
        <button className="tc-ad-close" aria-label="Close advertisement" onClick={cancel}>×</button>
        <div className="tc-ad-demo-tag">DEMONSTRATION</div>
        <h3 className="tc-ad-title">Add chat time</h3>
        <div className="tc-ad-frame">
          <span className="tc-ad-frame-tag">AD</span>
          <b>MatchDay Coffee</b>
          <p>Half-time energy, full-time flavour.</p>
          <small>MatchDay Coffee is a fictional brand shown for this demonstration.</small>
        </div>
        <p className="tc-ad-disclaimer">This is a simulated advertisement for demonstration purposes. No real ad network is connected and no revenue is generated.</p>
        {phase === 'watching' ? (
          <button className="tc-ad-watch" disabled>Reward unlocks in {left}s — closing early adds no time</button>
        ) : (
          <button className="tc-ad-claim" onClick={claim}>Claim +1 hour</button>
        )}
      </div>
    </div>
  );
}
