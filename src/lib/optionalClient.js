// Never manufacture a client or log configuration when initialization fails.
export function createOptionalClient(url, key, create) {
  if (!url || !key) return null;
  try {
    return create(url, key, {auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}});
  } catch {
    return null;
  }
}
