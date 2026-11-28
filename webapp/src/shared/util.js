export function truthy(value) {
  const v = String(value == null ? '' : value).trim().toLowerCase();
  return v === 'true' || v === '1' || v === 'yes';
}

export function formatEpoch(seconds) {
  if (!seconds && seconds !== 0) return 'never';
  const d = new Date(Number(seconds) * 1000);
  if (Number.isNaN(d.getTime())) return 'never';
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(
    d.getMinutes()
  )}`;
}

export function compare(a, b, key, dir) {
  const mult = dir === 'desc' ? -1 : 1;
  const av = a[key];
  const bv = b[key];
  if (av < bv) return -1 * mult;
  if (av > bv) return 1 * mult;
  return 0;
}
