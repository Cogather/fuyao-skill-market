import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { createSSRApp, h } from 'vue';
import { renderToString } from '@vue/server-renderer';

const server = await createServer({
  appType: 'custom',
  server: { middlewareMode: true, hmr: false },
});

try {
  const { default: AgentSkillAssetsPage } = await server.ssrLoadModule(
    '/src/views/skill/AgentSkillAssetsPage.vue',
  );
  let bindings;
  const TestHost = {
    setup() {
      bindings = AgentSkillAssetsPage.setup(
        {
          userId: '',
          userName: '',
          departmentTree: [],
          currentUserDepartmentPath: [],
          allowedDepartmentPaths: [],
          restrictToAllowedDepartments: false,
        },
        { expose() {} },
      );
      return () => h('div');
    },
  };

  await renderToString(createSSRApp(TestHost));

  bindings.assets.value = [{ id: 'skill-1', assetType: 'Skill' }];
  bindings.selectedAssetKey.value = 'Skill:skill-1';
  bindings.selectedVersion.value = '1.2.0';
  bindings.detail.value = {
    component: {
      versions: [
        {
          version: '1.2.0',
          uploadedAt: '2026-09-23 10:00:00',
          uploadedBy: 'u001',
          reportUrl: ' https://git.example.com/team/source?version=1.2.0 ',
          repoUrl: 'https://git.example.com/team/wrong-fallback?version=1.2.0',
          mrTitle: 'feat: 完善已发布 Agent 的版本变更说明',
          mrDescription: '验证 MR 长描述的收起与展开。'.repeat(20),
        },
        {
          version: '1.1.0',
          uploadedAt: null,
          uploadedBy: 'u001',
          reportUrl: 'javascript:alert(1)',
          mrTitle: 'fix: 安全处理来源仓链接',
          mrDescription: '不允许 javascript 协议。',
        },
        {
          version: '1.3.0',
          uploadedAt: null,
          uploadedBy: 'u001',
          mrTitle: '   ',
          mrDescription: null,
        },
        {
          version: '1.0.0',
          uploadedAt: null,
          uploadedBy: 'u001',
          repoUrl: ' https://git.example.com/team/source?version=1.0.0 ',
          mrTitle: 'feat: 首次发布 Agent',
          mrDescription: '首个版本的变更说明。',
        },
      ],
    },
  };

  assert.equal(
    bindings.selectedVersionReportUrl.value,
    'https://git.example.com/team/source?version=1.2.0',
    'the selected version exposes its HTTP(S) source repository URL',
  );
  assert.equal(
    bindings.selectedVersionSourceMr.value.title,
    'feat: 完善已发布 Agent 的版本变更说明',
  );
  assert.equal(bindings.sourceMrHasLongDescription.value, true);
  bindings.selectedVersion.value = '1.1.0';
  assert.equal(
    bindings.selectedVersionReportUrl.value,
    '',
    'unsafe source repository protocols are not rendered as links',
  );
  bindings.selectedVersion.value = '1.3.0';
  assert.equal(
    bindings.selectedVersionSourceMr.value,
    null,
    'blank MR title and null description hide the whole source MR section',
  );
  bindings.selectedVersion.value = '1.0.0';
  assert.equal(
    bindings.selectedVersionReportUrl.value,
    'https://git.example.com/team/source?version=1.0.0',
    'repoUrl remains compatible when reportUrl is absent',
  );
  assert.equal(bindings.selectedVersionSourceMr.value.title, 'feat: 首次发布 Agent');

  bindings.selectedVersion.value = '1.2.0';
  bindings.view.value = 'detail';
  const originalSetup = AgentSkillAssetsPage.setup;
  try {
    AgentSkillAssetsPage.setup = () => bindings;
    const renderPage = () =>
      renderToString(
        createSSRApp(AgentSkillAssetsPage, {
          userId: '',
          userName: '',
          departmentTree: [],
          currentUserDepartmentPath: [],
          allowedDepartmentPaths: [],
          restrictToAllowedDepartments: false,
        }),
      );
    const collapsed = await renderPage();
    assert.match(collapsed, /来源仓/);
    assert.match(collapsed, /来源 MR/);
    assert.doesNotMatch(collapsed, /查看 MR ↗/);
    assert.match(collapsed, /feat: 完善已发布 Agent 的版本变更说明/);
    assert.match(collapsed, /asset-detail__source-mr-description/);
    assert.match(collapsed, /展开全部/);
    bindings.sourceMrDescriptionExpanded.value = true;
    const expanded = await renderPage();
    assert.match(expanded, /class="is-expanded asset-detail__source-mr-description"/);
    assert.match(expanded, /收起/);
  } finally {
    AgentSkillAssetsPage.setup = originalSetup;
  }
  console.log('PASS asset detail source repository and MR follow the selected version safely');
} finally {
  await server.close();
}
