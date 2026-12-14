import assert from 'node:assert/strict';
import { createServer } from 'vite';

process.env.VITE_SKILL_MARKET_TRANSPORT = 'http';
const server = await createServer({
  appType: 'custom',
  server: { middlewareMode: true, hmr: false },
});
const ok = (data) => ({ meta: { success: true, message: 'OK' }, data });
const item = { assetType: 'SKILL', assetName: '日志分析', assetVersion: 'v01.2.0' };
const query = { userId: 'work-123', deptCode: '031562', assetType: 'SKILL' };
const input = { targetOrgId: 'ORG001', userId: 'work-123', userName: '张三', items: [item] };
const calls = [];

try {
  const { default: request } = await server.ssrLoadModule('/src/services/skillMarket/request.ts');
  const { batchAssetPublishService: service } = await server.ssrLoadModule(
    '/src/services/skillMarket/batchAssetPublishService.ts',
  );
  let response;
  const handle = async (config) => {
    calls.push(config);
    return response;
  };
  request.api = handle;
  request.harnessApi = handle;

  await assert.rejects(service.queryOptions(query), /HTTP 模式暂不支持批量发布/);
  await assert.rejects(service.submit(input), /HTTP 模式暂不支持批量发布/);
  assert.equal(calls.length, 0);

  response = ok({
    records: [
      {
        ...item,
        id: 'task/1',
        publishStatus: '发布失败',
        operatorId: 'work-123',
        errorMessage: '签名失败',
      },
    ],
  });
  assert.equal((await service.queryProgress('batch/1', 'work-123'))[0].errorMessage, '签名失败');
  assert.deepEqual(calls.at(-1), {
    url: '/assets/publish/history',
    method: 'post',
    data: { batchId: 'batch/1', operatorId: 'work-123', pageNum: 1, pageSize: 10 },
  });

  response = ok(null);
  await service.retry('task/1', 'work-123');
  assert.deepEqual(calls.at(-1), {
    url: '/assets/publish/task%2F1/retry',
    method: 'post',
    params: { userId: 'work-123' },
  });
  console.log('PASS HTTP batch publishing disabled, progress and retry contracts');
} finally {
  await server.close();
}
