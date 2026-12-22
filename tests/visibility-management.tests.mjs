import assert from 'node:assert/strict';
import { setImmediate } from 'node:timers/promises';
import { createPinia, setActivePinia } from 'pinia';
import { createSSRApp, h, nextTick } from 'vue';
import { renderToString } from '@vue/server-renderer';
import { createMemoryHistory, createRouter } from 'vue-router';
import { createServer } from 'vite';

process.env.VITE_SKILL_MARKET_TRANSPORT = 'http';
const previousWindow = globalThis.window;
const previousDocument = globalThis.document;
globalThis.window = {
  location: { href: 'http://localhost/' },
  localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
  addEventListener() {},
  removeEventListener() {},
  setInterval,
  clearInterval,
  setTimeout,
  clearTimeout,
  scrollY: 0,
};
globalThis.document = {
  currentScript: null,
  addEventListener() {},
  removeEventListener() {},
};

const server = await createServer({
  appType: 'custom',
  server: { middlewareMode: true, hmr: false },
});
const settle = async () => {
  await nextTick();
  await setImmediate();
  await nextTick();
};
let failures = 0;
let app;
async function test(name, run) {
  try {
    await run();
    console.log(`PASS ${name}`);
  } catch (error) {
    failures += 1;
    console.error(`FAIL ${name}`, error);
  } finally {
    app?.unmount();
    app = undefined;
    await settle();
  }
}

