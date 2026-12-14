import React from 'react';
import Heading from '@splunk/react-ui/Heading';
import Paragraph from '@splunk/react-ui/Paragraph';
import Table from '@splunk/react-ui/Table';
import Message from '@splunk/react-ui/Message';
import SimpleCode from '@splunk/react-ui/SimpleCode';
import { APP_NAME } from '../shared/api';

const COLLECTION = 'splunkbase_catalog';
const LOOKUP = 'splunkbase_catalog_lookup';

const FIELDS = [
  ['_key', 'string', 'Document id. Equal to app_uid, as a string.'],
  ['app_uid', 'number', "Splunkbase's numeric app id - the number in the app's Splunkbase URL (e.g. the 7931 in splunkbase.splunk.com/app/7931)."],
  ['appid', 'string', "Splunkbase's string app id. Matches the installed app's folder name when that app is also installed locally."],
  ['title', 'string', 'App display name.'],
  ['author', 'string', 'Best-effort; may be blank. See "A note on author/support" below.'],
  ['support', 'string', 'Best-effort; may be blank. See "A note on author/support" below.'],
  ['is_archived', 'bool', 'Whether Splunkbase has archived the app.'],
  ['archive_status', 'string', 'Raw archive status string from Splunkbase, e.g. "live" or "archived".'],
  ['latest_version', 'string', 'Latest published release version.'],
  ['release_id', 'number', "Splunkbase's internal id for the latest release."],
  ['release_date', 'string', 'ISO 8601 timestamp the latest release was published.'],
  ['min_splunk_version', 'string', 'Lowest Splunk platform version the latest release supports.'],
  ['max_splunk_version', 'string', 'Highest Splunk platform version the latest release supports.'],
  ['splunk_versions', 'string', 'Comma-separated list of every Splunk platform version the latest release supports.'],
  ['cloud_compatible', 'bool', 'Whether the latest release is Splunk Cloud compatible.'],
  ['fedramp', 'string', "Latest release's FedRAMP validation status."],
  ['platform', 'string', 'Latest release platform, e.g. "independent".'],
  ['filename', 'string', 'Latest release package filename.'],
  ['app_url', 'string', "The app's Splunkbase page URL."],
  ['last_checked', 'time', 'Epoch seconds this record was last refreshed by the modular input.'],
  ['source_instance', 'string', 'Only on imported records: the Splunk server name of the instance the record was exported from (the instance that collected it, if it has passed through several). Absent on records this instance collected itself.'],
];

