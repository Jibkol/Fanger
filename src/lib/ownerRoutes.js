// Both documented entry points use the same owner authentication gate.
export function isOwnerPath(pathname) {
  return /^\/owner(?:-portal)?(?:\/|$)/.test(pathname);
}
export function ownerRouteSegment(pathname) {
  return isOwnerPath(pathname) ? pathname.replace(/^\/owner(?:-portal)?\/?/, '').split('/')[0] : '';
}
