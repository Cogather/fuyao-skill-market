import assert from 'node:assert/strict';
import { createServer } from 'vite';

process.env.VITE_SKILL_MARKET_TRANSPORT = 'http';
const server = await createServer({
  appType: 'custom',
  server: { middlewareMode: true, hmr: false },
});
let failures = 0;
async function test(name, run) {
  try {
    await run();
    console.log(`PASS ${name}`);
  } catch (error) {
    failures += 1;
    console.error(`FAIL ${name}`, error);
  }
}

try {
  const { default: request } = await server.ssrLoadModule('/src/services/skillMarket/request.ts');
  const { getHarnessDeptTree } = await server.ssrLoadModule(
    '/src/services/skillMarket/harnessDeptTreeService.ts',
  );

  await test('empty user id rejects without issuing a request', async () => {
    let calls = 0;
    request.harnessApi = async () => {
      calls += 1;
      return { meta: { success: true }, data: {} };
    };
    await assert.rejects(() => getHarnessDeptTree('  '), /工号/);
    assert.equal(calls, 0);
  });

  await test('single root data is wrapped, normalized and mapped with query defaults', async () => {
    const calls = [];
    request.harnessApi = async (config) => {
      calls.push(config);
      return {
        meta: { success: true },
        data: {
          deptCode: 'ROOT',
          deptName: '根部门',
          deptLevel: 1,
          children: [{ deptCode: 'CHILD', deptName: '子部门', deptLevel: 2, children: [] }],
        },
      };
    };
    const forest = await getHarnessDeptTree(' w0001 ', '  ');
    assert.equal(calls[0].url, '/dept-tree');
    assert.equal(calls[0].method, 'GET');
    assert.deepEqual(calls[0].params, { userId: 'w0001' });
    assert.equal(Object.hasOwn(calls[0].params, 'deptCode'), false);
    assert.equal(forest.length, 1);
    assert.equal(forest[0].name, '根部门');
    assert.equal(forest[0].deptCode, 'ROOT');
    assert.equal(forest[0].path, '根部门');
    assert.equal(forest[0].children[0].path, '根部门/子部门');
    assert.equal(forest[0].children[0].levelNo, 2);
  });

  await test('a nonblank root department code is included in the query', async () => {
    let config;
    request.harnessApi = async (requestConfig) => {
      config = requestConfig;
      return { meta: { success: true }, data: { deptName: '根部门' } };
    };
    await getHarnessDeptTree('w0001', ' 038598 ');
    assert.deepEqual(config.params, { userId: 'w0001', deptCode: '038598' });
  });

  await test('backend meta failure preserves the server message', async () => {
    request.harnessApi = async () => ({
      meta: { success: false, message: '无权读取部门树' },
      data: null,
    });
    await assert.rejects(() => getHarnessDeptTree('w0001'), /无权读取部门树/);
  });

  await test('non-object and array data are rejected instead of being mapped as roots', async () => {
    for (const data of [null, 'invalid', []]) {
      request.harnessApi = async () => ({ meta: { success: true }, data });
      await assert.rejects(() => getHarnessDeptTree('w0001'), /根节点/);
    }
  });
} finally {
  await server.close();
}
if (failures) process.exitCode = 1;
