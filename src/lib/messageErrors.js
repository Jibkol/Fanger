// Classify only explicit RPC errors. Unknown/network failures remain ambiguous:
// the server may have committed even if the response was lost.
export function classifyMessageError(error) {
  switch (error?.code) {
    case 'PGRST202': case '42883': return 'secure_send_unavailable';
    case '28000': case '401': return 'not_authenticated';
    case '42501': return 'not_authorized';
    case 'P0001': return 'conversation_ended';
    case '22023': case '22P02': case '23514': return 'invalid_message';
    case '23505': return 'idempotency_conflict';
    default: return 'send_unconfirmed';
  }
}
export function messageFailureText(reason) {
  switch (reason) {
    case 'secure_send_unavailable': return 'Secure messaging is not enabled on this service. Your message was not sent.';
    case 'not_authenticated': return 'Your chat identity could not be verified. Reconnect and try again.';
    case 'not_authorized': return 'You cannot send to this conversation.';
    case 'conversation_ended': return 'This conversation has ended. If an earlier send was unconfirmed, it may already have been delivered.';
    case 'invalid_message': return 'This message or reply is invalid. Please check it and try again.';
    case 'idempotency_conflict': return 'This message could not be safely retried. Check the conversation before sending again.';
    default: return 'Delivery could not be confirmed. You can retry this unchanged message; do not reload until it is confirmed.';
  }
}

export function isValidMessageResult(row, sessionId, userId) {
  return Boolean(row && typeof row.id === 'string' && row.id && row.session_id === sessionId && row.sender_id === userId && typeof row.body === 'string' && typeof row.created_at === 'string');
}
