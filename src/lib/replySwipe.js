// Direction locks early so a vertical scroll cannot turn into an accidental reply.
export const REPLY_SWIPE_THRESHOLD = 68;
export function updateReplySwipe(dx, dy, mode = 'pending') {
  if (mode === 'cancelled') return { mode, offset: 0, armed: false };
  if (mode === 'pending') {
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 9) return { mode, offset: 0, armed: false };
    mode = dx > 0 && dx > Math.abs(dy) * 1.2 ? 'horizontal' : 'cancelled';
  }
  if (mode !== 'horizontal') return { mode, offset: 0, armed: false };
  const distance = Math.max(0, dx);
  return { mode, offset: Math.min(72, distance * 0.7), armed: distance >= REPLY_SWIPE_THRESHOLD && Math.abs(dy) <= Math.max(40, distance * 0.75) };
}
