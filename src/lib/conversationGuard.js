// A completed request may update UI only if it still belongs to the active room.
export function isCurrentConversation(mounted, currentId, requestId) {
  return Boolean(mounted && requestId && currentId === requestId);
}
