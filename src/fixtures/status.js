const statuses={scheduled:'Scheduled',live:'Live',half_time:'Half-time',extra_time:'Extra time',penalties:'Penalties',full_time:'Full-time',postponed:'Postponed',cancelled:'Cancelled',abandoned:'Abandoned',suspended:'Suspended',awarded:'Awarded'};
export function fixtureStatus(fixture) {
  return statuses[fixture?.status] || fixture?.providerStatus || 'Status unavailable';
}
