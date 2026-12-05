const KEY_RE = /^\d+$/;
export const MAX_IMPORT_BYTES = 100 * 1024 * 1024;

function byNumericKey(a, b) {
  return Number(a._key) - Number(b._key);
}

// KV Store adds _user to every document; it's per-instance bookkeeping, not catalogue data.
// source_instance names the instance the record came from; a record that already has one
// (it was itself imported) keeps it, so re-exporting doesn't hide where the data was collected.
export function toExportRecords(docs, serverName) {
  return (docs || [])
    .map(({ _key, _user, ...rest }) => {
      const rec = { _key, ...rest };
      if (!rec.source_instance && serverName) rec.source_instance = serverName;
      return rec;
    })
    .sort(byNumericKey);
}

// Distinct source_instance values, most records first, e.g. ["sh-online-01"].
export function sourceInstances(records) {
  const counts = new Map();
  (records || []).forEach((r) => {
    if (r && r.source_instance) counts.set(r.source_instance, (counts.get(r.source_instance) || 0) + 1);
  });
  return Array.from(counts.entries())
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([name]) => name);
}

// One record per line: readable and diff-friendly, without pretty-printing's indentation overhead.
export function serializeRecords(records) {
  return `[\n${records.map((r) => JSON.stringify(r)).join(',\n')}\n]\n`;
}

// Returns { records, duplicates } or throws an Error whose message is shown to the user as-is.
export function parseCatalogueFile(text) {
  let data;
  try {
    data = JSON.parse(text);
  } catch (err) {
    throw new Error(`Not valid JSON (${err.message}).`);
  }
  if (!Array.isArray(data)) {
    throw new Error('Expected a JSON array of catalogue records, as produced by Export.');
  }
  if (data.length === 0) {
    throw new Error('The file contains no records, so there is nothing to import.');
  }

  const invalid = [];
  const byKey = new Map();
  data.forEach((rec, i) => {
    const isObject = rec && typeof rec === 'object' && !Array.isArray(rec);
    const raw = isObject && rec._key != null ? String(rec._key).trim() : '';
    if (!KEY_RE.test(raw)) {
      invalid.push(i + 1);
      return;
    }
    const key = raw.replace(/^0+(?=\d)/, ''); // "0833" is app 833, not a new app
    const { _user, ...rest } = rec;
    byKey.set(key, { ...rest, _key: key }); // last occurrence wins, as batch_save itself would
  });

  if (invalid.length) {
    const shown = invalid.slice(0, 5).join(', ');
    const more = invalid.length > 5 ? ` and ${invalid.length - 5} more` : '';
    throw new Error(
      `${invalid.length} record(s) don't have a valid "_key" (a Splunkbase numeric app id) - ` +
        `record number(s) ${shown}${more}. Nothing was imported.`
    );
  }

  return { records: Array.from(byKey.values()), duplicates: data.length - byKey.size };
}
