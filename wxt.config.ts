import { defineConfig } from 'wxt';

export default defineConfig({
  outDir: 'outputs',
  manifest: {
    name: 'Memora',
    minimum_chrome_version: '126',
    permissions: ['storage'],
    host_permissions: ['https://gemini.google.com/*'],
    action: { default_title: 'Memora projects' },
  },
});
