import React from 'react';
import { createRoot } from 'react-dom/client';
import SplunkThemeProvider from '@splunk/themes/SplunkThemeProvider';
import { getUserTheme, getThemeOptions } from '@splunk/splunk-utils/themes';

export default function mount(mountNodeId, Component) {
  const mountNode = document.getElementById(mountNodeId);

  function render(themeOptions) {
    const root = createRoot(mountNode);
    root.render(
      <SplunkThemeProvider {...themeOptions}>
        <Component />
      </SplunkThemeProvider>
    );
  }

  getUserTheme()
    .then((theme) => render(getThemeOptions(theme)))
    .catch(() => render({ family: 'enterprise', colorScheme: 'light' }));
}
