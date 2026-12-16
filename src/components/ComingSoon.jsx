import './coming-soon.css';

/* Honest placeholder shown while a FANGER feature is still being prepared.
   Pure CSS animation, no external assets, respects reduced-motion. */
export default function ComingSoon({variant = 'fixtures'}) {
  const groups = variant === 'groups';
  return (
    <section className={`coming-soon coming-soon-${variant}`} aria-label="Coming soon">
      <div className="coming-soon-art" aria-hidden="true">
        <span className="coming-soon-ring" />
        <span className="coming-soon-ring" />
        <span className="coming-soon-ring" />
        <svg className="coming-soon-ball" viewBox="0 0 100 100" aria-hidden="true">
          <circle cx="50" cy="50" r="44" fill="#FFFEFA" stroke="currentColor" strokeWidth="4" />
          <path d="M50 35 64.3 45.4 58.8 62.1 41.2 62.1 35.7 45.4Z" fill="currentColor" />
          <path d="M50 35V7M64.3 45.4 91.5 36.6M58.8 62.1 75.8 85.3M41.2 62.1 24.2 85.3M35.7 45.4 8.5 36.6" stroke="currentColor" strokeWidth="3.6" strokeLinecap="round" fill="none" />
        </svg>
      </div>
      <p className="coming-soon-kicker">{groups ? 'THE CLUBHOUSE IS WARMING UP' : 'THE CALENDAR IS BEING PREPARED'}</p>
      <h2>Coming <em>soon</em><span>.</span></h2>
      <p className="coming-soon-copy">
        {groups
          ? 'Group conversations and match discussions will open here. We are building a place for fans to talk football together.'
          : 'Fixtures, kick-off times and match discussions will appear here. We are preparing the football calendar with care.'}
      </p>
      <div className="coming-soon-dots" aria-hidden="true"><i /><i /><i /></div>
    </section>
  );
}
