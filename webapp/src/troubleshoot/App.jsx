import React, { useEffect, useMemo, useState } from 'react';
import Card from '@splunk/react-ui/Card';
import Heading from '@splunk/react-ui/Heading';
import Table from '@splunk/react-ui/Table';
import Message from '@splunk/react-ui/Message';
import Button from '@splunk/react-ui/Button';
import P from '@splunk/react-ui/Paragraph';
import { createURL } from '@splunk/splunk-utils/url';
import { fetchCatalogue, fetchInputStanzas, APP_NAME } from '../shared/api';
import { formatEpoch, compare } from '../shared/util';
import { Tile, TileValue } from '../shared/styled';

function buildStanzaRows(entries) {
  return entries.map((entry) => {
    const c = entry.content || {};
    return {
      key: entry.name,
      stanza: entry.name,
      runAt: c.run_at || '03:15',
      appIds: c.app_ids || '',
      fetchAll: String(c.fetch_all) === 'true' ? 'Yes' : 'No',
      maxApps: c.max_apps != null ? String(c.max_apps) : '',
      disabled: String(c.disabled) === 'true' ? 'Yes' : 'No',
    };
  });
}

export default function App() {
  const [stanzaEntries, setStanzaEntries] = useState(null);
  const [catalogueDocs, setCatalogueDocs] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const [sortKey, setSortKey] = useState('stanza');
  const [sortDir, setSortDir] = useState('asc');

  useEffect(() => {
    Promise.all([fetchInputStanzas(), fetchCatalogue()])
      .then(([entries, docs]) => {
        setStanzaEntries(entries);
        setCatalogueDocs(docs || []);
      })
      .catch(() => {
        setLoadError('Failed to load the input configuration or the Splunkbase catalogue.');
        setStanzaEntries([]);
        setCatalogueDocs([]);
      });
  }, []);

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

  if (stanzaEntries === null || catalogueDocs === null) {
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

      <Heading level={3}>Configure the input</Heading>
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
        The input is a single persistent process: enabling it does not collect immediately, it collects at the
        next <code>run_at</code>. To test sooner, temporarily set <code>run_at</code> to a couple of minutes from
        now.
      </P>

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
    </div>
  );
}
