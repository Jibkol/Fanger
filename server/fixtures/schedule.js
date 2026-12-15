// Pure planning policy, not a scheduler or distributed quota enforcement.
// Provider response quota must be fresh and reservations atomic before using this.
export function shouldRefresh({now,lastSuccess,hasLive=false}) {
 if(!Number.isFinite(now)||(!Number.isFinite(lastSuccess)&&lastSuccess!==null))return false;
 if(lastSuccess===null)return true;if(lastSuccess>now)return false;
 return now-lastSuccess >= (hasLive?30*60*1000:12*60*60*1000);
}
export function hasBudget({remaining,reserved=0,headroom=2}) {
 if(![remaining,reserved,headroom].every(n=>Number.isSafeInteger(n)&&n>=0))return false;
 return remaining-reserved>headroom;
}
