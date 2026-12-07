const STORE_TZ = 'America/Chicago';

/**
 * First instant of the next calendar day in the store's timezone.
 * Orders due before this are "today's" orders; later ones wait for their day.
 * ponytail: assumes a 24h day, so on a DST-change day this is off by an hour
 * (store is closed then); use a tz library if that ever matters.
 */
export function startOfNextStoreDay(now = new Date()) {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', {
      timeZone: STORE_TZ, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric',
      hour: 'numeric', minute: 'numeric', second: 'numeric',
    }).formatToParts(now).map((x) => [x.type, +x.value])
  );
  const msIntoDay = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - Date.UTC(p.year, p.month - 1, p.day);
  return new Date(Math.floor(now.getTime() / 1000) * 1000 + 86400000 - msIntoDay);
}
