import postgres from "postgres";

let shared = null;

/** One connection pool per process, from DATABASE_URL. */
export function connect(url = process.env.DATABASE_URL, options = {}) {
  if (!url) throw new Error("DATABASE_URL is not set");
  return postgres(url, {
    max: Number(process.env.DATABASE_POOL_SIZE) || 10,
    // Dates stay "YYYY-MM-DD" strings, as Base44 returns them.
    types: { date: { to: 1082, from: [1082], serialize: (x) => x, parse: (x) => x } },
    onnotice: () => {},
    ...options,
  });
}

export function getSql() {
  shared ??= connect();
  return shared;
}
