import httpRequest from './request';

export const VISIBILITY_NOT_ADMIN = 'VISIBILITY_NOT_ADMIN';

export interface VisibilityProduct {
  productCode: string;
  productName: string;
}

export interface VisibilityHiddenData {
  deptCodes: string[];
  products: VisibilityProduct[];
}

export interface VisibilityMutationPayload {
  deptCodes?: string[];
  products?: VisibilityProduct[];
}

const transportIsHttp = import.meta.env.VITE_SKILL_MARKET_TRANSPORT === 'http';
const hiddenCache = new Map<string, VisibilityHiddenData>();
const mockHiddenByUser = new Map<string, VisibilityHiddenData>();

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' ? (value as Record<string, unknown>) : {};
}

function readText(value: unknown): string {
  return typeof value === 'string' || typeof value === 'number' ? String(value).trim() : '';
}

function cloneHidden(data: VisibilityHiddenData): VisibilityHiddenData {
  return {
    deptCodes: [...data.deptCodes],
    products: data.products.map((product) => ({ ...product })),
  };
}

function emptyHidden(): VisibilityHiddenData {
  return { deptCodes: [], products: [] };
}

/** 同时识别 Axios 异常与后端 envelope 中的 403 / VISIBILITY_NOT_ADMIN。 */
export function isVisibilityNotAdminError(error: unknown): boolean {
  let denied = false;
  let forbidden = false;
  const visited = new Set<unknown>();

  function visit(value: unknown, depth: number): void {
    if (typeof value === 'string') {
      if (value.includes(VISIBILITY_NOT_ADMIN)) denied = true;
      return;
    }
    if (!value || typeof value !== 'object' || depth > 5 || visited.has(value)) return;
    visited.add(value);
    const record = asRecord(value);
    const status = Number(record.status ?? record.statusCode ?? record.httpStatus);
    if (status === 403 || Number(record.code) === 403) forbidden = true;
    for (const key of ['code', 'errorCode', 'message', 'msg']) {
      if (readText(record[key]).includes(VISIBILITY_NOT_ADMIN)) denied = true;
    }
    visit(record.response, depth + 1);
    visit(record.data, depth + 1);
    visit(record.meta, depth + 1);
    visit(record.error, depth + 1);
  }

  visit(error, 0);
  // 可见性接口的 403 均按无权限处理，避免后端未回传错误码时残留入口。
  return denied || forbidden;
}

export function visibilityErrorMessage(error: unknown, fallback: string): string {
  if (isVisibilityNotAdminError(error)) return '无权限';
  if (error instanceof Error && error.message.trim()) return error.message;
  const record = asRecord(error);
  const response = asRecord(record.response);
  const data = asRecord(response.data ?? record.data);
  const meta = asRecord(data.meta ?? record.meta);
  return readText(meta.message ?? data.message ?? record.message) || fallback;
}

function assertVisibilitySuccess(response: unknown, fallback: string, allowEmpty = false): void {
  if (isVisibilityNotAdminError(response)) {
    throw new Error(VISIBILITY_NOT_ADMIN);
  }
  if (allowEmpty && (response === undefined || response === null || response === '')) return;
  if (!response || typeof response !== 'object') throw new Error(fallback);
  const record = asRecord(response);
  const meta = asRecord(record.meta);
  const code = Number(record.code ?? meta.code);
  if (
    meta.success === false ||
    record.success === false ||
    (Number.isFinite(code) && code >= 400)
  ) {
    throw new Error(readText(meta.message ?? record.message ?? record.msg) || fallback);
  }
}

export function normalizeVisibilityHidden(response: unknown): VisibilityHiddenData {
  assertVisibilitySuccess(response, '已隐藏列表加载失败');
  const envelope = asRecord(response);
  const data = asRecord(envelope.data ?? response);
  const deptCodes = Array.isArray(data.deptCodes)
    ? [...new Set(data.deptCodes.map(readText).filter(Boolean))]
    : [];
  const productMap = new Map<string, VisibilityProduct>();
  const products = Array.isArray(data.products) ? data.products : [];
  products.forEach((item) => {
    const record = asRecord(item);
    const productCode = readText(record.productCode ?? record.offeringId ?? record.code);
    const productName =
      readText(record.productName ?? record.offeringName ?? record.name) || productCode;
    if (productCode) productMap.set(productCode, { productCode, productName });
  });
  return { deptCodes, products: [...productMap.values()] };
}

