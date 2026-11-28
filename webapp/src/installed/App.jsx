import React, { useEffect, useMemo, useState } from 'react';
import Card from '@splunk/react-ui/Card';
import Heading from '@splunk/react-ui/Heading';
import Select from '@splunk/react-ui/Select';
import Table from '@splunk/react-ui/Table';
import Message from '@splunk/react-ui/Message';
import P from '@splunk/react-ui/Paragraph';
import { fetchCatalogue, fetchInstalledApps } from '../shared/api';
import { truthy, formatEpoch, compare } from '../shared/util';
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
} from '../shared/styled';

function buildRows(installedEntries, catalogueDocs) {
  const byAppid = new Map();
  catalogueDocs.forEach((raw) => byAppid.set(raw.appid, raw));

  const rows = [];
  installedEntries.forEach((entry) => {
    const appid = entry.name;
    const cat = byAppid.get(appid);
    if (!cat || !cat.latest_version) return;

    const installedVersion = (entry.content && entry.content.version) || '';
    const label = (entry.content && entry.content.label) || appid;
    const latestVersion = cat.latest_version || '';
    const isArchived =
      truthy(cat.is_archived) || String(cat.archive_status || '').toLowerCase() === 'archived';

    rows.push({
      key: appid,
      appid,
      label,
      installedVersion,
      latestVersion,
      updateAvailable: installedVersion && installedVersion !== latestVersion ? 'Yes' : 'No',
      archived: isArchived ? 'Yes' : 'No',
      releaseDate: cat.release_date || '',
      appUrl: cat.app_url || '',
    });
  });
  return rows;
}

export default function App() {
  const [installedEntries, setInstalledEntries] = useState(null);
  const [catalogueDocs, setCatalogueDocs] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const [showFilter, setShowFilter] = useState('*');
  const [sortKey, setSortKey] = useState('appid');
  const [sortDir, setSortDir] = useState('asc');

  useEffect(() => {
    Promise.all([fetchInstalledApps(), fetchCatalogue()])
      .then(([entries, docs]) => {
        setInstalledEntries(entries);
        setCatalogueDocs(docs || []);
      })
      .catch(() => {
        setLoadError(
          'Failed to load installed apps or the Splunkbase catalogue. Check that this user can run the rest command.'
        );
        setInstalledEntries([]);
        setCatalogueDocs([]);
      });
  }, []);

  const rows = useMemo(() => {
    if (!installedEntries || !catalogueDocs) return [];
    return buildRows(installedEntries, catalogueDocs);
  }, [installedEntries, catalogueDocs]);

  const filteredRows = useMemo(
    () => rows.filter((r) => showFilter === '*' || r.updateAvailable === showFilter),
    [rows, showFilter]
  );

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

  if (installedEntries === null || catalogueDocs === null) {
    return <P>Loading installed apps...</P>;
  }

  const updatesCount = rows.filter((r) => r.updateAvailable === 'Yes').length;
  const archivedCount = rows.filter((r) => r.archived === 'Yes').length;

  return (
    <div>
      {loadError && (
        <Message appearance="fill" type="error">
          {loadError}
        </Message>
      )}

      <FiltersRow>
        <FilterField>
          <label htmlFor="iv-show">Show</label>
          <Select inputId="iv-show" value={showFilter} onChange={(e, { value }) => setShowFilter(value)}>
            <Select.Option label="All matched apps" value="*" />
            <Select.Option label="Only apps with an update available" value="Yes" />
          </Select>
        </FilterField>
      </FiltersRow>

      <TilesRow>
        <Tile>
          <Card.Header title="Updates available" />
          <Card.Body>
            <TileBody $bg={updatesCount > 0 ? RED : GREEN}>
              <TileValue $bg>{updatesCount}</TileValue>
            </TileBody>
          </Card.Body>
        </Tile>
        <Tile>
          <Card.Header title="Matched installed apps" />
          <Card.Body>
            <TileValue>{rows.length}</TileValue>
          </Card.Body>
        </Tile>
        <Tile>
          <Card.Header title="Archived on Splunkbase" />
          <Card.Body>
            <TileBody $bg={archivedCount > 0 ? AMBER : GREEN}>
              <TileValue $bg>{archivedCount}</TileValue>
            </TileBody>
          </Card.Body>
        </Tile>
      </TilesRow>

      <Heading level={3}>Installed vs Splunkbase</Heading>
      <Table stripeRows>
        <Table.Head>
          <Table.HeadCell sortKey="appid" sortDir={sortKey === 'appid' ? sortDir : 'none'} onSort={handleSort}>
            App id
          </Table.HeadCell>
          <Table.HeadCell sortKey="label" sortDir={sortKey === 'label' ? sortDir : 'none'} onSort={handleSort}>
            App name
          </Table.HeadCell>
          <Table.HeadCell
            sortKey="installedVersion"
            sortDir={sortKey === 'installedVersion' ? sortDir : 'none'}
            onSort={handleSort}
          >
            Installed
          </Table.HeadCell>
          <Table.HeadCell
            sortKey="latestVersion"
            sortDir={sortKey === 'latestVersion' ? sortDir : 'none'}
            onSort={handleSort}
          >
            Splunkbase latest
          </Table.HeadCell>
          <Table.HeadCell
            sortKey="updateAvailable"
            sortDir={sortKey === 'updateAvailable' ? sortDir : 'none'}
            onSort={handleSort}
          >
            Update?
          </Table.HeadCell>
          <Table.HeadCell
            sortKey="archived"
            sortDir={sortKey === 'archived' ? sortDir : 'none'}
            onSort={handleSort}
          >
            Archived?
          </Table.HeadCell>
          <Table.HeadCell
            sortKey="releaseDate"
            sortDir={sortKey === 'releaseDate' ? sortDir : 'none'}
            onSort={handleSort}
          >
            SB released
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
              <Table.Cell>{r.appid}</Table.Cell>
              <Table.Cell>
                <span style={{ color: '#006297' }}>{r.label}</span>
              </Table.Cell>
              <Table.Cell>{r.installedVersion}</Table.Cell>
              <Table.Cell>{r.latestVersion}</Table.Cell>
              <Table.Cell>
                <Badge $bg={r.updateAvailable === 'Yes' ? BADGE_AMBER : BADGE_GREEN}>{r.updateAvailable}</Badge>
              </Table.Cell>
              <Table.Cell>
                <Badge $bg={r.archived === 'Yes' ? BADGE_AMBER : BADGE_GREEN}>{r.archived}</Badge>
              </Table.Cell>
              <Table.Cell>{r.releaseDate}</Table.Cell>
            </Table.Row>
          ))}
        </Table.Body>
      </Table>
      {sortedRows.length === 0 && <P>No apps match the current filters.</P>}
    </div>
  );
}
