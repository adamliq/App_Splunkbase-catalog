import React, { useEffect, useMemo, useRef, useState } from 'react';
import Card from '@splunk/react-ui/Card';
import Heading from '@splunk/react-ui/Heading';
import Table from '@splunk/react-ui/Table';
import Message from '@splunk/react-ui/Message';
import Button from '@splunk/react-ui/Button';
import Select from '@splunk/react-ui/Select';
import P from '@splunk/react-ui/Paragraph';
import { createURL } from '@splunk/splunk-utils/url';
import {
  fetchCatalogue,
  fetchInputStanzas,
  importCatalogueRecords,
  fetchMode,
  saveMode,
  APP_NAME,
} from '../shared/api';
import { truthy, formatEpoch, compare } from '../shared/util';
import { Tile, TileValue, FilterField } from '../shared/styled';

function describeError(err) {
  if (err instanceof Response) return `HTTP ${err.status} ${err.statusText}`.trim();
  if (err && err.message) return err.message;
  return String(err);
}

function downloadJSON(filename, data) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

function buildStanzaRows(entries) {
  return entries.map((entry) => {
    const c = entry.content || {};
    return {
      key: entry.name,
      stanza: entry.name,
      runAt: c.run_at || '03:15',
      appIds: c.app_ids || '',
      fetchAll: truthy(c.fetch_all) ? 'Yes' : 'No',
      maxApps: c.max_apps != null ? String(c.max_apps) : '',
      disabled: truthy(c.disabled) ? 'Yes' : 'No',
    };
  });
}

