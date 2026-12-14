import React from 'react';
import Heading from '@splunk/react-ui/Heading';
import Paragraph from '@splunk/react-ui/Paragraph';
import Button from '@splunk/react-ui/Button';
import { createURL } from '@splunk/splunk-utils/url';
import { APP_NAME } from '../shared/api';

const PAGES = [
  {
    view: 'splunkbase_catalog_overview',
    title: 'Splunkbase Catalog Overview',
    description:
      'Browse, search, and filter the local catalogue: every tracked app’s latest Splunkbase version, ' +
      'release date, compatible Splunk versions, cloud compatibility, and archive status. Click a row to open ' +
      'that app on Splunkbase.',
  },
  {
    view: 'splunkbase_installed_vs_catalog',
    title: 'Installed Apps vs Splunkbase',
    description:
      'Compares the apps actually installed on this search head against the catalogue, so you can see at a ' +
      'glance which installed apps have an update available or have been archived on Splunkbase.',
  },
  {
    view: 'splunkbase_catalog_troubleshoot',
    title: 'Setup & Troubleshoot',
    description:
      'Configure the modular input (which apps to track and when to refresh), see its current configuration ' +
      'and the catalogue’s freshness, set this instance to Online or Offline, and export or import the ' +
      'catalogue as a JSON file.',
  },
  {
    view: 'splunkbase_catalog_kvstore_help',
    title: 'KV Store Reference',
    description:
      'For reading the catalogue from somewhere other than this app’s own dashboards: the full field ' +
      'schema, and how to query it from a search in a different app or from a script or tool entirely ' +
      'outside Splunk.',
  },
];

const FAQS = [
  {
    q: 'The Overview page is empty - why?',
    a: (
      <>
        The <code>splunkbase_catalog</code> modular input ships disabled with nothing to track. Go to{' '}
        <strong>Setup &amp; Troubleshoot</strong> and either set <code>app_ids</code> to a comma-separated list of
        Splunkbase numeric app ids, or enable &quot;Fetch all&quot; to catalogue the entire Splunkbase listing,
        then enable the input.
      </>
    ),
  },
  {
    q: 'How often does the catalogue refresh?',
    a: (
      <>
        Once a day, at the fixed 24-hour time set by <code>run_at</code> (default <code>03:15</code>, search
        head local time). It is not a continuously-polling input: enabling it does not collect immediately, it
        waits for the next <code>run_at</code>. To test sooner, temporarily set <code>run_at</code> to a couple
        of minutes from now.
      </>
    ),
  },
  {
    q: 'What’s the difference between "Splunkbase id" and "Splunkbase app_uid"?',
    a: (
      <>
        <code>appid</code> is Splunkbase&apos;s string id for an app (e.g. <code>Splunk_TA_nix</code>), which
        matches the app&apos;s installed folder name. <code>app_uid</code> is Splunkbase&apos;s numeric id - the
        number in the app&apos;s Splunkbase URL (e.g. the <code>833</code> in{' '}
        <code>splunkbase.splunk.com/app/833</code>). See <strong>KV Store Reference</strong> for the full field
        list.
      </>
    ),
  },
  {
    q: 'Can this run on a search head with no internet access?',
    a: (
      <>
        The modular input itself needs to reach <code>splunkbase.splunk.com</code> to collect anything, so it
        won&apos;t work in a fully air-gapped environment. Set that search head&apos;s <strong>Instance mode</strong>{' '}
        to Offline (on Setup &amp; Troubleshoot) and periodically bring over a catalogue exported from a search
        head that does have internet access: either import the file in your browser, or copy it into that search
        head&apos;s <code>$SPLUNK_HOME/etc/apps/{APP_NAME}/import/</code> folder and enable a{' '}
        <code>splunkbase_catalog</code> input with <strong>Import from folder</strong> turned on, which picks up
        each new file within about a minute.
      </>
    ),
  },
  {
    q: 'How do I move the catalogue to another search head?',
    a: (
      <>
        Use the Export button on <strong>Setup &amp; Troubleshoot</strong> to download the catalogue as a JSON
        file, then use the Import button on the other search head to load it. Import upserts by app id - it
        never deletes anything already in the destination catalogue. Each exported record carries the exporting
        instance&apos;s server name, which the destination shows on its Overview and Setup &amp; Troubleshoot pages
        so you can tell where its catalogue came from. Exporting only needs read access; importing
        needs write access to the catalogue collection (admin and sc_admin by default). To do this without a
        browser, turn on <strong>Export to folder</strong> on the source search head&apos;s input, which writes
        the catalogue to <code>$SPLUNK_HOME/etc/apps/{APP_NAME}/export/</code> after each collection run (or
        at a fixed daily time), and copy <code>splunkbase_catalog_export_latest.json</code> from there into
        the other search head&apos;s <code>import/</code> folder.
      </>
    ),
  },
  {
    q: 'Does this app send any of my data to Splunk or anywhere else?',
    a: (
      <>
        No. It only makes outbound calls to Splunkbase&apos;s own public API (and, best-effort, one undocumented
        endpoint on the Splunkbase website for app author/support info - see <strong>KV Store Reference</strong>)
        to read publicly available app listing data. Nothing about this Splunk instance, its data, or its
        configuration is ever sent anywhere.
      </>
    ),
  },
];

export default function App() {
  return (
    <div>
      <Paragraph>
        This app builds and maintains a local catalogue of Splunkbase app versions in a KV Store, refreshed once
        a day by a modular input, so you can browse it and compare it against what&apos;s actually installed
        without leaving Splunk or hitting Splunkbase&apos;s API yourself.
      </Paragraph>

      <Heading level={3}>Pages in this app</Heading>
      {PAGES.map((p) => (
        <Paragraph key={p.view} style={{ marginBottom: 20 }}>
          <Button appearance="secondary" label={p.title} to={createURL(`app/${APP_NAME}/${p.view}`)} />
          <br />
          {p.description}
        </Paragraph>
      ))}

      <Heading level={3} style={{ marginTop: 24 }}>
        Frequently asked questions
      </Heading>
      {FAQS.map((item) => (
        <React.Fragment key={item.q}>
          <Heading level={4} style={{ marginBottom: 4 }}>
            {item.q}
          </Heading>
          <Paragraph style={{ marginTop: 0 }}>{item.a}</Paragraph>
        </React.Fragment>
      ))}
    </div>
  );
}
