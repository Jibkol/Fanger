// Reuse a cryptographically random key for retries of the exact same in-memory
// attempt. This is not a durable outbox; reloading loses the key and draft.
export function messageAttempt(previous, {sessionId, body, replyToId}, randomUUID) {
  const reply = replyToId || null;
  if (previous && previous.sessionId === sessionId && previous.body === body && previous.replyToId === reply) return previous;
  if (typeof randomUUID !== 'function') throw new Error('secure_random_unavailable');
  const id = randomUUID();
  if (typeof id !== 'string' || !id) throw new Error('secure_random_unavailable');
  return {sessionId, body, replyToId: reply, id};
}
