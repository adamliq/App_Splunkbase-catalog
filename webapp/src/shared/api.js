import { createRESTURL } from '@splunk/splunk-utils/url';
import { getDefaultFetchInit, createFetchInit, handleResponse } from '@splunk/splunk-utils/fetch';
import { app as currentApp } from '@splunk/splunk-utils/config';

export const APP_NAME = currentApp || 'splunkbase_version_catalog';

const KV_BATCH = 500; // matches the modular input's own batch_save chunk size
const SETTINGS_COLLECTION = 'splunkbase_catalog_settings';
const SETTINGS_KEY = 'settings';

function withQuery(url, params) {
  const qs = new URLSearchParams(params).toString();
  return qs ? `${url}?${qs}` : url;
}

export function fetchCatalogue() {
  const url = createRESTURL('storage/collections/data/splunkbase_catalog', { app: APP_NAME, owner: 'nobody' }, {});
  return fetch(url, getDefaultFetchInit()).then(handleResponse(200));
}

export async function importCatalogueRecords(records) {
  const url = createRESTURL(
    'storage/collections/data/splunkbase_catalog/batch_save',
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
    // eslint-disable-next-line no-await-in-loop
    await fetch(url, init).then(handleResponse(200));
    saved += chunk.length;
  }
  return saved;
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
