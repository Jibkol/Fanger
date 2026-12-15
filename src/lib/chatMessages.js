// PostgreSQL returns timestamptz with up to six fractional digits. Lexical
// ordering is incorrect when offsets or precision differ; preserve microseconds.
function instantMicros(value) {
  if (typeof value !== 'string') return null;
  const m = /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2})(?:\.(\d{1,6}))?(Z|[+-]\d{2}:\d{2})$/.exec(value);
  if (!m) return null;
  const ms = Date.parse(m[1] + m[3]);
  return Number.isFinite(ms) ? BigInt(ms) * 1000n + BigInt((m[2] || '').padEnd(6, '0')) : null;
}
// Merge durable history and at-least-once realtime deliveries by server message id.
export function mergeChatMessages(previous, incoming) {
  return Array.from(new Map([...previous, ...incoming].map(message => [message.id, message])).values())
    .sort((a, b) => {
      const x=instantMicros(a.createdAt), y=instantMicros(b.createdAt);
      if(x===null && y!==null)return 1;
      if(x!==null && y===null)return -1;
      if(x!==null && y!==null && x!==y)return x<y?-1:1;
      return String(a.id).localeCompare(String(b.id));
    });
}
