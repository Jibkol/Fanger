// Build a PostgREST keyset condition only from validated values returned by
// the database. UUID and RFC3339 timestamp exclude PostgREST filter syntax.
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TIMESTAMP = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?(?:Z|[+-]\d{2}:\d{2})$/;
export function messagePageCursor(row) {
  if (!row || typeof row.id !== 'string' || !UUID.test(row.id) || typeof row.created_at !== 'string' || !TIMESTAMP.test(row.created_at)) throw new Error('invalid_message_cursor');
  return `created_at.gt.${row.created_at},and(created_at.eq.${row.created_at},id.gt.${row.id})`;
}

// fetchPage receives a validated PostgREST cursor and column choice. It must
// return {data,error}; this helper is independent of Supabase for local testing.
export async function collectMessagePages(fetchPage, pageSize = 300) {
  if (!Number.isInteger(pageSize) || pageSize < 1) throw new Error('invalid_page_size');
  const messages = [], seen = new Set();
  let cursor = null, includeReply = true;
  for (;;) {
    const {data,error} = await fetchPage({cursor,includeReply,pageSize});
    if (error && includeReply && (error.code === '42703' || error.code === 'PGRST204')) {
      includeReply = false;
      continue;
    }
    if (error || !Array.isArray(data)) return {ok:false,reason:'messages_unavailable'};
    messages.push(...data);
    if (data.length < pageSize) return {ok:true,messages};
    const next = messagePageCursor(data[data.length-1]);
    if (seen.has(next)) return {ok:false,reason:'messages_unavailable'};
    seen.add(next);
    cursor = next;
  }
}
