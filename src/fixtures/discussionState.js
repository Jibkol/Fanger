// Only server-provided room state may label a discussion open or closed.
// Fixture status and the visitor's clock are not authorization signals.
export function discussionState(room) {
  if (room?.archived === true) return {key:'archived',label:'Archived · history is read-only'};
  switch(room?.discussion_state) {
    case 'open': return {key:'open',label:'Discussion open'};
    case 'not_open': return {key:'upcoming',label:'Discussion not yet open'};
    case 'closed': return {key:'closed',label:'Discussion closed'};
    default: return {key:'unconfirmed',label:'Discussion availability unconfirmed'};
  }
}
