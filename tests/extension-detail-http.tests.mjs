import assert from 'node:assert/strict';
import test from 'node:test';
import { createServer } from 'vite';

process.env.VITE_SKILL_MARKET_TRANSPORT = 'http';
const server = await createServer({
  appType: 'custom',
  server: { middlewareMode: true, hmr: false },
});
const success = (data) => ({ meta: { success: true, message: 'OK' }, data });
const scope = {
  dimType: '产品级',
  dimCode: '30222',
  dimName: 'Udm产品部',
  productId: '30222',
  departmentPath: ['Udm产品部'],
};
const emptyScene = {
  id: 'scene-1',
  productId: '30222',
  primary: '应用开发',
  name: 'mml代码开发',
  publishable: false,
  extension: { name: '', description: '' },
  capabilities: { skill: [], command: [], agent: [] },
  releases: [],
  publishing: null,
};
const detailData = {
  sceneExtensionCode: 'scene-code-001',
  extensionName: 'legacy-scene-code',
  layoutMode: 'testagent',
  hasBypass: true,
  bypassEntries: [{ path: ' docs/config.json ', size: 24 }],
  firstScene: '应用开发',
  secondScene: 'mml代码开发',
  readyStatus: '已就绪',
  publishedExtension: {
    extensionName: 'udm-mml-e2e-extension',
    version: '1.0.0',
    description: '详情接口返回的扩展说明',
    releaseNote: '上一版本的发布说明',
    publishStatus: '发布成功',
  },
  components: {
    commands: [{ name: '/udm-e2e-command', version: '1.0.0', uploadedAt: '2026-08-01 10:00:00' }],
    skills: [],
    agents: [{ name: 'udm-coding-agent', version: '2.0.0', uploadedAt: '2026-08-02 11:00:00' }],
  },
};

