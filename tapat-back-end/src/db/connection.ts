// One place that turns DATABASE_URL (and optional settings) into a connection config.
// Aiven and most hosted databases need SSL. A "?sslmode=require" in the address switches it on.
export function poolConfig(env: Record<string, string | undefined> = process.env) {
  const raw = env.DATABASE_URL ?? '';
  let connectionString = raw;
  let useSsl = env.DATABASE_SSL === 'true';
  try {
    const u = new URL(raw);
    const mode = u.searchParams.get('sslmode');
    if (mode && mode !== 'disable') useSsl = true;
    u.searchParams.delete('sslmode'); // our ssl settings below decide, not the address
    connectionString = u.toString();
  } catch {
    // not a URL: use it as it is
  }
  // Paste the provider's CA certificate into DATABASE_CA (\n for new lines) to verify the server fully.
  const ca = env.DATABASE_CA?.replace(/\\n/g, '\n');
  return {
    connectionString,
    max: Number(env.DATABASE_POOL_MAX ?? 5), // a free Aiven database allows 20 connections in total
    ssl: useSsl ? (ca ? { ca, rejectUnauthorized: true } : { rejectUnauthorized: false }) : undefined,
  };
}