export default function App() {
  return (
    <div>
      <Paragraph>
        Everything the Overview dashboard shows lives in one KV Store collection,{' '}
        <code>{COLLECTION}</code>, in this app (<code>{APP_NAME}</code>). This page is for reading
        that data from somewhere other than this app's own dashboards: a search in a different app,
        a report or alert, or a script or tool entirely outside Splunk.
      </Paragraph>

      <Heading level={3}>Collection schema</Heading>
      <Table stripeRows>
        <Table.Head>
          <Table.HeadCell>Field</Table.HeadCell>
          <Table.HeadCell>Type</Table.HeadCell>
          <Table.HeadCell>Description</Table.HeadCell>
        </Table.Head>
        <Table.Body>
          {FIELDS.map(([field, type, desc]) => (
            <Table.Row key={field}>
              <Table.Cell>
                <code>{field}</code>
              </Table.Cell>
              <Table.Cell>{type}</Table.Cell>
              <Table.Cell>{desc}</Table.Cell>
            </Table.Row>
          ))}
        </Table.Body>
      </Table>

      <Heading level={3} style={{ marginTop: 24 }}>
        From SPL, in another app
      </Heading>
      <Paragraph>
        This app's KV Store collection, its lookup definition (<code>{LOOKUP}</code>), and its
        search macros are shared only within this app (not exported to other apps), so a search
        dispatched from a different app's context can&apos;t see them by name. There are two ways
        around that, and one common approach that looks plausible but does <strong>not</strong>{' '}
        work - all three are covered below.
      </Paragraph>

      <Paragraph>
        <strong>Option A - switch app context.</strong> Open the Splunkbase Version Catalog app (or
        append <code>/app/{APP_NAME}/search</code> to the URL) and run:
      </Paragraph>
      <SimpleCode containerAppearance="section">{`| inputlookup ${LOOKUP}`}</SimpleCode>
      <Paragraph>or the equivalent convenience macro:</Paragraph>
      <SimpleCode containerAppearance="section">{'| `splunkbase_catalog`'}</SimpleCode>

      <Paragraph>
        <strong>Option B - share the objects with every app (admin only).</strong> In{' '}
        <strong>Settings &gt; All Configurations</strong>, find the KV Store collection{' '}
        <code>{COLLECTION}</code> and the lookup definition <code>{LOOKUP}</code> (each listed
        under app <code>{APP_NAME}</code>), open <strong>Permissions</strong> for each, and set the
        sharing level to <strong>All apps</strong>. After that, <code>| inputlookup {LOOKUP}</code>{' '}
        works from any app without switching context first. This changes visibility for every user
        on the instance, so treat it as a one-time admin decision rather than something to do per
        search.
      </Paragraph>

      <Message appearance="fill" type="warning">
        <Paragraph>
          <strong>
            <code>{'| rest /servicesNS/nobody/' + APP_NAME + '/storage/collections/data/' + COLLECTION}</code>
          </strong>{' '}
          looks like it should work from any app context, the same way it does for other REST
          endpoints, but it does not: KV Store data endpoints return a plain JSON array rather than
          the Atom-style feed the <code>rest</code> command expects, so it silently returns zero
          rows instead of an error. Use Option A, Option B, or the direct REST calls below instead.
        </Paragraph>
      </Message>

      <Heading level={3} style={{ marginTop: 24 }}>
        Directly over REST (any app, or entirely outside Splunk)
      </Heading>
      <Paragraph>
        The KV Store data endpoint works the same way no matter what app context you&apos;re in,
        and the same calls work from a script or tool with no access to Splunk Web at all - this is
        what the Overview dashboard itself uses to read this collection. Replace{' '}
        <code>&lt;host&gt;</code> with your search head&apos;s hostname (management port, default{' '}
        <code>8089</code>).
      </Paragraph>
      <SimpleCode containerAppearance="section" lineWrap>
        {`GET https://<host>:8089/servicesNS/nobody/${APP_NAME}/storage/collections/data/${COLLECTION}`}
      </SimpleCode>

      <Paragraph style={{ marginTop: 16 }}>
        With curl, using a basic-auth login (if your instance allows it):
      </Paragraph>
      <SimpleCode containerAppearance="section" lineWrap>
        {`curl -k -u admin:changeme \\\n  "https://<host>:8089/servicesNS/nobody/${APP_NAME}/storage/collections/data/${COLLECTION}"`}
      </SimpleCode>

      <Paragraph style={{ marginTop: 16 }}>
        Or with an auth token (<strong>Settings &gt; Tokens</strong>), which works even when basic
        auth is disabled:
      </Paragraph>
      <SimpleCode containerAppearance="section" lineWrap>
        {`curl -k -H "Authorization: Bearer <token>" \\\n  "https://<host>:8089/servicesNS/nobody/${APP_NAME}/storage/collections/data/${COLLECTION}"`}
      </SimpleCode>

      <Paragraph style={{ marginTop: 16 }}>
        Filter, project, sort, and page results with query parameters (all verified against a live
        instance): <code>query</code> takes a MongoDB-style filter, <code>fields</code> a
        comma-separated projection, and <code>sort</code> a <code>field:1</code> (ascending) or{' '}
        <code>field:-1</code> (descending) pair - a bare <code>sort=field</code> is accepted too but
        always sorts ascending, so prefer the explicit form. Sorting compares values as stored, so
        version strings sort as text (<code>10.3.4</code> comes before <code>9.4.0</code>); the example
        sorts on <code>release_date</code>, whose ISO timestamps do sort correctly, to list the most
        recently released apps first.
      </Paragraph>
      <SimpleCode containerAppearance="section" lineWrap>
        {`curl -k -u admin:changeme -G \\\n  "https://<host>:8089/servicesNS/nobody/${APP_NAME}/storage/collections/data/${COLLECTION}" \\\n  --data-urlencode 'query={"cloud_compatible": true}' \\\n  --data-urlencode 'fields=title,appid,latest_version,release_date' \\\n  --data-urlencode 'sort=release_date:-1' \\\n  --data-urlencode 'limit=10'`}
      </SimpleCode>

      <Paragraph style={{ marginTop: 16 }}>The same request from Python, using only the standard library:</Paragraph>
      <SimpleCode containerAppearance="section" lineWrap>
        {`import json
import ssl
import urllib.parse
import urllib.request

host = "<host>:8089"
url = (
    f"https://{host}/servicesNS/nobody/${APP_NAME}/storage/collections/data/${COLLECTION}"
    + "?" + urllib.parse.urlencode({
        "query": json.dumps({"cloud_compatible": True}),
        "fields": "title,appid,latest_version,release_date",
        "sort": "release_date:-1",
    })
)
# Like curl -k: splunkd's management port uses a self-signed certificate by default.
# To verify instead, use ssl.create_default_context(cafile="<your Splunk CA .pem>").
ctx = ssl.create_default_context()
ctx.check_hostname = False
ctx.verify_mode = ssl.CERT_NONE

req = urllib.request.Request(url, headers={"Authorization": "Bearer <token>"})
with urllib.request.urlopen(req, context=ctx) as resp:
    print(json.load(resp))`}
      </SimpleCode>

      <Heading level={3} style={{ marginTop: 24 }}>
        A note on author/support
      </Heading>
      <Paragraph>
        Unlike every other field, <code>author</code> and <code>support</code> come from an
        undocumented endpoint on the Splunkbase website rather than its public API, and the modular
        input treats fetching them as best-effort. If Splunk changes that endpoint, these two
        fields are left blank on future refreshes rather than breaking the rest of the catalogue -
        don&apos;t rely on them being populated for every app.
      </Paragraph>

      <Heading level={3} style={{ marginTop: 24 }}>
        Other collections in this app
      </Heading>
      <Paragraph>
        <code>splunkbase_catalog_settings</code> holds a few small documents - the Setup &amp; Troubleshoot
        page&apos;s Online/Offline instance mode, the outcome of the last folder import and folder export, and
        any pending &quot;Export to server folder now&quot; request - and isn&apos;t meant to be queried
        externally: it&apos;s internal state, not catalogue data.
      </Paragraph>
    </div>
  );
}
