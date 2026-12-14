import React, { useEffect, useMemo, useState } from 'react';
import Card from '@splunk/react-ui/Card';
import Heading from '@splunk/react-ui/Heading';
import Text from '@splunk/react-ui/Text';
import Select from '@splunk/react-ui/Select';
import Table from '@splunk/react-ui/Table';
import Message from '@splunk/react-ui/Message';
import Button from '@splunk/react-ui/Button';
import P from '@splunk/react-ui/Paragraph';
import { createURL } from '@splunk/splunk-utils/url';
import { fetchCatalogue, fetchMode, APP_NAME } from '../shared/api';
import { truthy, formatEpoch, compare } from '../shared/util';
import { sourceInstances } from '../shared/catalogueFile';
import {
  Tile,
  TileValue,
  TileBody,
  Badge,
  FiltersRow,
  FilterField,
  TilesRow,
  AMBER,
  GREEN,
  RED,
  BADGE_GREEN,
  BADGE_AMBER,
  BADGE_BLUE,
} from '../shared/styled';

function deriveRow(raw) {
  const isArchived =
    truthy(raw.is_archived) || String(raw.archive_status || '').toLowerCase() === 'archived';
  const versions = String(raw.splunk_versions || '')
    .split(',')
    .map((v) => v.trim())
    .filter(Boolean);
  return {
    key: raw._key,
    title: raw.title || '',
    appid: raw.appid || '',
    appUid: raw.app_uid != null && raw.app_uid !== '' ? Number(raw.app_uid) : '',
    author: raw.author || '',
    support: raw.support || '',
    state: isArchived ? 'Archived' : 'Live',
    latestVersion: raw.latest_version || '',
    releaseDate: raw.release_date || '',
    splunkVersions: raw.splunk_versions || '',
    versionList: versions,
    cloud: truthy(raw.cloud_compatible) ? 'Yes' : 'No',
    lastChecked: formatEpoch(raw.last_checked),
    lastCheckedRaw: raw.last_checked,
    appUrl: raw.app_url || '',
  };
}

