import React from 'react';
import { createRoot } from 'react-dom/client';
import SplunkThemeProvider from '@splunk/themes/SplunkThemeProvider';
import { getUserTheme, getThemeOptions } from '@splunk/splunk-utils/themes';
import App from './App';

const mountNode = document.getElementById('splunkbase-overview-root');

function render(themeOptions) {
  const root = createRoot(mountNode);
  root.render(
    <SplunkThemeProvider {...themeOptions}>
      <App />
    </SplunkThemeProvider>
  );
}

getUserTheme()
  .then((theme) => render(getThemeOptions(theme)))
  .catch(() => render({ family: 'enterprise', colorScheme: 'light' }));