try {
  const { default: request } = await server.ssrLoadModule('/src/services/skillMarket/request.ts');
  const { skillBaseService } = await server.ssrLoadModule(
    '/src/services/skillMarket/skillBaseService.ts',
  );
  const { harnessWorkflowService } = await server.ssrLoadModule(
    '/src/services/skillMarket/businessScenarioDesignService.ts',
  );
  const { queryHttpExtensionDetail } = await server.ssrLoadModule(
    '/src/services/skillMarket/extensionPublishHttp.ts',
  );
  await test('detail metadata uses top-level scene code separately from published package name', async () => {
    request.harnessApi = async () => success(detailData);
    const result = await queryHttpExtensionDetail('user-001', scope, {
      extensionName: 'scene-code-001',
      firstScene: emptyScene.primary,
      secondScene: emptyScene.name,
    });
    assert.equal(result.sceneExtensionCode, 'scene-code-001');
    assert.equal(result.extension.name, 'udm-mml-e2e-extension');
    assert.equal(result.layoutMode, 'testagent');
    assert.equal(result.releases[0].releaseNote, '上一版本的发布说明');
    assert.equal(result.hasBypass, true);
    assert.deepEqual(result.bypassEntries, [{ path: ' docs/config.json ', size: 24 }]);
    for (const [metadata, expectedCode] of [
      [{ extensionName: 'legacy-scene-code' }, 'legacy-scene-code'],
      [{}, null],
      [{ layoutMode: 'future-layout', hasBypass: 'false' }, null],
    ]) {
      const { sceneExtensionCode, extensionName, layoutMode, hasBypass, bypassEntries, ...base } =
        detailData;
      request.harnessApi = async () => success({ ...base, ...metadata });
      const normalized = await queryHttpExtensionDetail('user-001', scope, {
        extensionName: 'scene-code-001',
        firstScene: emptyScene.primary,
        secondScene: emptyScene.name,
      });
      assert.equal(normalized.sceneExtensionCode, expectedCode);
      assert.equal(normalized.layoutMode, 'standard');
      assert.equal(normalized.hasBypass, false);
      assert.deepEqual(normalized.bypassEntries, []);
      assert.equal(normalized.extension.name, 'udm-mml-e2e-extension');
    }
  });
  await test('release note generation uses the real GET contract and validates the envelope', async () => {
    const { generateHttpExtensionReleaseNote } = await server.ssrLoadModule(
      '/src/services/skillMarket/extensionPublishHttp.ts',
    );
    let generateRequest;
    request.harnessApi = async (config) => {
      generateRequest = config;
      return success({ releaseNote: '根据组件差异生成的发布说明' });
    };
    const result = await generateHttpExtensionReleaseNote('user-001', 'udm-package');
    assert.equal(result, '根据组件差异生成的发布说明');
    assert.deepEqual(generateRequest, {
      url: '/extensions/release-note/generate',
      method: 'GET',
      params: { userId: 'user-001', extensionName: 'udm-package' },
    });
    request.harnessApi = async () => ({
      meta: { success: false, message: '暂无可生成的变更' },
      data: null,
    });
    await assert.rejects(
      () => generateHttpExtensionReleaseNote('user-001', 'udm-package'),
      /暂无可生成的变更/,
    );
  });

  await test('publication forwards bypass choices to the real save request without layout metadata', async () => {
    const { publishHttpExtension } = await server.ssrLoadModule(
      '/src/services/skillMarket/extensionPublishHttp.ts',
    );
    const saves = [];
    request.harnessApi = async (config) => {
      saves.push(config);
      return success('release-id');
    };
    for (const [hasBypass, choice, expected] of [
      [true, false, false],
      [true, true, true],
      [false, undefined, true],
    ]) {
      await publishHttpExtension({
        userId: 'parent-user',
        operatorName: 'Parent User',
        scope: { ...scope, dimName: 'udm' },
        scene: {
          ...emptyScene,
          hasBypass,
          layoutMode: 'testagent',
          bypassEntries: hasBypass ? [{ path: 'docs/config.json', size: 24 }] : [],
        },
        extensionName: 'udm-package',
        description: 'Package description',
        channel: 'beta',
        organization: { id: 'org-1', name: 'Organization', deptId: '', deptName: '' },
        ...(choice === undefined ? {} : { inheritBypass: choice }),
      });
      assert.deepEqual(saves.pop(), {
        url: '/extensions',
        method: 'POST',
        params: {
          userId: 'parent-user',
          operatorName: 'Parent User',
          dimType: '产品级',
          dimCode: '30222',
          dimName: 'udm',
        },
        data: {
          extensionName: 'udm-package',
          description: 'Package description',
          releaseType: 'beta',
          inheritBypass: expected,
          firstScene: '应用开发',
          secondScene: 'mml代码开发',
          targetOrgCode: 'org-1',
          targetOrgName: 'Organization',
          agents: [],
          skills: [],
          commands: [],
        },
      });
    }
  });
  await test('both save services use POST save and default inheritBypass without layout', async () => {
    const saves = [];
    request.harnessApi = async (config) => {
      saves.push(config);
      return success('id');
    };
    const params = {
      userId: 'parent-user',
      operatorName: 'Parent User',
      dimType: scope.dimType,
      dimCode: scope.dimCode,
      dimName: scope.dimName,
    };
    const body = {
      extensionName: 'udm-package',
      description: 'Description',
      firstScene: emptyScene.primary,
      secondScene: emptyScene.name,
      targetOrgCode: 'org-1',
      targetOrgName: 'Org',
      agents: [],
      commands: [],
      skills: [],
      releaseType: 'beta',
    };
    for (const inheritBypass of [undefined, false, true]) {
      const input = { ...body, ...(inheritBypass === undefined ? {} : { inheritBypass }) };
      await skillBaseService.saveExtension(params, input);
      await harnessWorkflowService.saveExtension(input, params);
      for (const config of saves.splice(0)) {
        assert.deepEqual(config, {
          url: '/extensions',
          method: 'POST',
          params,
          data: { ...body, inheritBypass: inheritBypass ?? true },
        });
      }
    }
  });
  await test('detail POST lookup, readiness, release summary and selected-channel publication contracts', async () => {
    const calls = [];
    let detailResponse = success(detailData);
    request.harnessApi = async (config) => {
      calls.push(config);
      assert.equal(config.url, '/extensions/detail');
      return detailResponse;
    };
    let bindingCalls = 0;
    let historyCalls = 0;
    skillBaseService.queryPublishedHistoryList = async () => {
      historyCalls += 1;
      return success([]);
    };
    skillBaseService.querySceneAndBindingPlanningItems = async () => {
      bindingCalls += 1;
      return success([
        {
          firstScene: '应用开发',
          secondScenes: [
            {
              ...detailData,
              readyStatus: '不完备',
              components: { commands: [], skills: [], agents: [] },
            },
          ],
        },
      ]);
    };
    const { queryHttpExtensionBindings, publishHttpExtension } = await server.ssrLoadModule(
      '/src/services/skillMarket/extensionPublishHttp.ts',
    );
    const namedScene = {
      ...emptyScene,
      sceneExtensionCode: 'scene-code-001',
      extension: { name: 'udm-mml-e2e-extension', description: '' },
    };
    const detail = await queryHttpExtensionBindings(' user-001 ', scope, namedScene);
    assert.equal(calls.length, 1, 'known Extension names must load the single-detail endpoint');
    assert.deepEqual(calls[0], {
      url: '/extensions/detail',
      method: 'POST',
      params: { userId: 'user-001' },
      data: {
        dimType: '产品级',
        dimCode: '30222',
        dimName: 'Udm产品部',
        extensionName: 'scene-code-001',
        firstScene: '应用开发',
        secondScene: 'mml代码开发',
      },
    });
    assert.equal(bindingCalls, 0, 'known names do not reload the entire binding tree');
    assert.equal(detail.extension.name, 'udm-mml-e2e-extension');
    assert.equal(detail.extension.description, '详情接口返回的扩展说明');
    assert.equal(
      detail.extension.version,
      '1.0.0',
      'retain the published version from single detail',
    );
    assert.equal(detail.publishable, true);
    assert.equal(detail.capabilities.agent[0].version, '2.0.0');
    assert.equal(detail.capabilities.agent[0].publishDate, '2026-08-02');
    assert.equal(detail.capabilities.command[0].publishDate, '2026-08-01');
    assert.equal(
      detail.releases[0].version,
      '1.0.0',
      'detail summary exposes its published version without history rows',
    );
    assert.equal(detail.releases[0].status, '成功');

    for (const publishChecks of [
      {
        beta: {
          canPublish: false,
          message: '当前配置与已发布版本 v1.0.0 完全一致，无需重新发布',
        },
        product: { canPublish: true, message: '  清单完备，可发布  ' },
      },
      {
        beta: { canPublish: true, message: '' },
        product: { canPublish: false, message: '' },
      },
      undefined,
    ]) {
      detailResponse = success({ ...detailData, publishChecks });
      const checked = await queryHttpExtensionBindings('user-001', scope, namedScene);
      assert.deepEqual(
        checked.publishChecks,
        publishChecks,
        'retain each channel check and its exact message',
      );
      assert.equal(checked.publishable, true, 'publishChecks do not change scene readiness');
    }
    detailResponse = success(detailData);

    calls.length = 0;
    historyCalls = 0;
    const discovered = await queryHttpExtensionBindings('user-001', scope, {
      ...emptyScene,
      sceneExtensionCode: 'scene-code-001',
    });
    assert.equal(bindingCalls, 0);
    assert.equal(calls.length, 1, 'scene names directly load single detail without bulk discovery');
    assert.equal(historyCalls, 0, 'publish preparation must never request release history');
    assert.deepEqual(calls[0].params, {
      userId: 'user-001',
    });
    assert.deepEqual(calls[0].data, {
      dimType: scope.dimType,
      dimCode: scope.dimCode,
      dimName: scope.dimName,
      extensionName: 'scene-code-001',
      firstScene: emptyScene.primary,
      secondScene: emptyScene.name,
    });
    assert.equal(discovered.capabilities.agent[0].name, 'udm-coding-agent');

    skillBaseService.queryPublishedHistoryList = async () => {
      assert.fail('history service is unavailable and must not affect publication');
    };
    const withoutHistory = await queryHttpExtensionBindings('user-001', scope, namedScene);
    assert.equal(withoutHistory.publishing, null);
    assert.equal(withoutHistory.releases.length, 1);
    assert.equal(withoutHistory.releases[0].version, '1.0.0');
    assert.equal(withoutHistory.releases[0].status, '成功');
    detailResponse = success({
      ...detailData,
      publishedExtension: {
        ...detailData.publishedExtension,
        publishStatus: '发布中',
      },
    });
    const publishing = await queryHttpExtensionBindings('user-001', scope, namedScene);
    assert.equal(
      publishing.publishing.version,
      '1.0.0',
      'publication in progress comes from detail summary',
    );
    assert.deepEqual(publishing.releases, []);

    detailResponse = success({ ...detailData, readyStatus: '不完备', publishedExtension: null });
    const incomplete = await queryHttpExtensionBindings('user-001', scope, namedScene);
    assert.equal(incomplete.publishable, false, 'readyStatus overrides otherwise ready components');
    assert.equal(incomplete.extension.name, 'udm-mml-e2e-extension');
    assert.equal(incomplete.releases.length, 0);

    detailResponse = { meta: { success: false, message: 'SCENE_NOT_FOUND' }, data: null };
    await assert.rejects(
      queryHttpExtensionBindings('user-001', scope, namedScene),
      /SCENE_NOT_FOUND/,
    );

    calls.length = 0;
    detailResponse = success({ ...detailData, publishedExtension: null });
    const unpublishedScene = { ...emptyScene, sceneExtensionCode: 'scene-code-001' };
    const unpublished = await queryHttpExtensionBindings('user-001', scope, unpublishedScene);
    assert.equal(calls.length, 1, 'unpublished scenes also load POST detail by Extension name');
    assert.equal(unpublished.capabilities.agent[0].name, 'udm-coding-agent');
    detailResponse = success({ ...detailData, readyStatus: '未配置', publishedExtension: null });
    const unconfigured = await queryHttpExtensionBindings('user-001', scope, unpublishedScene);
    assert.equal(unconfigured.publishable, false, '未配置 must block publication');

    let publishRequest;
    skillBaseService.saveExtension = async (params, body) => {
      publishRequest = { params, body };
      return success('extension-id');
    };
    await publishHttpExtension({
      userId: 'user-001',
      operatorName: '发布人',
      scope: { ...scope, dimName: 'udm' },
      scene: unpublished,
      extensionName: 'udm-mml-e2e-extension',
      description: '旧发布说明',
      channel: 'beta',
      organization: { id: 'org-1', name: '组织一', deptId: '', deptName: '' },
    });
    assert.deepEqual(publishRequest.params, {
      userId: 'user-001',
      operatorName: '发布人',
      dimType: '产品级',
      dimCode: '30222',
      dimName: 'udm',
    });
    assert.deepEqual(
      publishRequest.body,
      {
        extensionName: 'udm-mml-e2e-extension',
        description: '旧发布说明',
        releaseType: 'beta',
        inheritBypass: true,
        firstScene: '应用开发',
        secondScene: 'mml代码开发',
        targetOrgCode: 'org-1',
        targetOrgName: '组织一',
        agents: [{ name: 'udm-coding-agent', version: '2.0.0' }],
        skills: [],
        commands: [{ name: '/udm-e2e-command', version: '1.0.0' }],
      },
      'publishing keeps the existing API payload, including extensionName',
    );
    const publishChecks = {
      beta: {
        canPublish: false,
        message: '当前配置与已发布版本 v1.0.0 完全一致，无需重新发布',
      },
      product: { canPublish: true, message: '清单完备，可发布' },
    };
    publishRequest = undefined;
    await assert.rejects(
      publishHttpExtension({
        userId: 'user-001',
        operatorName: '发布人',
        scope: { ...scope, dimName: 'udm' },
        scene: { ...unpublished, publishChecks },
        extensionName: 'udm-mml-e2e-extension',
        description: '扩展说明',
        channel: 'beta',
        organization: { id: 'org-1', name: '组织一', deptId: '', deptName: '' },
      }),
      { message: publishChecks.beta.message },
    );
    assert.equal(publishRequest, undefined, 'a failed beta check must not submit a beta release');
    await publishHttpExtension({
      userId: 'user-001',
      operatorName: '发布人',
      scope: { ...scope, dimName: 'udm' },
      scene: { ...unpublished, publishChecks },
      extensionName: 'udm-mml-e2e-extension',
      description: '扩展说明',
      channel: 'product',
      inheritBypass: false,
      organization: { id: 'org-1', name: '组织一', deptId: '', deptName: '' },
    });
    assert.equal(
      publishRequest.body.releaseType,
      'product',
      'a publishable product check allows a product release',
    );
    assert.equal(
      publishRequest.body.inheritBypass,
      false,
      'explicit bypass opt-out survives publication',
    );
    assert.equal(Object.hasOwn(publishRequest.body, 'layout'), false);
    assert.equal(Object.hasOwn(publishRequest.body, 'layoutMode'), false);
    console.log('PASS publishChecks are preserved by channel and block only the selected channel');
    console.log(
      'PASS Extension detail request/mapping, scene-name lookup, readiness, error handling, and legacy publishing',
    );
  });
} finally {
  await server.close();
}
