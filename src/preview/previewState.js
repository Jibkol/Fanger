// Local simulation only. This module never imports or calls the production chat service.
export const EMOJI = Object.freeze(['⚽','💙','❤️','😂','🔥','👏','🐐','😭','🤝','🏆','💀','😍']);
export const initialPreviewState = () => ({messages: [], replies: {A: null, B: null}, drafts: {A: '', B: ''}, online: {A: true, B: true}, room: 'active', counter: 0});
const validUser = user => user === 'A' || user === 'B';
export function previewReducer(state, action) {
  if (action.type === 'reset') return initialPreviewState();
  if (action.type === 'room') return ['active', 'ended'].includes(action.value) ? {...state, room: action.value} : state;
  if (!validUser(action.user)) return state;
  const user = action.user;
  switch (action.type) {
    case 'online': return {...state, online: {...state.online, [user]: Boolean(action.value)}};
    case 'draft': return {...state, drafts: {...state.drafts, [user]: String(action.value).slice(0, 2000)}};
    case 'reply': return {...state, replies: {...state.replies, [user]: state.messages.some(m => m.id === action.id) ? action.id : null}};
    case 'send': {
      const body = state.drafts[user].trim();
      if (!body || !state.online[user] || state.room !== 'active') return state;
      const id = `preview-${state.counter + 1}`;
      return {...state, counter: state.counter + 1, messages: [...state.messages, {id, sender: user, body, replyTo: state.replies[user], reactions: {}}], drafts: {...state.drafts, [user]: ''}, replies: {...state.replies, [user]: null}};
    }
    case 'react': {
      if (!EMOJI.includes(action.emoji) || !state.online[user] || state.room !== 'active') return state;
      return {...state, messages: state.messages.map(m => m.id !== action.id ? m : {...m, reactions: {...m.reactions, [user]: m.reactions[user] === action.emoji ? null : action.emoji}})};
    }
    default: return state;
  }
}
