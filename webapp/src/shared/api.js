import { createRESTURL } from '@splunk/splunk-utils/url';
import { getDefaultFetchInit, createFetchInit, handleResponse } from '@splunk/splunk-utils/fetch';
import { app as currentApp, username } from '@splunk/splunk-utils/config';

export const APP_NAME = currentApp || 'splunkbase_version_catalog';

const KV_BATCH = 500; // matches the modular input's own batch_save chunk size
export const CATALOGUE_COLLECTION = 'splunkbase_catalog';
export const SETTINGS_COLLECTION = 'splunkbase_catalog_settings';
const SETTINGS_KEY = 'settings';

function withQuery(url, params) {
  const qs = new URLSearchParams(params).toString();
  return qs ? `${url}?${qs}` : url;
}

export function fetchCatalogue() {
  const url = createRESTURL(`storage/collections/data/${CATALOGUE_COLLECTION}`, { app: APP_NAME, owner: 'nobody' }, {});
  return fetch(url, getDefaultFetchInit()).then(handleResponse(200));
}

// Turns a rejected fetch (a Response, per handleResponse) or an Error into readable text,
// preferring the message splunkd puts in the response body over the bare status line.
export async function describeError(err) {
  if (err instanceof Response) {
    let detail = '';
    try {
      const body = await err.clone().json();
      detail = ((body && body.messages) || []).map((m) => m.text).join(' ');
    } catch (e) {
      // not JSON - fall back to the status line
    }
    return detail || `HTTP ${err.status} ${err.statusText}`.trim();
  }
  if (err && err.message) return err.message;
  return String(err);
}

// Saves sequentially so a failure leaves a clean prefix saved; the thrown error carries
// `saved` so the caller can say how far it got. Re-importing the same file is safe (upsert).
export async function importCatalogueRecords(records, onProgress) {
  const url = createRESTURL(
    `storage/collections/data/${CATALOGUE_COLLECTION}/batch_save`,
    { app: APP_NAME, owner: 'nobody' },
    {}
  );
  let saved = 0;
  for (let i = 0; i < records.length; i += KV_BATCH) {
    const chunk = records.slice(i, i + KV_BATCH);
    const init = createFetchInit({
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(chunk),
    });
    try {
      // eslint-disable-next-line no-await-in-loop
      await fetch(url, init).then(handleResponse(200));
    } catch (err) {
      err.saved = saved; // eslint-disable-line no-param-reassign
      throw err;
    }
    saved += chunk.length;
    if (onProgress) onProgress(saved, records.length);
  }
  return saved;
}

// Resolves true/false from the collection's ACL; resolves true if the ACL can't be read, so the
// UI stays usable and splunkd's own error explains any refusal.
export function fetchCanWrite(collection) {
  const url = withQuery(
    createRESTURL(`storage/collections/config/${collection}`, { app: APP_NAME, owner: 'nobody' }, {}),
    { output_mode: 'json' }
  );
  return fetch(url, getDefaultFetchInit())
    .then(handleResponse(200))
    .then((data) => {
      const acl = data && data.entry && data.entry[0] && data.entry[0].acl;
      return !acl || acl.can_write !== false;
    })
    .catch(() => true);
}

// This instance's Splunk server name (Settings > Server settings > General settings).
export function fetchServerName() {
  const url = withQuery(createRESTURL('server/info', {}, {}), { output_mode: 'json' });
  return fetch(url, getDefaultFetchInit())
    .then(handleResponse(200))
    .then((data) => (data && data.entry && data.entry[0] && data.entry[0].content.serverName) || '');
}

// Every document in the settings collection, keyed by _key: the instance mode, plus the
// modular input's folder_import / folder_export results and any pending export_request.
export function fetchSettingsDocs() {
  const url = createRESTURL(
    `storage/collections/data/${SETTINGS_COLLECTION}`,
    { app: APP_NAME, owner: 'nobody' },
    {}
  );
  return fetch(url, getDefaultFetchInit())
    .then(handleResponse(200))
    .then((docs) => Object.fromEntries((docs || []).map((d) => [d._key, d])));
}

// Asks the running modular input to write an export to the server's export folder; it
// picks the request up on its next poll (about a minute) and then deletes it.
export function requestFolderExport() {
  const url = createRESTURL(
    `storage/collections/data/${SETTINGS_COLLECTION}/batch_save`,
    { app: APP_NAME, owner: 'nobody' },
    {}
  );
  const init = createFetchInit({
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify([
      { _key: 'export_request', requested_at: Math.floor(Date.now() / 1000), requested_by: username || '' },
    ]),
  });
  return fetch(url, init).then(handleResponse(200));
}

export function fetchMode() {
  const url = createRESTURL(
    `storage/collections/data/${SETTINGS_COLLECTION}`,
    { app: APP_NAME, owner: 'nobody' },
    {}
  );
  return fetch(url, getDefaultFetchInit())
    .then(handleResponse(200))
    .then((docs) => {
      const doc = (docs || []).find((d) => d._key === SETTINGS_KEY);
      return doc && doc.mode === 'offline' ? 'offline' : 'online';
    });
}

export function saveMode(mode) {
  const url = createRESTURL(
    `storage/collections/data/${SETTINGS_COLLECTION}/batch_save`,
    { app: APP_NAME, owner: 'nobody' },
    {}
  );
  const init = createFetchInit({
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify([{ _key: SETTINGS_KEY, mode }]),
  });
  return fetch(url, init).then(handleResponse(200));
}

export function fetchInstalledApps() {
  const url = withQuery(createRESTURL('apps/local', {}, {}), { output_mode: 'json', count: 0 });
  return fetch(url, getDefaultFetchInit())
    .then(handleResponse(200))
    .then((data) => (data && data.entry) || []);
}

export function fetchInputStanzas() {
  const url = withQuery(
    createRESTURL('data/inputs/splunkbase_catalog', { app: APP_NAME, owner: 'nobody' }, {}),
    { output_mode: 'json', count: 0 }
  );
  return fetch(url, getDefaultFetchInit())
    .then(handleResponse(200))
    .then((data) => (data && data.entry) || []);
}