export default function App() {
  const [stanzaEntries, setStanzaEntries] = useState(null);
  const [catalogueDocs, setCatalogueDocs] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const [sortKey, setSortKey] = useState('stanza');
  const [sortDir, setSortDir] = useState('asc');
  const [importStatus, setImportStatus] = useState(null); // null | 'success' | 'error'
  const [importMessage, setImportMessage] = useState('');
  const [mode, setMode] = useState(null); // null (loading) | 'online' | 'offline'
  const fileInputRef = useRef(null);

  useEffect(() => {
    Promise.all([fetchInputStanzas(), fetchCatalogue(), fetchMode()])
      .then(([entries, docs, instanceMode]) => {
        setStanzaEntries(entries);
        setCatalogueDocs(docs || []);
        setMode(instanceMode);
      })
      .catch(() => {
        setLoadError('Failed to load the input configuration or the Splunkbase catalogue.');
        setStanzaEntries([]);
        setCatalogueDocs([]);
        setMode('online');
      });
  }, []);

  const handleModeChange = (e, { value }) => {
    const previous = mode;
    setMode(value); // optimistic; revert below on failure
    saveMode(value).catch(() => {
      setMode(previous);
      setImportStatus('error');
      setImportMessage('Could not save the instance mode. Check that you have permission to write to this app.');
    });
  };

  const handleExport = () => {
    const today = new Date().toISOString().slice(0, 10);
    downloadJSON(`splunkbase_catalog_export_${today}.json`, catalogueDocs || []);
  };

  const handleImportClick = () => {
    if (fileInputRef.current) fileInputRef.current.click();
  };

  const handleFileChange = async (e) => {
    const file = e.target.files && e.target.files[0];
    e.target.value = ''; // allow re-selecting the same file next time
    if (!file) return;

    let records;
    try {
      const text = await file.text();
      records = JSON.parse(text);
      if (!Array.isArray(records)) throw new Error('Expected a JSON array of catalogue records.');
    } catch (err) {
      setImportStatus('error');
      setImportMessage(`Could not read "${file.name}": ${err.message}`);
      return;
    }

    const missingKey = records.find((r) => !r || typeof r._key !== 'string');
    if (missingKey) {
      setImportStatus('error');
      setImportMessage('Every record must have a string "_key" field (the Splunkbase numeric app id).');
      return;
    }

    if (
      // eslint-disable-next-line no-alert
      !window.confirm(
        `Import ${records.length} record(s) from "${file.name}"? Records are upserted by _key - matching ` +
          'apps already in the catalogue are overwritten, and apps not in this file are left untouched.'
      )
    ) {
      return;
    }

    try {
      const saved = await importCatalogueRecords(records);
      const docs = await fetchCatalogue();
      setCatalogueDocs(docs || []);
      setImportStatus('success');
      setImportMessage(`Imported ${saved} record(s) from "${file.name}".`);
    } catch (err) {
      setImportStatus('error');
      setImportMessage(`Import failed: ${describeError(err)}`);
    }
  };

  const stanzaRows = useMemo(() => {
    if (!stanzaEntries) return [];
    return buildStanzaRows(stanzaEntries);
  }, [stanzaEntries]);

  const sortedStanzaRows = useMemo(() => {
    const copy = stanzaRows.slice();
    copy.sort((a, b) => compare(a, b, sortKey, sortDir));
    return copy;
  }, [stanzaRows, sortKey, sortDir]);

  const handleSort = (e, { sortKey: key }) => {
    if (key === sortKey) {
      setSortDir(sortDir === 'asc' ? 'desc' : 'asc');
    } else {
      setSortKey(key);
      setSortDir('asc');
    }
  };

  if (stanzaEntries === null || catalogueDocs === null || mode === null) {
    return <P>Loading configuration...</P>;
  }

  const appsCount = catalogueDocs.length;
  const lastRefreshed = catalogueDocs.reduce(
    (max, r) => (r.last_checked && (!max || Number(r.last_checked) > Number(max)) ? r.last_checked : max),
    null
  );
  const freshnessSummary = `${appsCount} apps, last refreshed ${formatEpoch(lastRefreshed)}`;

  return (
    <div>
      {loadError && (
        <Message appearance="fill" type="error">
          {loadError}
        </Message>
      )}

      <Heading level={3}>Instance mode</Heading>
      <P>
        Set this to <strong>Offline</strong> for a search head that can&apos;t reach Splunkbase directly (an
        air-gapped environment, for example). This only changes the guidance this page shows below - it doesn&apos;t
        touch the modular input itself, which you can still enable if you want.
      </P>
      <FilterField>
        <label htmlFor="ts-mode">Instance mode</label>
        <Select inputId="ts-mode" value={mode} onChange={handleModeChange}>
          <Select.Option label="Online - fetches from Splunkbase" value="online" />
          <Select.Option label="Offline - imports a catalogue from an online instance" value="offline" />
        </Select>
      </FilterField>

      <Heading level={3} style={{ marginTop: 24 }}>
        Configure the input
      </Heading>
      {mode === 'offline' ? (
        <P>
          This instance is set to <strong>Offline</strong>. It won&apos;t be able to reach{' '}
          <code>splunkbase.splunk.com</code> directly, so enabling the <code>splunkbase_catalog</code> modular
          input here won&apos;t collect anything. Instead, periodically export the catalogue from an{' '}
          <strong>Online</strong> instance (Export / import catalogue, below) and import that file here to keep
          this instance&apos;s catalogue up to date.
        </P>
      ) : (
        <>
          <P>
            The <code>splunkbase_catalog</code> modular input ships disabled with no <code>app_ids</code> set. Set{' '}
            <code>app_ids</code> (or enable &quot;Fetch all&quot;), set <code>run_at</code> to a fixed 24-hour time
            (default <code>03:15</code>), and enable it:
          </P>
          <P>
            <Button
              appearance="primary"
              label="Open data input configuration"
              to={createURL(`manager/${APP_NAME}/data/inputs/splunkbase_catalog`)}
              openInNewContext
            />
          </P>
          <P>
            The input is a single persistent process: enabling it does not collect immediately, it collects at
            the next <code>run_at</code>. To test sooner, temporarily set <code>run_at</code> to a couple of
            minutes from now.
          </P>
        </>
      )}

      <Heading level={3} style={{ marginTop: 24 }}>
        Configured input profiles
      </Heading>
      <Table stripeRows>
        <Table.Head>
          <Table.HeadCell sortKey="stanza" sortDir={sortKey === 'stanza' ? sortDir : 'none'} onSort={handleSort}>
            Stanza
          </Table.HeadCell>
          <Table.HeadCell sortKey="runAt" sortDir={sortKey === 'runAt' ? sortDir : 'none'} onSort={handleSort}>
            Run at
          </Table.HeadCell>
          <Table.HeadCell sortKey="appIds" sortDir={sortKey === 'appIds' ? sortDir : 'none'} onSort={handleSort}>
            App IDs
          </Table.HeadCell>
          <Table.HeadCell
            sortKey="fetchAll"
            sortDir={sortKey === 'fetchAll' ? sortDir : 'none'}
            onSort={handleSort}
          >
            Fetch all
          </Table.HeadCell>
          <Table.HeadCell sortKey="maxApps" sortDir={sortKey === 'maxApps' ? sortDir : 'none'} onSort={handleSort}>
            Max apps
          </Table.HeadCell>
          <Table.HeadCell
            sortKey="disabled"
            sortDir={sortKey === 'disabled' ? sortDir : 'none'}
            onSort={handleSort}
          >
            Disabled
          </Table.HeadCell>
        </Table.Head>
        <Table.Body>
          {sortedStanzaRows.map((r) => (
            <Table.Row key={r.key}>
              <Table.Cell>{r.stanza}</Table.Cell>
              <Table.Cell>{r.runAt}</Table.Cell>
              <Table.Cell>{r.appIds}</Table.Cell>
              <Table.Cell>{r.fetchAll}</Table.Cell>
              <Table.Cell>{r.maxApps}</Table.Cell>
              <Table.Cell>{r.disabled}</Table.Cell>
            </Table.Row>
          ))}
        </Table.Body>
      </Table>
      {sortedStanzaRows.length === 0 && <P>No configured stanzas.</P>}

      <Heading level={3} style={{ marginTop: 24 }}>
        Catalogue freshness
      </Heading>
      <Tile style={{ minWidth: 0 }}>
        <Card.Body>
          <TileValue style={{ fontSize: 22 }}>{freshnessSummary}</TileValue>
        </Card.Body>
      </Tile>

      <Heading level={3} style={{ marginTop: 24 }}>
        Export / import catalogue
      </Heading>
      <P>
        Export downloads the current <code>{appsCount}</code>-app catalogue as a JSON file - useful as a backup,
        or to copy a catalogue between search heads. Import reads a JSON file in that same format and upserts its
        records by <code>_key</code>: apps already in the catalogue are overwritten, apps not in the file are left
        as they are, and nothing is deleted. The next scheduled run of the modular input will overwrite imported
        data for any app it's configured to track.
      </P>
      {importStatus && (
        <Message appearance="fill" type={importStatus === 'error' ? 'error' : 'success'}>
          {importMessage}
        </Message>
      )}
      <P>
        <Button label="Export catalogue (.json)" onClick={handleExport} disabled={appsCount === 0} />{' '}
        <Button label="Import catalogue (.json)" onClick={handleImportClick} />
        <input
          ref={fileInputRef}
          type="file"
          accept="application/json,.json"
          style={{ display: 'none' }}
          onChange={handleFileChange}
        />
      </P>
    </div>
  );
}
