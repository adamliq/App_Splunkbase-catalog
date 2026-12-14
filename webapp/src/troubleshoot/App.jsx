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
  describeError,
  fetchCanWrite,
  fetchServerName,
  fetchSettingsDocs,
  requestFolderExport,
  CATALOGUE_COLLECTION,
  SETTINGS_COLLECTION,
  APP_NAME,
} from '../shared/api';
import {
  toExportRecords,
  serializeRecords,
  parseCatalogueFile,
  sourceInstances,
  MAX_IMPORT_BYTES,
} from '../shared/catalogueFile';
import { truthy, formatEpoch, compare } from '../shared/util';
import { Tile, TileValue, FilterField } from '../shared/styled';

function downloadText(filename, text) {
  const blob = new Blob([text], { type: 'application/json' });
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
      runAt: truthy(c.import_from_folder) ? '-' : c.run_at || '03:15', // not used when importing from a folder
      appIds: c.app_ids || '',
      fetchAll: truthy(c.fetch_all) ? 'Yes' : 'No',
      maxApps: c.max_apps != null ? String(c.max_apps) : '',
      folderImport: truthy(c.import_from_folder) ? 'Yes' : 'No',
      folderExport: truthy(c.export_to_folder) ? (c.export_at ? `Daily at ${c.export_at}` : 'After each run') : 'No',
      exportKeep: c.export_keep || '7',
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
  const [transfer, setTransfer] = useState(null); // null | { type: Message type, text }
  const [busy, setBusy] = useState(false);
  const [modeError, setModeError] = useState(null);
  const [mode, setMode] = useState(null); // null (loading) | 'online' | 'offline'
  const [settingsDocs, setSettingsDocs] = useState({});
  const [exportBusy, setExportBusy] = useState(false);
  const [canWrite, setCanWrite] = useState({ catalogue: true, settings: true });
  const fileInputRef = useRef(null);

  useEffect(() => {
    fetchSettingsDocs()
      .then(setSettingsDocs)
      .catch(() => {});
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
    Promise.all([fetchCanWrite(CATALOGUE_COLLECTION), fetchCanWrite(SETTINGS_COLLECTION)]).then(
      ([catalogue, settings]) => setCanWrite({ catalogue, settings })
    );
  }, []);

  const handleModeChange = (e, { value }) => {
    const previous = mode;
    setModeError(null);
    setMode(value); // optimistic; revert below on failure
    saveMode(value).catch(async (err) => {
      setMode(previous);
      setModeError(`Could not save the instance mode: ${await describeError(err)}`);
    });
  };

  // Always re-reads the collection, so the file reflects any run of the input since page load.
  const handleExport = async () => {
    setBusy(true);
    setTransfer({ type: 'info', text: 'Exporting...' });
    try {
      const [docs, serverName] = await Promise.all([
        fetchCatalogue().then((d) => d || []),
        fetchServerName().catch(() => ''),
      ]);
      setCatalogueDocs(docs);
      if (docs.length === 0) {
        setTransfer({ type: 'warning', text: 'The catalogue is empty, so there is nothing to export.' });
        return;
      }
      const d = new Date();
      const pad = (n) => String(n).padStart(2, '0');
      const stamp = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}_${pad(d.getHours())}${pad(d.getMinutes())}`;
      downloadText(
        `splunkbase_catalog_export_${stamp}.json`,
        serializeRecords(toExportRecords(docs, serverName))
      );
      setTransfer({
        type: 'success',
        text: `Exported ${docs.length} record(s)${serverName ? ` from ${serverName}` : ''}.`,
      });
    } catch (err) {
      setTransfer({ type: 'error', text: `Export failed: ${await describeError(err)}` });
    } finally {
      setBusy(false);
    }
  };

  const handleImportClick = () => {
    if (fileInputRef.current) fileInputRef.current.click();
  };

  const handleFileChange = async (e) => {
    const file = e.target.files && e.target.files[0];
    e.target.value = ''; // allow re-selecting the same file next time
    if (!file) return;

    if (file.size > MAX_IMPORT_BYTES) {
      setTransfer({
        type: 'error',
        text: `Could not import "${file.name}": at ${Math.round(file.size / 1048576)} MB it is far larger than any catalogue export - check that you picked the right file.`,
      });
      return;
    }

    let parsed;
    try {
      parsed = parseCatalogueFile(await file.text());
    } catch (err) {
      setTransfer({ type: 'error', text: `Could not import "${file.name}": ${err.message}` });
      return;
    }
    const { records, duplicates } = parsed;
    const dupNote = duplicates ? ` (${duplicates} duplicate _key entries in the file are merged; the last one wins)` : '';
    const sources = sourceInstances(records);
    const fromNote = sources.length ? ` (exported from ${sources.join(', ')})` : '';

    if (
      // eslint-disable-next-line no-alert
      !window.confirm(
        `Import ${records.length} record(s) from "${file.name}"${fromNote}${dupNote}? Records are upserted by _key - ` +
          'matching apps already in the catalogue are overwritten, and apps not in this file are left untouched.'
      )
    ) {
      return;
    }

    setBusy(true);
    setTransfer({ type: 'info', text: `Importing 0 of ${records.length} record(s)...` });
    try {
      await importCatalogueRecords(records, (done, total) =>
        setTransfer({ type: 'info', text: `Importing ${done} of ${total} record(s)...` })
      );
    } catch (err) {
      const partial = err.saved
        ? ` ${err.saved} of ${records.length} record(s) were saved before the failure; importing the same file ` +
          'again is safe and will finish the rest.'
        : ' Nothing was saved.';
      const reason = (await describeError(err)).replace(/\.+$/, '');
      setTransfer({ type: 'error', text: `Import failed: ${reason}.${partial}` });
      setBusy(false);
      return;
    }

    const done = `Imported ${records.length} record(s) from "${file.name}"${fromNote}${dupNote}.`;
    try {
      setCatalogueDocs((await fetchCatalogue()) || []);
      setTransfer({ type: 'success', text: done });
    } catch (err) {
      setTransfer({ type: 'warning', text: `${done} Reload the page to see the updated catalogue.` });
    } finally {
      setBusy(false);
    }
  };

  const handleRefreshFolder = async () => {
    try {
      const [settings, docs] = await Promise.all([fetchSettingsDocs(), fetchCatalogue()]);
      setSettingsDocs(settings);
      setCatalogueDocs(docs || []);
    } catch (err) {
      setTransfer({ type: 'error', text: `Could not refresh: ${await describeError(err)}` });
    }
  };

  const handleExportToFolder = async () => {
    setExportBusy(true);
    try {
      await requestFolderExport();
      setSettingsDocs(await fetchSettingsDocs());
    } catch (err) {
      setTransfer({ type: 'error', text: `Could not request a folder export: ${await describeError(err)}` });
    } finally {
      setExportBusy(false);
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
  const catalogueSources = sourceInstances(catalogueDocs);
  const folderStatus = settingsDocs.folder_import || null;
  const exportStatus = settingsDocs.folder_export || null;
  const exportRequest = settingsDocs.export_request || null;
  const importFolder =
    (folderStatus && folderStatus.folder) || `$SPLUNK_HOME/etc/apps/${APP_NAME}/import/`;
  const exportFolder =
    (exportStatus && exportStatus.folder) || `$SPLUNK_HOME/etc/apps/${APP_NAME}/export/`;
  const enabledRows = stanzaRows.filter((r) => r.disabled === 'No');
  const watchingStanzas = enabledRows.filter((r) => r.folderImport === 'Yes').map((r) => r.stanza);
  const exportingRows = enabledRows.filter((r) => r.folderExport !== 'No');
  const showImportSection = mode === 'offline' || stanzaRows.some((r) => r.folderImport === 'Yes');
  const showExportSection = mode === 'online' || stanzaRows.some((r) => r.folderExport !== 'No');
  const exportSchedule = (r) =>
    `input ${r.stanza} exports ${
      r.folderExport === 'After each run' ? `after each collection run (run_at ${r.runAt})` : r.folderExport.toLowerCase()
    }, keeping ${r.exportKeep} dated file(s)`;
  const freshnessSummary =
    `${appsCount} apps, last refreshed ${formatEpoch(lastRefreshed)}` +
    (catalogueSources.length ? `, from ${catalogueSources.join(', ')}` : '');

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
        <Select inputId="ts-mode" value={mode} onChange={handleModeChange} disabled={!canWrite.settings}>
          <Select.Option label="Online - fetches from Splunkbase" value="online" />
          <Select.Option label="Offline - imports a catalogue from an online instance" value="offline" />
        </Select>
      </FilterField>
      {!canWrite.settings && (
        <P>
          Only users who can write to this app&apos;s <code>{SETTINGS_COLLECTION}</code> collection (admin and
          sc_admin by default) can change the instance mode.
        </P>
      )}
      {modeError && (
        <Message appearance="fill" type="error">
          {modeError}
        </Message>
      )}

      <Heading level={3} style={{ marginTop: 24 }}>
        Configure the input
      </Heading>
      {mode === 'offline' ? (
        <P>
          This instance is set to <strong>Offline</strong>. It won&apos;t be able to reach{' '}
          <code>splunkbase.splunk.com</code> directly, so don&apos;t configure the input to fetch from Splunkbase
          here. Instead, periodically export the catalogue from an <strong>Online</strong> instance and bring the
          file here, either by importing it in your browser (Export / import catalogue, below) or by copying it
          into this server&apos;s import folder (Import from this server&apos;s folder, below).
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
          <P>
            To feed an Offline instance automatically, also turn on <strong>Export to folder</strong> on the input
            (Export to this server&apos;s folder, below).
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
            sortKey="folderImport"
            sortDir={sortKey === 'folderImport' ? sortDir : 'none'}
            onSort={handleSort}
          >
            Folder import
          </Table.HeadCell>
          <Table.HeadCell
            sortKey="folderExport"
            sortDir={sortKey === 'folderExport' ? sortDir : 'none'}
            onSort={handleSort}
          >
            Folder export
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
              <Table.Cell>{r.folderImport}</Table.Cell>
              <Table.Cell>{r.folderExport}</Table.Cell>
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
      {!canWrite.catalogue && (
        <P>
          You can export, but importing needs write access to the <code>{CATALOGUE_COLLECTION}</code> collection
          (admin and sc_admin by default).
        </P>
      )}
      {transfer && (
        <Message appearance="fill" type={transfer.type}>
          {transfer.text}
        </Message>
      )}
      <P>
        <Button label="Export catalogue (.json)" onClick={handleExport} disabled={busy || appsCount === 0} />{' '}
        <Button
          label="Import catalogue (.json)"
          onClick={handleImportClick}
          disabled={busy || !canWrite.catalogue}
        />
        <input
          ref={fileInputRef}
          type="file"
          accept="application/json,.json"
          style={{ display: 'none' }}
          onChange={handleFileChange}
        />
      </P>

      {showExportSection && (
        <>
          <Heading level={3} style={{ marginTop: 24 }}>
            Export to this server&apos;s folder
          </Heading>
          <P>
            For an Offline instance to import, this instance can write the catalogue to its own folder on the
            search head, <code>{exportFolder}</code>, in the same format as the Export button: a dated{' '}
            <code>splunkbase_catalog_export_&lt;date_time&gt;.json</code> file plus{' '}
            <code>splunkbase_catalog_export_latest.json</code>, which always holds the newest export. Copy either
            one into the Offline instance&apos;s <code>import/</code> folder. To export on a schedule, turn on{' '}
            <strong>Export to folder</strong> on the <code>splunkbase_catalog</code> input that collects the
            catalogue: by default it exports right after each successful collection run, or set{' '}
            <strong>Export at</strong> for a fixed daily time, and <strong>Exports to keep</strong> (default 7) for
            how many dated files to keep.
          </P>
          {exportingRows.length > 0 ? (
            <Message appearance="fill" type="info">
              Scheduled: {exportingRows.map(exportSchedule).join('; ')}.
            </Message>
          ) : (
            <>
              <Message appearance="fill" type="warning">
                No enabled input has Export to folder turned on, so nothing is exported on a schedule. You can
                still export now with the button below.
              </Message>
              <P>
                <Button
                  label="Open data input configuration"
                  to={createURL(`manager/${APP_NAME}/data/inputs/splunkbase_catalog`)}
                  openInNewContext
                />
              </P>
            </>
          )}
          {exportStatus && exportStatus.status === 'ok' && (
            <Message appearance="fill" type="success">
              Last folder export, {formatEpoch(exportStatus.exported_at)} ({exportStatus.trigger}):{' '}
              {exportStatus.records} record(s) to {exportStatus.file}, also saved as
              splunkbase_catalog_export_latest.json.
            </Message>
          )}
          {exportStatus && exportStatus.status === 'error' && (
            <Message appearance="fill" type="error">
              Last folder export attempt, {formatEpoch(exportStatus.checked_at)} ({exportStatus.trigger}) failed:{' '}
              {exportStatus.message}.
            </Message>
          )}
          {exportRequest && (
            <Message appearance="fill" type={enabledRows.length ? 'info' : 'warning'}>
              Export requested {formatEpoch(exportRequest.requested_at)}
              {exportRequest.requested_by ? ` by ${exportRequest.requested_by}` : ''}.{' '}
              {enabledRows.length
                ? 'The input writes the file within about a minute; refresh to see the result.'
                : 'No splunkbase_catalog input is enabled, so nothing will pick this request up until one is.'}
            </Message>
          )}
          {!canWrite.settings && (
            <P>
              Requesting an export needs write access to this app&apos;s <code>{SETTINGS_COLLECTION}</code>{' '}
              collection (admin and sc_admin by default).
            </P>
          )}
          <P>
            <Button
              label="Export to server folder now"
              onClick={handleExportToFolder}
              disabled={exportBusy || !!exportRequest || appsCount === 0 || !canWrite.settings}
            />{' '}
            <Button label="Refresh folder export status" onClick={handleRefreshFolder} />
          </P>
        </>
      )}

      {showImportSection && (
        <>
          <Heading level={3} style={{ marginTop: 24 }}>
            Import from this server&apos;s folder
          </Heading>
          <P>
            Instead of uploading through your browser, an admin can copy an exported catalogue into this
            app&apos;s own folder on the search head, <code>{importFolder}</code>. A{' '}
            <code>splunkbase_catalog</code> input with <strong>Import from folder</strong> turned on watches that
            folder and imports the most recently modified <code>.json</code> file within about a minute. It never
            contacts Splunkbase. Copying in a newer export later imports that one; the same file is never imported
            twice, and files are only read, never moved or deleted.
          </P>
          {watchingStanzas.length > 0 ? (
            <Message appearance="fill" type="info">
              Watching the folder (input {watchingStanzas.join(', ')}).
            </Message>
          ) : (
            <>
              <Message appearance="fill" type="warning">
                No enabled input has Import from folder turned on, so files in the folder aren&apos;t imported yet.
                Edit or add a <code>splunkbase_catalog</code> input, turn on Import from folder, and enable it.
              </Message>
              <P>
                <Button
                  label="Open data input configuration"
                  to={createURL(`manager/${APP_NAME}/data/inputs/splunkbase_catalog`)}
                  openInNewContext
                />
              </P>
            </>
          )}
          {folderStatus && folderStatus.status === 'ok' && (
            <Message appearance="fill" type="success">
              Last folder import, {formatEpoch(folderStatus.imported_at)}: {folderStatus.records} record(s) from{' '}
              {folderStatus.file}
              {folderStatus.sources && folderStatus.sources.length > 0
                ? ` (exported from ${folderStatus.sources.join(', ')})`
                : ''}
              {folderStatus.duplicates ? `, ${folderStatus.duplicates} duplicate _key entries merged` : ''}.
            </Message>
          )}
          {folderStatus && folderStatus.status === 'error' && (
            <Message appearance="fill" type="error">
              Last folder import attempt, {formatEpoch(folderStatus.checked_at)}: could not import{' '}
              {folderStatus.file}: {folderStatus.message}. Nothing was imported; copy a corrected file into the folder
              to try again.
            </Message>
          )}
          <P>
            <Button label="Refresh folder import status" onClick={handleRefreshFolder} />
          </P>
        </>
      )}
    </div>
  );
}