export default function App() {
  const [rows, setRows] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const [search, setSearch] = useState('*');
  const [stateFilter, setStateFilter] = useState('*');
  const [cloudFilter, setCloudFilter] = useState('*');
  const [versionFilter, setVersionFilter] = useState('*');
  const [sortKey, setSortKey] = useState('title');
  const [sortDir, setSortDir] = useState('asc');
  const [mode, setMode] = useState('online');
  const [sources, setSources] = useState([]);

  useEffect(() => {
    fetchCatalogue()
      .then((data) => {
        setRows((data || []).map(deriveRow));
        setSources(sourceInstances(data));
      })
      .catch(() => {
        setLoadError('Failed to load the Splunkbase catalogue. The modular input may not be configured yet.');
        setRows([]);
      });
    fetchMode()
      .then(setMode)
      .catch(() => {});
  }, []);

  const allVersions = useMemo(() => {
    if (!rows) return [];
    const set = new Set();
    rows.forEach((r) => r.versionList.forEach((v) => set.add(v)));
    return Array.from(set).sort();
  }, [rows]);

  const searchNeedle = search === '*' ? '' : search.trim().toLowerCase();

  const filteredRows = useMemo(() => {
    if (!rows) return [];
    return rows.filter((r) => {
      if (stateFilter !== '*' && r.state !== stateFilter) return false;
      if (cloudFilter !== '*' && r.cloud !== cloudFilter) return false;
      if (versionFilter !== '*' && !r.versionList.includes(versionFilter)) return false;
      if (searchNeedle) {
        const haystack = `${r.title} ${r.appid} ${r.appUid}`.toLowerCase();
        if (!haystack.includes(searchNeedle)) return false;
      }
      return true;
    });
  }, [rows, stateFilter, cloudFilter, versionFilter, searchNeedle]);

  const sortedRows = useMemo(() => {
    const copy = filteredRows.slice();
    copy.sort((a, b) => compare(a, b, sortKey, sortDir));
    return copy;
  }, [filteredRows, sortKey, sortDir]);

  const handleSort = (e, { sortKey: key }) => {
    if (key === sortKey) {
      setSortDir(sortDir === 'asc' ? 'desc' : 'asc');
    } else {
      setSortKey(key);
      setSortDir('asc');
    }
  };

  if (rows === null) {
    return <P>Loading catalogue...</P>;
  }

  const totalCount = rows.length;
  const cloudCount = rows.filter((r) => r.cloud === 'Yes').length;
  const archivedCount = rows.filter((r) => r.state === 'Archived').length;
  const lastRefreshed = rows.reduce(
    (max, r) => (r.lastCheckedRaw && (!max || Number(r.lastCheckedRaw) > Number(max)) ? r.lastCheckedRaw : max),
    null
  );

  return (
    <div>
      {mode === 'offline' && (
        <P>
          <Badge $bg={BADGE_BLUE}>Offline instance</Badge>
          {sources.length > 0 && (
            <>
              {' '}
              Catalogue imported from <strong>{sources.join(', ')}</strong>
            </>
          )}
        </P>
      )}
      {loadError && (
        <Message appearance="fill" type="error">
          {loadError}
        </Message>
      )}

      {totalCount === 0 && !loadError && mode === 'offline' ? (
        <Message appearance="fill" type="info">
          <P>
            The catalogue is empty. This instance is set to <strong>Offline</strong>, so it gets its catalogue by
            importing a file exported from an Online instance: use <strong>Import catalogue</strong> on the{' '}
            <strong>Setup &amp; Troubleshoot</strong> page, or copy the file into this server&apos;s import folder
            (<code>$SPLUNK_HOME/etc/apps/{APP_NAME}/import/</code>) with a folder-import input enabled.
          </P>
          <Button
            appearance="primary"
            label="Go to Setup & Troubleshoot"
            to={createURL(`app/${APP_NAME}/splunkbase_catalog_troubleshoot`)}
          />
        </Message>
      ) : totalCount === 0 && !loadError ? (
        <Message appearance="fill" type="info">
          <P>
            The catalogue is empty because the <code>splunkbase_catalog</code> modular input isn&apos;t
            configured yet. Set <code>app_ids</code> (or enable &quot;Fetch all&quot;) and a{' '}
            <code>run_at</code> time, then enable it, on the <strong>Setup &amp; Troubleshoot</strong> page.
          </P>
          <Button
            appearance="primary"
            label="Open data input configuration"
            to={createURL(`manager/${APP_NAME}/data/inputs/splunkbase_catalog`)}
            openInNewContext
          />
        </Message>
      ) : (
        <>
          <FiltersRow>
            <FilterField>
              <label htmlFor="ov-search">Search (app name, Splunkbase id or app_uid)</label>
              <Text
                inputId="ov-search"
                value={search === '*' ? '' : search}
                placeholder="*"
                canClear
                onChange={(e, { value }) => setSearch(value === '' ? '*' : value)}
              />
            </FilterField>
            <FilterField>
              <label htmlFor="ov-state">Archive status</label>
              <Select inputId="ov-state" value={stateFilter} onChange={(e, { value }) => setStateFilter(value)}>
                <Select.Option label="All" value="*" />
                <Select.Option label="Live only" value="Live" />
                <Select.Option label="Archived only" value="Archived" />
              </Select>
            </FilterField>
            <FilterField>
              <label htmlFor="ov-cloud">Cloud compatibility</label>
              <Select inputId="ov-cloud" value={cloudFilter} onChange={(e, { value }) => setCloudFilter(value)}>
                <Select.Option label="All" value="*" />
                <Select.Option label="Cloud-compatible only" value="Yes" />
                <Select.Option label="Not cloud-compatible" value="No" />
              </Select>
            </FilterField>
            <FilterField>
              <label htmlFor="ov-version">Compatible Splunk version</label>
              <Select
                inputId="ov-version"
                value={versionFilter}
                onChange={(e, { value }) => setVersionFilter(value)}
                filter
              >
                <Select.Option label="All" value="*" />
                {allVersions.map((v) => (
                  <Select.Option key={v} label={v} value={v} />
                ))}
              </Select>
            </FilterField>
          </FiltersRow>

          <TilesRow>
            <Tile>
              <Card.Header title="Apps in catalogue" />
              <Card.Body>
                <TileValue>{totalCount}</TileValue>
              </Card.Body>
            </Tile>
            <Tile>
              <Card.Header title="Cloud-compatible apps" />
              <Card.Body>
                <TileBody $bg={cloudCount > 0 ? GREEN : RED}>
                  <TileValue $bg>{cloudCount}</TileValue>
                </TileBody>
              </Card.Body>
            </Tile>
            <Tile>
              <Card.Header title="Archived apps" />
              <Card.Body>
                <TileBody $bg={archivedCount > 0 ? AMBER : GREEN}>
                  <TileValue $bg>{archivedCount}</TileValue>
                </TileBody>
              </Card.Body>
            </Tile>
            <Tile>
              <Card.Header title="Last refreshed" />
              <Card.Body>
                <TileValue style={{ fontSize: 22 }}>{formatEpoch(lastRefreshed)}</TileValue>
              </Card.Body>
            </Tile>
          </TilesRow>

          <Heading level={3}>Catalogue</Heading>
          <Table stripeRows>
            <Table.Head>
              <Table.HeadCell sortKey="title" sortDir={sortKey === 'title' ? sortDir : 'none'} onSort={handleSort}>
                App
              </Table.HeadCell>
              <Table.HeadCell sortKey="author" sortDir={sortKey === 'author' ? sortDir : 'none'} onSort={handleSort}>
                Author
              </Table.HeadCell>
              <Table.HeadCell sortKey="support" sortDir={sortKey === 'support' ? sortDir : 'none'} onSort={handleSort}>
                Support
              </Table.HeadCell>
              <Table.HeadCell sortKey="appid" sortDir={sortKey === 'appid' ? sortDir : 'none'} onSort={handleSort}>
                Splunkbase id
              </Table.HeadCell>
              <Table.HeadCell sortKey="appUid" sortDir={sortKey === 'appUid' ? sortDir : 'none'} onSort={handleSort}>
                Splunkbase app_uid
              </Table.HeadCell>
              <Table.HeadCell sortKey="state" sortDir={sortKey === 'state' ? sortDir : 'none'} onSort={handleSort}>
                Status
              </Table.HeadCell>
              <Table.HeadCell
                sortKey="latestVersion"
                sortDir={sortKey === 'latestVersion' ? sortDir : 'none'}
                onSort={handleSort}
              >
                Latest version
              </Table.HeadCell>
              <Table.HeadCell
                sortKey="releaseDate"
                sortDir={sortKey === 'releaseDate' ? sortDir : 'none'}
                onSort={handleSort}
              >
                Released
              </Table.HeadCell>
              <Table.HeadCell>Compatible Splunk versions</Table.HeadCell>
              <Table.HeadCell sortKey="cloud" sortDir={sortKey === 'cloud' ? sortDir : 'none'} onSort={handleSort}>
                Cloud
              </Table.HeadCell>
              <Table.HeadCell
                sortKey="lastChecked"
                sortDir={sortKey === 'lastChecked' ? sortDir : 'none'}
                onSort={handleSort}
              >
                Last checked
              </Table.HeadCell>
            </Table.Head>
            <Table.Body>
              {sortedRows.map((r) => (
                <Table.Row
                  key={r.key}
                  onClick={() => {
                    if (r.appUrl) window.open(r.appUrl, '_blank', 'noopener,noreferrer');
                  }}
                  style={{ cursor: r.appUrl ? 'pointer' : 'default' }}
                >
                  <Table.Cell>
                    <span style={{ color: '#006297' }}>{r.title}</span>
                  </Table.Cell>
                  <Table.Cell>{r.author}</Table.Cell>
                  <Table.Cell>{r.support}</Table.Cell>
                  <Table.Cell>{r.appid}</Table.Cell>
                  <Table.Cell>{r.appUid}</Table.Cell>
                  <Table.Cell>
                    <Badge $bg={r.state === 'Archived' ? BADGE_AMBER : BADGE_GREEN}>{r.state}</Badge>
                  </Table.Cell>
                  <Table.Cell>{r.latestVersion}</Table.Cell>
                  <Table.Cell>{r.releaseDate}</Table.Cell>
                  <Table.Cell>{r.splunkVersions}</Table.Cell>
                  <Table.Cell>
                    <Badge $bg={r.cloud === 'Yes' ? BADGE_GREEN : BADGE_AMBER}>{r.cloud}</Badge>
                  </Table.Cell>
                  <Table.Cell>{r.lastChecked}</Table.Cell>
                </Table.Row>
              ))}
            </Table.Body>
          </Table>
          {sortedRows.length === 0 && <P>No apps match the current filters.</P>}
        </>
      )}
    </div>
  );
}
