# Splunkbase Version Catalog

A Splunk app that builds and maintains a **local catalogue of Splunkbase app
versions** in a KV Store, so you can browse it and compare it against what's
actually installed on your search head without leaving Splunk or hitting
Splunkbase's API yourself.

A modular input polls the public Splunkbase API once a day and upserts each
tracked app's latest release info (version, release date, compatible Splunk
platform versions, cloud compatibility, FedRAMP status, archive status, and
more) into a KV Store collection. Everything else in the app - five
dashboards, all built with React and Splunk's [`@splunk/react-ui`][react-ui]
component library - reads and writes that collection directly over REST.

[react-ui]: https://splunkui.splunk.com/

## Features

- **Local, searchable catalogue.** Browse, search, and filter every tracked
  app's latest Splunkbase version, release date, compatible Splunk versions,
  cloud compatibility, author, support type, and archive status. Click a row
  to open that app on Splunkbase.
- **Installed vs Splunkbase.** Compares the apps actually installed on this
  search head against the catalogue, so you can see at a glance which
  installed apps have an update available or have been archived upstream.
- **Flexible tracking.** Track a specific list of Splunkbase app ids, or
  enable "Fetch all" to catalogue the entire public Splunkbase listing.
  Refreshes once a day at a fixed, configurable time.
- **Export / Import.** Download the catalogue as a JSON file (useful as a
  backup, or to move it between search heads), and import one back in -
  upserts by app id, never deletes anything already in the catalogue.
- **Online / Offline instance mode.** For a search head that can't reach
  Splunkbase directly (an air-gapped environment, for example): switch to
  Offline and the app guides you toward periodically importing a catalogue
  exported from an Online instance instead.
- **External access, done properly.** A dedicated reference page documents
  the KV Store's full schema and exactly how to query it from a search in a
  different app, or from a script or tool entirely outside Splunk - including
  a couple of non-obvious gotchas that are easy to get wrong.
- **Self-contained.** The modular input is written entirely with the Python 3
  standard library (no bundled third-party packages), which keeps it
  straightforward for Splunk Cloud AppInspect vetting.

## Screenshots

**Splunkbase Catalog Overview** - browse, search, and filter the catalogue.
![Splunkbase Catalog Overview](docs/screenshots/overview.png)

**Installed Apps vs Splunkbase** - what's installed, compared to what's on Splunkbase.
![Installed Apps vs Splunkbase](docs/screenshots/installed_vs_catalog.png)

**Setup & Troubleshoot** - configure the input, Online/Offline mode, Export/Import.
![Setup & Troubleshoot](docs/screenshots/setup_troubleshoot.png)

**KV Store Reference** - read the catalogue from outside this app.
![KV Store Reference](docs/screenshots/kvstore_reference.png)

**Help** - app overview, a tour of each page, and FAQ.
![Help](docs/screenshots/help.png)

## Install

Upload the latest `splunkbase_version_catalog-*.spl` via **Apps > Manage
Apps > Install app from file** (Splunk Cloud: **Manage Apps > Browse More
Apps** for vetted apps, or the self-service app install for private apps),
then open the **Setup & Troubleshoot** page inside the app to configure and
enable the modular input.

The packaged app's own `README.md` (shown in Splunk Web under **Manage
Apps**) has the full configuration reference and version-by-version
changelog.

## Development

The dashboards' source lives in `webapp/` (not shipped inside the `.spl` -
only its build output is):

```
cd webapp
npm install
npm run build        # outputs to webapp/dist/, copied into the packaged app
npm run dev           # rebuild on change
```

Everything else (the modular input, KV Store schema, Simple XML view
wrappers, nav, permissions) lives inside the packaged `.spl`.