function normalizeMutation(
  payload: VisibilityMutationPayload,
): Required<VisibilityMutationPayload> {
  const productMap = new Map<string, VisibilityProduct>();
  (payload.products ?? []).forEach((product) => {
    const productCode = readText(product.productCode);
    if (!productCode) return;
    productMap.set(productCode, {
      productCode,
      productName: readText(product.productName) || productCode,
    });
  });
  return {
    deptCodes: [...new Set((payload.deptCodes ?? []).map(readText).filter(Boolean))],
    products: [...productMap.values()],
  };
}

function mockHidden(userId: string): VisibilityHiddenData {
  const current = mockHiddenByUser.get(userId) ?? emptyHidden();
  mockHiddenByUser.set(userId, current);
  return current;
}

async function queryHidden(userId: string): Promise<VisibilityHiddenData> {
  const normalizedUserId = readText(userId);
  if (!normalizedUserId) throw new Error('未获取到当前登录人工号');

  try {
    const data = transportIsHttp
      ? normalizeVisibilityHidden(
          await httpRequest.harnessApi({
            url: '/visibility/hidden',
            method: 'GET',
            params: { userId: normalizedUserId },
          }),
        )
      : cloneHidden(mockHidden(normalizedUserId));
    hiddenCache.set(normalizedUserId, cloneHidden(data));
    return cloneHidden(data);
  } catch (error) {
    if (isVisibilityNotAdminError(error)) hiddenCache.delete(normalizedUserId);
    throw error;
  }
}

function getCachedHidden(userId: string): VisibilityHiddenData | undefined {
  const cached = hiddenCache.get(readText(userId));
  return cached ? cloneHidden(cached) : undefined;
}

function clearCache(userId?: string): void {
  const normalizedUserId = readText(userId);
  if (normalizedUserId) hiddenCache.delete(normalizedUserId);
  else hiddenCache.clear();
}

async function mutate(
  action: 'hide' | 'unhide',
  userId: string,
  payload: VisibilityMutationPayload,
): Promise<void> {
  const normalizedUserId = readText(userId);
  if (!normalizedUserId) throw new Error('未获取到当前登录人工号');
  const body = normalizeMutation(payload);
  if (!body.deptCodes.length && !body.products.length) throw new Error('请选择要操作的内容');

  try {
    if (transportIsHttp) {
      const current = getCachedHidden(normalizedUserId) ?? (await queryHidden(normalizedUserId));
      let nextDeptCodes: string[];
      let nextProducts: VisibilityProduct[];
      if (action === 'hide') {
        nextDeptCodes = [...new Set([...current.deptCodes, ...body.deptCodes])];
        const productMap = new Map(
          current.products.map((product) => [product.productCode, product]),
        );
        body.products.forEach((product) => productMap.set(product.productCode, product));
        nextProducts = [...productMap.values()];
      } else {
        const removedDepartments = new Set(body.deptCodes);
        const removedProducts = new Set(body.products.map((product) => product.productCode));
        nextDeptCodes = current.deptCodes.filter((code) => !removedDepartments.has(code));
        nextProducts = current.products.filter(
          (product) => !removedProducts.has(product.productCode),
        );
      }
      assertVisibilitySuccess(
        await httpRequest.harnessApi({
          url: '/visibility/hidden',
          method: 'PUT',
          data: {
            userId: normalizedUserId,
            deptCodes: nextDeptCodes,
            products: nextProducts,
          },
        }),
        action === 'hide' ? '隐藏失败' : '取消隐藏失败',
        true,
      );
      hiddenCache.set(normalizedUserId, {
        deptCodes: [...nextDeptCodes],
        products: nextProducts.map((product) => ({ ...product })),
      });
      return;
    }

    const current = mockHidden(normalizedUserId);
    if (action === 'hide') {
      current.deptCodes = [...new Set([...current.deptCodes, ...body.deptCodes])];
      const products = new Map(current.products.map((product) => [product.productCode, product]));
      body.products.forEach((product) => products.set(product.productCode, product));
      current.products = [...products.values()];
    } else {
      const removedDepartments = new Set(body.deptCodes);
      const removedProducts = new Set(body.products.map((product) => product.productCode));
      current.deptCodes = current.deptCodes.filter((code) => !removedDepartments.has(code));
      current.products = current.products.filter(
        (product) => !removedProducts.has(product.productCode),
      );
    }
  } catch (error) {
    if (isVisibilityNotAdminError(error)) hiddenCache.delete(normalizedUserId);
    throw error;
  }
}

export const visibilityService = {
  queryHidden,
  getCachedHidden,
  clearCache,
  hide: (userId: string, payload: VisibilityMutationPayload) => mutate('hide', userId, payload),
  unhide: (userId: string, payload: VisibilityMutationPayload) => mutate('unhide', userId, payload),
};
