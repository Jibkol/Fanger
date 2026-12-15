// A browser network connection does not establish a working Realtime stream.
export function realtimeNotice(status) {
  if (status === 'connecting') return 'Connecting live updates…';
  if (status === 'recovering') return 'Live updates connected. Checking for missed messages…';
  if (status === 'unavailable') return 'Live updates are unavailable. Messages may be delayed; check your connection.';
  if (status === 'history_unavailable') return 'Live updates connected, but missed messages could not be loaded.';
  return '';
}
export function realtimeChannelState(status) {
  if (status === 'SUBSCRIBED') return 'recovering';
  if (['CHANNEL_ERROR','TIMED_OUT','CLOSED'].includes(status)) return 'unavailable';
  return null;
}
