import httpRequest from './request';
import {
  coerceDepartmentTreeFromUnknown,
  mapDepartmentTreeDtoToForest,
  type MarketDeptForestNode,
} from './marketDeptTreeFromApi';

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' ? (value as Record<string, unknown>) : {};
}

function readText(value: unknown): string {
  return typeof value === 'string' || typeof value === 'number' ? String(value).trim() : '';
}

/** 按当前用户与可选根编码读取 Harness 部门树。 */
export async function getHarnessDeptTree(
  userId: string,
  rootDeptCode = '',
): Promise<MarketDeptForestNode[]> {
  const normalizedUserId = readText(userId);
  if (!normalizedUserId) throw new Error('未获取到当前登录人工号');
  const normalizedRootCode = readText(rootDeptCode);
  const response: unknown = await httpRequest.harnessApi({
    url: '/dept-tree',
    method: 'GET',
    params: {
      userId: normalizedUserId,
      ...(normalizedRootCode ? { deptCode: normalizedRootCode } : {}),
    },
  });
  const responseRecord = asRecord(response);
  const meta = asRecord(responseRecord.meta);
  if (meta.success === false) {
    throw new Error(readText(meta.message) || '部门树加载失败');
  }
  const rootNode = responseRecord.data;
  if (!rootNode || typeof rootNode !== 'object' || Array.isArray(rootNode)) {
    throw new Error('部门树响应缺少有效的根节点');
  }
  return mapDepartmentTreeDtoToForest(coerceDepartmentTreeFromUnknown([rootNode]));
}

export const harnessDeptTreeService = {
  get: getHarnessDeptTree,
};
