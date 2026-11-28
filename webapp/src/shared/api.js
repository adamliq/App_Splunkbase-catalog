import { createRESTURL } from '@splunk/splunk-utils/url';
import { getDefaultFetchInit, handleResponse } from '@splunk/splunk-utils/fetch';
import { app as currentApp } from '@splunk/splunk-utils/config';

export const APP_NAME = currentApp || 'splunkbase_version_catalog';

function withQuery(url, params) {
  const qs = new URLSearchParams(params).toString();
  return qs ? `${url}?${qs}` : url;
}

export function fetchCatalogue() {
  const url = createRESTURL('storage/collections/data/splunkbase_catalog', { app: APP_NAME, owner: 'nobody' }, {});
  return fetch(url, getDefaultFetchInit()).then(handleResponse(200));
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