try {
  const { default: request } = await server.ssrLoadModule('/src/services/skillMarket/request.ts');
  const visibilityModule = await server.ssrLoadModule(
    '/src/services/skillMarket/visibilityService.ts',
  );
  const { visibilityService, isVisibilityNotAdminError } = visibilityModule;
  const { useSkillMarketStore } = await server.ssrLoadModule('/src/stores/skillMarketStore.ts');
  const { default: VisibilityPage } = await server.ssrLoadModule(
    '/src/views/skill/VisibilityManagementPage.vue',
  );
  const { default: HarnessPage } = await server.ssrLoadModule(
    '/src/views/HarnessManagementPage.vue',
  );
  const { skillBaseService } = await server.ssrLoadModule(
    '/src/services/skillMarket/skillBaseService.ts',
  );
  const { harnessDeptTreeService } = await server.ssrLoadModule(
    '/src/services/skillMarket/harnessDeptTreeService.ts',
  );
  let departmentTreeRequests = 0;
  harnessDeptTreeService.get = async () => {
    departmentTreeRequests += 1;
    return [
      {
        id: 'D1',
        deptCode: 'D1',
        name: '研发部',
        path: '研发部',
        levelNo: 1,
        children: [],
      },
    ];
  };

  async function mount(component, props = {}) {
    const pinia = createPinia();
    setActivePinia(pinia);
    const market = useSkillMarketStore(pinia);
    market.updateUserId('visibility-admin');
    market.updateDept([
      { deptId: 'D1', deptCode: 'D1', deptName: '研发部', deptLevel: 1, children: [] },
    ]);
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        { path: '/', name: 'harness-management', component: { render: () => h('div') } },
        {
          path: '/visibility',
          name: 'visibility-management',
          component: { render: () => h('div') },
        },
      ],
    });
    await router.push('/');
    await router.isReady();
    let state;
    const Host = {
      setup(_, context) {
        state = component.setup(props, context);
        return () => h('div');
      },
    };
    app = createSSRApp(Host);
    app.use(pinia);
    app.use(router);
    await renderToString(app);
    await settle();
    return { state, router };
  }

  await test('hidden query uses the login user, normalizes data and caches a defensive copy', async () => {
    const calls = [];
    request.harnessApi = async (config) => {
      calls.push(config);
      return {
        meta: { success: true },
        data: {
          deptCodes: ['D1', 'D1', ''],
          products: [
            { productCode: 'P1', productName: '产品一' },
            { productCode: 'P1', productName: '重复产品' },
          ],
        },
      };
    };
    visibilityService.clearCache();
    const result = await visibilityService.queryHidden(' w0001 ');
    assert.equal(calls[0].url, '/visibility/hidden');
    assert.equal(calls[0].method, 'GET');
    assert.deepEqual(calls[0].params, { userId: 'w0001' });
    assert.deepEqual(result, {
      deptCodes: ['D1'],
      products: [{ productCode: 'P1', productName: '重复产品' }],
    });
    result.deptCodes.push('D2');
    assert.deepEqual(visibilityService.getCachedHidden('w0001').deptCodes, ['D1']);
    assert.equal(visibilityService.getCachedHidden('w0002'), undefined);
  });

  await test('hide and unhide use incremental type-specific PUT contracts and invalidate the cache', async () => {
    const calls = [];
    visibilityService.clearCache();
    request.harnessApi = async () => ({
      meta: { success: true },
      data: {
        deptCodes: ['D0'],
        products: [{ productCode: 'P0', productName: '原有产品' }],
      },
    });
    await visibilityService.queryHidden('w0001');
    assert.ok(visibilityService.getCachedHidden('w0001'));

    request.harnessApi = async (config) => {
      calls.push(config);
      return { meta: { success: true }, data: null };
    };
    await visibilityService.hide('w0001', {
      deptCodes: ['D1', 'D1', ''],
      products: [{ productCode: 'P1', productName: '产品一' }],
    });
    assert.equal(calls.length, 2, 'departments and products must be sent in separate requests');
    for (const [index, targetType, targetCodes] of [
      [0, 'dept', ['D1']],
      [1, 'product', ['P1']],
    ]) {
      assert.equal(calls[index].url, '/visibility/hidden');
      assert.equal(calls[index].method, 'PUT');
      assert.deepEqual(calls[index].params, { userId: 'w0001' });
      assert.deepEqual(calls[index].data, { targetType, targetCodes, action: 'hide' });
      assert.equal(Object.hasOwn(calls[index].data, 'userId'), false);
    }
    assert.equal(visibilityService.getCachedHidden('w0001'), undefined);
    assert.equal(
      calls.some((config) => config.method === 'GET'),
      false,
      'incremental mutations must not read and replace the full blacklist',
    );

    await visibilityService.queryHidden('w0001');
    calls.length = 0;
    await visibilityService.unhide('w0001', {
      deptCodes: ['D0'],
      products: [{ productCode: 'P0' }],
    });
    assert.equal(calls.length, 2);
    assert.deepEqual(calls[0].data, {
      targetType: 'dept',
      targetCodes: ['D0'],
      action: 'unhide',
    });
    assert.deepEqual(calls[1].data, {
      targetType: 'product',
      targetCodes: ['P0'],
      action: 'unhide',
    });
    assert.equal(visibilityService.getCachedHidden('w0001'), undefined);

    request.harnessApi = async (config) => {
      calls.push(config);
      return null;
    };
    await visibilityService.hide('w0001', { deptCodes: ['D2'] });
    assert.equal(calls.length, 3, 'a 204-style empty success response must be accepted');
    await assert.rejects(() => visibilityService.hide('w0001', {}), /请选择/);
    assert.equal(calls.length, 3, 'empty mutations must not reach the server');
  });

  await test('403 VISIBILITY_NOT_ADMIN is recognized and clears the cached hidden response', async () => {
    visibilityService.clearCache();
    request.harnessApi = async () => ({
      meta: { success: true },
      data: { deptCodes: ['D1'], products: [] },
    });
    await visibilityService.queryHidden('w0001');
    const denied = {
      response: { status: 403, data: { code: 'VISIBILITY_NOT_ADMIN', message: 'denied' } },
    };
    request.harnessApi = async () => {
      throw denied;
    };
    await assert.rejects(() => visibilityService.queryHidden('w0001'));
    assert.equal(isVisibilityNotAdminError(denied), true);
    assert.equal(visibilityService.getCachedHidden('w0001'), undefined);
  });

  await test('management page uses probe data and refreshes after department hide and unhide', async () => {
    const writes = [];
    let queries = 0;
    visibilityService.getCachedHidden = () => undefined;
    visibilityService.clearCache = () => {};
    visibilityService.queryHidden = async () => {
      queries += 1;
      return {
        deptCodes: ['D1'],
        products: [{ productCode: 'P0', productName: '已隐藏产品' }],
      };
    };
    visibilityService.hide = async (userId, payload) =>
      writes.push({ action: 'hide', userId, payload });
    visibilityService.unhide = async (userId, payload) =>
      writes.push({ action: 'unhide', userId, payload });
    const tree = [
      {
        id: 'D1',
        deptCode: 'D1',
        name: '研发部',
        path: '研发部',
        levelNo: 1,
        children: [
          {
            id: 'D2',
            deptCode: 'D2',
            name: '平台组',
            path: '研发部/平台组',
            levelNo: 2,
            children: [],
          },
        ],
      },
    ];
    departmentTreeRequests = 0;
    harnessDeptTreeService.get = async () => {
      departmentTreeRequests += 1;
      return tree;
    };
    const { state } = await mount(VisibilityPage, {
      userId: 'visibility-admin',
      departmentTree: [{ ...tree[0], name: '门户研发部', children: [] }],
    });
    assert.equal(departmentTreeRequests, 1, 'mounting must query the backend department tree');
    assert.equal(state.departmentTree.value[0].name, '研发部');
    assert.equal(queries, 1);
    assert.deepEqual(state.hidden.value.deptCodes, ['D1']);
    assert.equal(state.hiddenDepartments.value[0].name, '研发部');
    state.selectedDeptCodes.value = ['D2'];
    await state.submitHide();
    assert.deepEqual(writes[0], {
      action: 'hide',
      userId: 'visibility-admin',
      payload: { deptCodes: ['D2'] },
    });
    assert.equal(queries, 2, 'a successful hide must refresh the GET list');
    assert.equal(departmentTreeRequests, 2, 'a successful hide must refresh the department tree');
    await state.unhideDepartment('D1');
    assert.deepEqual(writes[1], {
      action: 'unhide',
      userId: 'visibility-admin',
      payload: { deptCodes: ['D1'] },
    });
    assert.equal(queries, 3, 'a successful unhide must refresh the GET list');
    assert.equal(departmentTreeRequests, 3, 'a successful unhide must refresh the department tree');
  });

  await test('product selection loads the existing department product API and submits product identities', async () => {
    visibilityService.getCachedHidden = () => undefined;
    visibilityService.clearCache = () => {};
    visibilityService.queryHidden = async () => ({ deptCodes: [], products: [] });
    const productQueries = [];
    skillBaseService.queryHarnessDeptProducts = async (params) => {
      productQueries.push(params);
      return {
        meta: { success: true },
        data: [{ offeringId: 'P1', offeringName: '产品一' }],
      };
    };
    const writes = [];
    visibilityService.hide = async (_userId, payload) => writes.push(payload);
    const tree = [
      {
        id: 'D2',
        deptCode: 'D2',
        name: '平台组',
        path: '平台组',
        levelNo: 1,
        children: [],
      },
    ];
    departmentTreeRequests = 0;
    harnessDeptTreeService.get = async () => {
      departmentTreeRequests += 1;
      return tree;
    };
    const { state } = await mount(VisibilityPage, {
      userId: 'visibility-admin',
      departmentTree: tree,
    });
    state.hideType.value = 'products';
    await state.loadProducts();
    assert.deepEqual(productQueries, [{ deptCode: 'D2' }]);
    assert.deepEqual(state.products.value, [{ productCode: 'P1', productName: '产品一' }]);
    assert.deepEqual(state.selectedProductDeptPath.value, ['平台组']);
    state.selectedProductDeptPath.value = ['平台组'];
    assert.equal(state.selectedProductDeptCode.value, 'D2');
    state.selectedProductCodes.value = ['P1'];
    await state.submitHide();
    assert.deepEqual(writes, [{ products: [{ productCode: 'P1', productName: '产品一' }] }]);
    assert.equal(departmentTreeRequests, 2, 'product hides must also refresh the department tree');
  });

  await test('dept-tree failure falls back to the portal tree without affecting the hidden list', async () => {
    visibilityService.getCachedHidden = () => undefined;
    visibilityService.clearCache = () => {};
    visibilityService.queryHidden = async () => ({ deptCodes: ['D1'], products: [] });
    harnessDeptTreeService.get = async () => {
      throw new Error('dept-tree unavailable');
    };
    const portalTree = [
      {
        id: 'D1',
        deptCode: 'D1',
        name: '门户研发部',
        path: '门户研发部',
        levelNo: 1,
        children: [],
      },
    ];
    const { state } = await mount(VisibilityPage, {
      userId: 'visibility-admin',
      departmentTree: portalTree,
    });
    assert.equal(state.departmentTree.value[0].name, '门户研发部');
    assert.match(state.departmentTreeLoadError.value, /回退到门户注入部门树/);
    assert.match(state.departmentTreeLoadError.value, /dept-tree unavailable/);
    assert.deepEqual(state.hidden.value.deptCodes, ['D1']);
    assert.equal(state.permissionDenied.value, false);
  });

  await test('hidden department names survive backend pruning and an empty successful tree stays empty', async () => {
    visibilityService.getCachedHidden = () => undefined;
    visibilityService.clearCache = () => {};
    visibilityService.queryHidden = async () => ({ deptCodes: ['D1'], products: [] });
    harnessDeptTreeService.get = async () => [];
    const portalTree = [
      {
        id: 'D1',
        deptCode: 'D1',
        name: '云核心网产品数据开发部',
        path: '云核心网产品线/云核心网产品数据开发部',
        levelNo: 6,
        children: [],
      },
    ];
    const { state } = await mount(VisibilityPage, {
      userId: 'visibility-admin',
      departmentTree: portalTree,
    });
    assert.deepEqual(state.departmentTree.value, []);
    assert.equal(state.hiddenDepartments.value[0].name, '云核心网产品数据开发部');
    assert.equal(state.hiddenDepartments.value[0].code, 'D1');
    assert.equal(state.departmentTreeLoadError.value, '');
  });

  await test('a revoked permission replaces the page with the unified no-permission state', async () => {
    visibilityService.getCachedHidden = () => ({ deptCodes: ['stale'], products: [] });
    visibilityService.queryHidden = async () => {
      throw { response: { status: 403, data: { code: 'VISIBILITY_NOT_ADMIN' } } };
    };
    const { state } = await mount(VisibilityPage, { userId: 'visibility-admin' });
    assert.equal(state.permissionDenied.value, true);
    assert.deepEqual(state.hidden.value, { deptCodes: [], products: [] });
    assert.equal(state.pageError.value, '');
    assert.equal(state.canSubmit.value, false);
  });

  await test('Harness entry appears only after a successful probe and navigates to the new route', async () => {
    visibilityService.getCachedHidden = () => undefined;
    visibilityService.clearCache = () => {};
    visibilityService.queryHidden = async () => ({ deptCodes: [], products: [] });
    harnessDeptTreeService.get = async () => [
      {
        id: 'D1',
        deptCode: 'D1',
        name: '研发部',
        path: '研发部',
        levelNo: 1,
        children: [],
      },
    ];
    const allowed = await mount(HarnessPage);
    assert.equal(allowed.state.visibilityAdmin.value, true);
    allowed.state.openVisibilityManagement();
    await settle();
    assert.equal(allowed.router.currentRoute.value.name, 'visibility-management');
    app.unmount();
    app = undefined;

    visibilityService.queryHidden = async () => {
      throw { response: { status: 403, data: { code: 'VISIBILITY_NOT_ADMIN' } } };
    };
    const denied = await mount(HarnessPage);
    assert.equal(denied.state.visibilityAdmin.value, false);
    denied.state.openVisibilityManagement();
    await settle();
    assert.equal(denied.router.currentRoute.value.name, 'harness-management');
  });
} finally {
  app?.unmount();
  await server.close();
  if (previousWindow === undefined) delete globalThis.window;
  else globalThis.window = previousWindow;
  if (previousDocument === undefined) delete globalThis.document;
  else globalThis.document = previousDocument;
}
if (failures) process.exitCode = 1;
