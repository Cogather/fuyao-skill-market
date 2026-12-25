import assert from 'node:assert/strict';
import { createSSRApp } from 'vue';
import { renderToString } from '@vue/server-renderer';
import { createServer } from 'vite';

const server = await createServer({
  appType: 'custom',
  server: { middlewareMode: true, hmr: false },
});

try {
  const { default: Panel } = await server.ssrLoadModule(
    '/src/components/skill/ExtensionReleaseAssemblyPanel.vue',
  );
  const { createAssemblyState } = await server.ssrLoadModule(
    '/src/services/skillMarket/extensionReleaseAssembly.ts',
  );
  const html = await renderToString(
    createSSRApp(Panel, {
      enabled: true,
      modelValue: { ...createAssemblyState(), target: 'codeagent' },
      sources: [],
      disabled: false,
      publishing: false,
    }),
  );
  assert.match(html, /CodeAgent（标准）/);
  assert.doesNotMatch(html, />\s*TestAgent\s*</);
  console.log('PASS TestAgent option is hidden while CodeAgent remains the default');
} finally {
  await server.close();
}
