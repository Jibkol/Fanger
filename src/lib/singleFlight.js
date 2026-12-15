// Synchronous guard: React state updates alone do not block same-tick events.
export function acquireSingleFlight(ref) {
  if (ref.current) return null;
  ref.current = true;
  let released = false;
  return () => { if (!released) { released = true; ref.current = false; } };
}
