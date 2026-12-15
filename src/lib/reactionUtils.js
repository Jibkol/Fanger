export function summarizeReactions(reactions, messageId, userId) {
  const counts = {};
  let selected = null;
  for (const reaction of reactions) {
    if (reaction.message_id !== messageId) continue;
    counts[reaction.emoji] = (counts[reaction.emoji] || 0) + 1;
    if (reaction.user_id === userId) selected = reaction.emoji;
  }
  return {counts, selected};
}
export function nextReaction(selected, clicked) { return selected === clicked ? null : clicked; }
