import React, { useEffect, useMemo, useState } from 'react';
import styled from 'styled-components';
import Card from '@splunk/react-ui/Card';
import Heading from '@splunk/react-ui/Heading';
import Text from '@splunk/react-ui/Text';
import Select from '@splunk/react-ui/Select';
import Table from '@splunk/react-ui/Table';
import Message from '@splunk/react-ui/Message';
import Button from '@splunk/react-ui/Button';
import P from '@splunk/react-ui/Paragraph';
import { createRESTURL, createURL } from '@splunk/splunk-utils/url';
import { getDefaultFetchInit, handleResponse, handleError } from '@splunk/splunk-utils/fetch';
import { app as currentApp } from '@splunk/splunk-utils/config';

const Tile = styled(Card)`
  flex: 1;
  min-width: 220px;
`;

const TileValue = styled.div`
  font-size: 40px;
  font-weight: 600;
  padding: 8px 16px 16px;
  color: ${(props) => (props.$bg ? '#ffffff' : 'inherit')};
`;

const TileBody = styled.div`
  background: ${(props) => props.$bg || 'transparent'};
  border-radius: 4px;
`;

const Badge = styled.span`
  display: inline-block;
  padding: 2px 10px;
  border-radius: 3px;
  background: ${(props) => props.$bg};
`;

const FiltersRow = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 16px;
  margin-bottom: 16px;
  align-items: flex-end;
`;

const FilterField = styled.div`
  display: flex;
  flex-direction: column;
  gap: 4px;

  label {
    font-size: 12px;
    color: #6e7676;
  }
`;

const TilesRow = styled.div`
  display: flex;
  gap: 16px;
  margin-bottom: 24px;
  flex-wrap: wrap;
`;

const AMBER = '#8a5a00';
const GREEN = '#53a051';
const RED = '#dc4e41';
const BADGE_GREEN = '#E6F4E6';
const BADGE_AMBER = '#FCEEDC';

function truthy(value) {
  const v = String(value == null ? '' : value).trim().toLowerCase();
  return v === 'true' || v === '1' || v === 'yes';
}

function formatEpoch(seconds) {
  if (!seconds && seconds !== 0) return 'never';
  const d = new Date(Number(seconds) * 1000);
  if (Number.isNaN(d.getTime())) return 'never';
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(
    d.getMinutes()
  )}`;
}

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

function compare(a, b, key, dir) {
  const mult = dir === 'desc' ? -1 : 1;
  const av = a[key];
  const bv = b[key];
  if (av < bv) return -1 * mult;
  if (av > bv) return 1 * mult;
  return 0;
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

  useEffect(() => {
    const url = createRESTURL(
      'storage/collections/data/splunkbase_catalog',
      { app: currentApp || 'splunkbase_version_catalog', owner: 'nobody' },
      {}
    );
    fetch(url, getDefaultFetchInit())
      .then(handleResponse(200))
      .then((data) => setRows((data || []).map(deriveRow)))
      .catch((err) => {
        handleError('Failed to load the Splunkbase catalogue.')(err).catch(() => {});
        setLoadError('Failed to load the Splunkbase catalogue. The modular input may not be configured yet.');
        setRows([]);
      });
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
        const haystack = `${r.title} ${r.appid}`.toLowerCase();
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
      {loadError && (
        <Message appearance="fill" type="error">
          {loadError}
        </Message>
      )}

      {totalCount === 0 && !loadError ? (
        <Message appearance="fill" type="info">
          <P>
            The catalogue is empty because the <code>splunkbase_catalog</code> modular input isn&apos;t
            configured yet. Set <code>app_ids</code> (or enable &quot;Fetch all&quot;) and a{' '}
            <code>run_at</code> time, then enable it, on the <strong>Setup &amp; Troubleshoot</strong> page.
          </P>
          <Button
            appearance="primary"
            label="Open data input configuration"
            to={createURL(`manager/${currentApp || 'splunkbase_version_catalog'}/data/inputs/splunkbase_catalog`)}
            openInNewContext
          />
        </Message>
      ) : (
        <>
          <FiltersRow>
            <FilterField>
              <label htmlFor="ov-search">Search (app name or Splunkbase id)</label>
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
              <Table.HeadCell sortKey="appid" sortDir={sortKey === 'appid' ? sortDir : 'none'} onSort={handleSort}>
                Splunkbase id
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
                  <Table.Cell>{r.appid}</Table.Cell>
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
