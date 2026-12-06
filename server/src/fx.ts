/**
 * Exchange rates to baht for foreign-currency bills. Free sources, no key:
 *   1. Frankfurter (European Central Bank reference rates, working days)
 *   2. open.er-api.com for currencies the ECB doesn't publish (TWD, VND, LAK…)
 * Cached in memory for 6 hours. The app shows the date and lets people type their card's rate instead.
 */
const cache = new Map<string, { rate: number; rateDate: string; source: string; at: number }>();
const TTL = 6 * 60 * 60 * 1000;

async function getJson(url: string): Promise<unknown> {
  const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
  if (!res.ok) throw new Error(`${url} → ${res.status}`);
  return res.json();
}

export async function rateToThb(code: string): Promise<{ code: string; rate: number; rateDate: string; source: string }> {
  const c = code.toUpperCase();
  if (c === 'THB') return { code: c, rate: 1, rateDate: new Date().toISOString().slice(0, 10), source: 'fixed' };
  const hit = cache.get(c);
  if (hit && Date.now() - hit.at < TTL) return { code: c, rate: hit.rate, rateDate: hit.rateDate, source: hit.source };

  let found: { rate: number; rateDate: string; source: string } | null = null;
  try {
    const j = (await getJson(`https://api.frankfurter.app/latest?from=${c}&to=THB`)) as { date?: string; rates?: { THB?: number } };
    if (j.rates?.THB) found = { rate: j.rates.THB, rateDate: j.date ?? '', source: 'ECB (frankfurter.app)' };
  } catch {
    // not an ECB currency, or the service is down: try the next one
  }
  if (!found) {
    const j = (await getJson(`https://open.er-api.com/v6/latest/${c}`)) as { result?: string; time_last_update_utc?: string; rates?: { THB?: number } };
    if (j.result === 'success' && j.rates?.THB) {
      const d = j.time_last_update_utc ? new Date(j.time_last_update_utc).toISOString().slice(0, 10) : '';
      found = { rate: j.rates.THB, rateDate: d, source: 'open.er-api.com' };
    }
  }
  if (!found) throw new Error(`no rate for ${c}`);
  found.rate = Math.round(found.rate * 1e6) / 1e6;
  cache.set(c, { ...found, at: Date.now() });
  return { code: c, ...found };
}
