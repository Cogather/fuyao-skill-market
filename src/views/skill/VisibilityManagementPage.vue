<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import { useRouter } from 'vue-router';
import MarketDeptCascader from '../../components/skill/MarketDeptCascader.vue';
import VisibilityDepartmentTree from '../../components/skill/VisibilityDepartmentTree.vue';
import { useSkillMarketStore } from '../../stores/skillMarketStore';
import { useProfileStore } from '../../stores/userStore';
import {
  coerceDepartmentTreeFromUnknown,
  getDepartmentNodeCode,
  mapDepartmentTreeDtoToForest,
  type MarketDeptForestNode,
} from '../../services/skillMarket/marketDeptTreeFromApi';
import { getMockMarketDepartmentsTree } from '../../services/skillMarket/mock/marketDepartmentsTreeDefault';
import { harnessDeptTreeService } from '../../services/skillMarket/harnessDeptTreeService';
import { getProductPlanning } from '../../services/skillMarket/skillPlanningService';
import {
  isVisibilityNotAdminError,
  visibilityErrorMessage,
  visibilityService,
  type VisibilityHiddenData,
  type VisibilityMutationPayload,
  type VisibilityProduct,
} from '../../services/skillMarket/visibilityService';

const props = withDefaults(
  defineProps<{
    userId?: string;
    departmentTree?: MarketDeptForestNode[];
  }>(),
  { userId: '', departmentTree: undefined },
);

const router = useRouter();
const marketStore = useSkillMarketStore();
const profileStore = useProfileStore();
const transportIsHttp = import.meta.env.VITE_SKILL_MARKET_TRANSPORT === 'http';
const currentUserId = computed(
  () =>
    props.userId.trim() ||
    String(marketStore.userId ?? '').trim() ||
    String(profileStore.userInfo.w3Id ?? '').trim() ||
    (transportIsHttp ? '' : 'w30000001'),
);
const backendDepartmentTree = ref<MarketDeptForestNode[]>([]);
const backendDepartmentTreeReady = ref(false);
const departmentTreeLoadError = ref('');
let departmentTreeSequence = 0;
const fallbackDepartmentTree = computed<MarketDeptForestNode[]>(() => {
  if (props.departmentTree?.length) return props.departmentTree;
  const source = transportIsHttp ? marketStore.departmentList : getMockMarketDepartmentsTree();
  return mapDepartmentTreeDtoToForest(coerceDepartmentTreeFromUnknown(source));
});
const departmentTree = computed<MarketDeptForestNode[]>(() =>
  transportIsHttp && backendDepartmentTreeReady.value
    ? backendDepartmentTree.value
    : fallbackDepartmentTree.value,
);
const DEPARTMENT_MAX_LEVEL = Number.POSITIVE_INFINITY;

type DepartmentOption = {
  code: string;
  name: string;
  path: string[];
  leaf: boolean;
};

function flattenDepartments(
  nodes: MarketDeptForestNode[],
  parentPath: string[] = [],
): DepartmentOption[] {
  return nodes.flatMap((node) => {
    const name = node.name.trim();
    if (!name) return [];
    const path = [...parentPath, name];
    const current: DepartmentOption = {
      code: getDepartmentNodeCode(node),
      name,
      path,
      leaf: node.children.length === 0,
    };
    return [current, ...flattenDepartments(node.children, path)];
  });
}

const departmentOptions = computed(() => flattenDepartments(departmentTree.value));
const productDepartmentOptions = computed(() => {
  const leaves = departmentOptions.value.filter((option) => option.leaf && option.code);
  return leaves.length ? leaves : departmentOptions.value.filter((option) => option.code);
});
const fallbackDepartmentOptions = computed(() => flattenDepartments(fallbackDepartmentTree.value));
const departmentNameByCode = computed(() => {
  const names = new Map(
    fallbackDepartmentOptions.value.map((option) => [option.code, option.name]),
  );
  departmentOptions.value.forEach((option) => names.set(option.code, option.name));
  return names;
});
const departmentKeyword = ref('');
const visibleDepartmentTree = computed(() => {
  const keyword = departmentKeyword.value.trim().toLocaleLowerCase();
  if (!keyword) return departmentTree.value;
  const filterNodes = (nodes: MarketDeptForestNode[]): MarketDeptForestNode[] =>
    nodes.flatMap((node) => {
      const children = filterNodes(node.children);
      const matches = [node.name, node.path, getDepartmentNodeCode(node)].some((text) =>
        text.toLocaleLowerCase().includes(keyword),
      );
      return matches || children.length ? [{ ...node, children }] : [];
    });
  return filterNodes(departmentTree.value);
});

const emptyHidden = (): VisibilityHiddenData => ({ deptCodes: [], products: [] });
const hidden = ref<VisibilityHiddenData>(emptyHidden());
const hiddenDepartments = computed(() =>
  hidden.value.deptCodes.map((code) => ({
    code,
    name: departmentNameByCode.value.get(code) || code,
  })),
);
const hiddenCount = computed(() => hidden.value.deptCodes.length + hidden.value.products.length);
const loading = ref(false);
const pageError = ref('');
const permissionDenied = ref(false);
const saving = ref(false);
const operatingKey = ref('');
const toast = ref('');
let toastTimer: ReturnType<typeof setTimeout> | undefined;
let hiddenRequestSequence = 0;
let productRequestSequence = 0;

const hideType = ref<'departments' | 'products'>('departments');
const selectedDeptCodes = ref<string[]>([]);
const selectedProductDeptCode = ref('');
const selectedProductDeptPath = computed<string[]>({
  get: () =>
    departmentOptions.value.find((option) => option.code === selectedProductDeptCode.value)?.path ??
    [],
  set: (path) => {
    selectedProductDeptCode.value =
      departmentOptions.value.find(
        (option) =>
          option.path.length === path.length &&
          option.path.every((segment, index) => segment === path[index]),
      )?.code ?? '';
  },
});
const products = ref<VisibilityProduct[]>([]);
const selectedProductCodes = ref<string[]>([]);
const productsLoading = ref(false);
const productsError = ref('');
const selectedProducts = computed(() =>
  products.value.filter((product) => selectedProductCodes.value.includes(product.productCode)),
);
const mutating = computed(() => saving.value || Boolean(operatingKey.value));
const canSubmit = computed(
  () =>
    Boolean(currentUserId.value) &&
    !permissionDenied.value &&
    !mutating.value &&
    (hideType.value === 'departments'
      ? selectedDeptCodes.value.length > 0
      : selectedProducts.value.length > 0),
);

function showToast(message: string): void {
  toast.value = message;
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toast.value = '';
  }, 3000);
}

function handleVisibilityError(error: unknown, fallback: string): boolean {
  if (isVisibilityNotAdminError(error)) {
    permissionDenied.value = true;
    pageError.value = '';
    hidden.value = emptyHidden();
    selectedDeptCodes.value = [];
    selectedProductCodes.value = [];
    visibilityService.clearCache(currentUserId.value);
    return true;
  }
  pageError.value = visibilityErrorMessage(error, fallback);
  return false;
}

async function refreshHidden(): Promise<void> {
  const userId = currentUserId.value;
  const sequence = ++hiddenRequestSequence;
  pageError.value = '';
  if (!userId) {
    hidden.value = emptyHidden();
    loading.value = false;
    pageError.value = '未获取到当前登录人工号，请重新登录';
    return;
  }
  loading.value = true;
  try {
    const data = await visibilityService.queryHidden(userId);
    if (sequence !== hiddenRequestSequence || userId !== currentUserId.value) return;
    hidden.value = data;
    permissionDenied.value = false;
  } catch (error) {
    if (sequence === hiddenRequestSequence && userId === currentUserId.value) {
      handleVisibilityError(error, '已隐藏列表加载失败');
    }
  } finally {
    if (sequence === hiddenRequestSequence) loading.value = false;
  }
}

async function loadDepartmentTree(): Promise<void> {
  const userId = currentUserId.value;
  const sequence = ++departmentTreeSequence;
  backendDepartmentTreeReady.value = false;
  backendDepartmentTree.value = [];
  departmentTreeLoadError.value = '';
  if (!transportIsHttp) return;
  if (!userId) {
    departmentTreeLoadError.value = '未获取到当前登录人工号，已回退到门户注入部门树';
    return;
  }
  try {
    const tree = await harnessDeptTreeService.get(userId);
    if (sequence !== departmentTreeSequence || userId !== currentUserId.value) return;
    backendDepartmentTree.value = tree;
    backendDepartmentTreeReady.value = true;
  } catch (error) {
    if (sequence !== departmentTreeSequence || userId !== currentUserId.value) return;
    const reason = visibilityErrorMessage(error, '部门树接口加载失败');
    departmentTreeLoadError.value = `部门树接口加载失败，已回退到门户注入部门树（${reason}）`;
  }
}

async function loadProducts(): Promise<void> {
  const userId = currentUserId.value;
  const deptCode = selectedProductDeptCode.value;
  const sequence = ++productRequestSequence;
  productsError.value = '';
  if (!userId || !deptCode || hideType.value !== 'products' || permissionDenied.value) {
    products.value = [];
    selectedProductCodes.value = [];
    productsLoading.value = false;
    return;
  }
  productsLoading.value = true;
  try {
    const options = await getProductPlanning('', '', deptCode);
    if (sequence !== productRequestSequence || deptCode !== selectedProductDeptCode.value) return;
    products.value = options.flatMap((option) =>
      option.offeringId
        ? [{ productCode: option.offeringId, productName: option.offeringName }]
        : [],
    );
    selectedProductCodes.value = [];
  } catch (error) {
    if (sequence !== productRequestSequence) return;
    products.value = [];
    selectedProductCodes.value = [];
    if (!handleVisibilityError(error, '产品列表加载失败')) {
      pageError.value = '';
      productsError.value = visibilityErrorMessage(error, '产品列表加载失败');
    }
  } finally {
    if (sequence === productRequestSequence) productsLoading.value = false;
  }
}

function toggleDepartment(code: string, checked: boolean): void {
  if (!code) return;
  selectedDeptCodes.value = checked
    ? [...new Set([...selectedDeptCodes.value, code])]
    : selectedDeptCodes.value.filter((item) => item !== code);
}

async function submitHide(): Promise<void> {
  if (!canSubmit.value) return;
  saving.value = true;
  pageError.value = '';
  const submittedType = hideType.value;
  const payload: VisibilityMutationPayload =
    submittedType === 'departments'
      ? { deptCodes: [...selectedDeptCodes.value] }
      : { products: selectedProducts.value.map((product) => ({ ...product })) };
  try {
    await visibilityService.hide(currentUserId.value, payload);
    if (submittedType === 'departments') selectedDeptCodes.value = [];
    else selectedProductCodes.value = [];
    await Promise.all([refreshHidden(), loadDepartmentTree()]);
    if (!permissionDenied.value && !pageError.value) showToast('隐藏成功');
  } catch (error) {
    handleVisibilityError(error, '隐藏失败');
  } finally {
    saving.value = false;
  }
}

async function runUnhide(key: string, payload: VisibilityMutationPayload): Promise<void> {
  if (mutating.value || permissionDenied.value) return;
  operatingKey.value = key;
  pageError.value = '';
  try {
    await visibilityService.unhide(currentUserId.value, payload);
    await Promise.all([refreshHidden(), loadDepartmentTree()]);
    if (!permissionDenied.value && !pageError.value) showToast('已取消隐藏');
  } catch (error) {
    handleVisibilityError(error, '取消隐藏失败');
  } finally {
    operatingKey.value = '';
  }
}

function unhideDepartment(code: string): Promise<void> {
  return runUnhide(`department:${code}`, { deptCodes: [code] });
}

function unhideProduct(product: VisibilityProduct): Promise<void> {
  return runUnhide(`product:${product.productCode}`, { products: [product] });
}

function returnToManagement(): void {
  void router.push({ name: 'harness-management' });
}

watch(
  currentUserId,
  (userId) => {
    hiddenRequestSequence += 1;
    permissionDenied.value = false;
    pageError.value = '';
    selectedDeptCodes.value = [];
    selectedProductCodes.value = [];
    hidden.value = visibilityService.getCachedHidden(userId) ?? emptyHidden();
    void refreshHidden();
    void loadDepartmentTree();
  },
  { immediate: true },
);
watch(
  productDepartmentOptions,
  (options) => {
    if (!options.some((option) => option.code === selectedProductDeptCode.value)) {
      selectedProductDeptCode.value = options[0]?.code ?? '';
    }
  },
  { immediate: true },
);
watch(
  [hideType, selectedProductDeptCode, currentUserId, permissionDenied],
  () => {
    void loadProducts();
  },
  { immediate: true },
);

onBeforeUnmount(() => {
  hiddenRequestSequence += 1;
  productRequestSequence += 1;
  departmentTreeSequence += 1;
  if (toastTimer) clearTimeout(toastTimer);
});
</script>

<template>
  <main class="visibility-page">
    <header class="visibility-header">
      <button type="button" class="visibility-back" @click="returnToManagement">
        <span aria-hidden="true">←</span> 返回 Harness 管理
      </button>
      <div class="visibility-heading">
        <span class="visibility-eyebrow">HARNESS VISIBILITY</span>
        <h1>可见性管理</h1>
        <p>管理 Harness 中已隐藏的部门与产品。变更成功后，已隐藏列表会自动刷新。</p>
      </div>
    </header>

    <section v-if="permissionDenied" class="visibility-permission" role="alert">
      <span class="visibility-permission__icon" aria-hidden="true">!</span>
      <h2>无权限</h2>
      <p>当前账号没有可见性管理权限，或权限已被收回。</p>
      <div>
        <button type="button" class="visibility-secondary-button" @click="refreshHidden">
          重新校验权限
        </button>
        <button type="button" class="visibility-primary-button" @click="returnToManagement">
          返回管理页
        </button>
      </div>
    </section>

    <template v-else>
      <div v-if="pageError" class="visibility-alert" role="alert">
        <span>{{ pageError }}</span>
        <button type="button" @click="refreshHidden">重试</button>
      </div>
      <div v-if="departmentTreeLoadError" class="visibility-alert is-warning" role="status">
        <span>{{ departmentTreeLoadError }}</span>
        <button type="button" @click="loadDepartmentTree">重试</button>
      </div>

      <div class="visibility-layout">
        <section class="visibility-card visibility-add-card" aria-labelledby="visibility-add-title">
          <div class="visibility-card__heading">
            <div>
              <span class="visibility-section-index">01</span>
              <h2 id="visibility-add-title">添加隐藏</h2>
            </div>
            <small>确认后立即生效</small>
          </div>

          <div class="visibility-type-tabs" role="group" aria-label="隐藏对象类型">
            <button
              type="button"
              :disabled="mutating"
              :class="{ active: hideType === 'departments' }"
              :aria-pressed="hideType === 'departments'"
              @click="hideType = 'departments'"
            >
              部门
            </button>
            <button
              type="button"
              :disabled="mutating"
              :class="{ active: hideType === 'products' }"
              :aria-pressed="hideType === 'products'"
              @click="hideType = 'products'"
            >
              产品
            </button>
          </div>

          <div v-if="hideType === 'departments'" class="visibility-selector">
            <label class="visibility-search">
              <span class="sr-only">搜索部门</span>
              <input
                v-model="departmentKeyword"
                type="search"
                placeholder="搜索部门名称或编码…"
                :disabled="mutating"
              />
            </label>
            <div class="visibility-tree-wrap">
              <VisibilityDepartmentTree
                :nodes="visibleDepartmentTree"
                :selected-codes="selectedDeptCodes"
                :hidden-codes="hidden.deptCodes"
                :disabled="mutating"
                @toggle="toggleDepartment"
              />
              <p v-if="!visibleDepartmentTree.length" class="visibility-empty">
                {{ departmentKeyword ? '没有匹配的部门' : '暂无部门数据' }}
              </p>
            </div>
          </div>

          <div v-else class="visibility-selector">
            <div class="visibility-field">
              <span>所属部门</span>
              <MarketDeptCascader
                v-model="selectedProductDeptPath"
                class="visibility-department-cascader"
                aria-label="选择产品所属部门"
                :tree="departmentTree"
                :max-level="DEPARTMENT_MAX_LEVEL"
                :disabled="mutating || productsLoading"
                selection-mode="confirm"
                :searchable="true"
                all-label="请选择部门"
              />
            </div>
            <p v-if="productsLoading" class="visibility-empty" role="status">产品加载中…</p>
            <div v-else-if="productsError" class="visibility-products-error" role="alert">
              <span>{{ productsError }}</span>
              <button type="button" @click="loadProducts">重试</button>
            </div>
            <div v-else class="visibility-product-options">
              <label
                v-for="product in products"
                :key="product.productCode"
                :class="{
                  'is-disabled': hidden.products.some(
                    (item) => item.productCode === product.productCode,
                  ),
                }"
              >
                <input
                  v-model="selectedProductCodes"
                  type="checkbox"
                  :value="product.productCode"
                  :disabled="
                    mutating ||
                    hidden.products.some((item) => item.productCode === product.productCode)
                  "
                />
                <span>
                  <strong>{{ product.productName }}</strong>
                  <code>{{ product.productCode }}</code>
                </span>
                <small
                  v-if="hidden.products.some((item) => item.productCode === product.productCode)"
                >
                  已隐藏
                </small>
              </label>
              <p v-if="!products.length" class="visibility-empty">
                {{ selectedProductDeptCode ? '该部门暂无可隐藏产品' : '请先选择部门' }}
              </p>
            </div>
          </div>

          <footer class="visibility-add-footer">
            <span>
              已选
              <strong>
                {{
                  hideType === 'departments'
                    ? selectedDeptCodes.length
                    : selectedProductCodes.length
                }}
              </strong>
              项
            </span>
            <button
              type="button"
              class="visibility-primary-button"
              :disabled="!canSubmit"
              @click="submitHide"
            >
              {{ saving ? '提交中…' : '确认隐藏' }}
            </button>
          </footer>
        </section>

        <section class="visibility-card" aria-labelledby="visibility-hidden-title">
          <div class="visibility-card__heading">
            <div>
              <span class="visibility-section-index">02</span>
              <h2 id="visibility-hidden-title">已隐藏列表</h2>
            </div>
            <button
              type="button"
              class="visibility-refresh"
              :disabled="loading || mutating"
              @click="refreshHidden"
            >
              {{ loading ? '刷新中…' : '刷新' }}
            </button>
          </div>

          <p v-if="loading && !hiddenCount" class="visibility-empty" role="status">
            已隐藏列表加载中…
          </p>
          <div v-else class="visibility-hidden-groups">
            <section>
              <h3>
                部门 <span>{{ hidden.deptCodes.length }}</span>
              </h3>
              <div v-if="hiddenDepartments.length" class="visibility-hidden-list">
                <div
                  v-for="department in hiddenDepartments"
                  :key="department.code"
                  class="visibility-hidden-department"
                >
                  <span class="visibility-hidden-department__avatar" aria-hidden="true">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6">
                      <rect x="8" y="3" width="8" height="6" rx="1.5" />
                      <rect x="3" y="15" width="7" height="6" rx="1.5" />
                      <rect x="14" y="15" width="7" height="6" rx="1.5" />
                      <path d="M12 9v3M6.5 15v-3h11v3" />
                    </svg>
                  </span>
                  <span class="visibility-hidden-department__text">
                    <strong>{{ department.name }}</strong>
                    <code v-if="department.name !== department.code" :title="department.code">
                      {{ department.code }}
                    </code>
                  </span>
                  <button
                    type="button"
                    :disabled="mutating"
                    :aria-label="`取消隐藏部门 ${department.name}`"
                    @click="unhideDepartment(department.code)"
                  >
                    {{ operatingKey === `department:${department.code}` ? '处理中…' : '取消隐藏' }}
                  </button>
                </div>
              </div>
              <p v-else class="visibility-empty">暂无已隐藏部门</p>
            </section>

            <section>
              <h3>
                产品 <span>{{ hidden.products.length }}</span>
              </h3>
              <div v-if="hidden.products.length" class="visibility-hidden-list">
                <div v-for="product in hidden.products" :key="product.productCode">
                  <span>
                    <strong>{{ product.productName }}</strong>
                    <code>{{ product.productCode }}</code>
                  </span>
                  <button type="button" :disabled="mutating" @click="unhideProduct(product)">
                    {{ operatingKey === `product:${product.productCode}` ? '处理中…' : '取消隐藏' }}
                  </button>
                </div>
              </div>
              <p v-else class="visibility-empty">暂无已隐藏产品</p>
            </section>
          </div>
        </section>
      </div>
    </template>

    <div v-if="toast" class="visibility-toast" role="status" aria-live="polite">{{ toast }}</div>
  </main>
</template>

<style scoped>
.visibility-page,
.visibility-page * {
  box-sizing: border-box;
}

.visibility-page {
  min-height: 100vh;
  padding: 30px clamp(20px, 4vw, 64px) 48px;
  color: #172033;
  background:
    radial-gradient(circle at 8% 0%, rgb(37 99 235 / 9%), transparent 28%),
    radial-gradient(circle at 92% 4%, rgb(124 58 237 / 7%), transparent 26%), #f7f9fd;
  font-family:
    'HarmonyOS Sans SC', 'MiSans', 'Noto Sans SC', 'PingFang SC', 'Microsoft YaHei UI', sans-serif;
}

.visibility-page button,
.visibility-page input {
  font: inherit;
}

.visibility-page button {
  cursor: pointer;
}

.visibility-page button:disabled {
  cursor: not-allowed;
  opacity: 0.55;
}

.visibility-header {
  max-width: 1440px;
  margin: 0 auto 26px;
}

.visibility-back {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  margin-bottom: 28px;
  padding: 0;
  border: 0;
  background: transparent;
  color: #64748b;
  font-size: 13px;
}

.visibility-back:hover {
  color: #2563eb;
}

.visibility-heading h1 {
  margin: 7px 0 8px;
  color: #111827;
  font-size: 30px;
  letter-spacing: -0.02em;
}

.visibility-heading p {
  margin: 0;
  color: #64748b;
  line-height: 1.7;
}

.visibility-eyebrow {
  color: #2563eb;
  font-size: 11px;
  font-weight: 750;
  letter-spacing: 0.16em;
}

.visibility-layout {
  display: grid;
  grid-template-columns: minmax(360px, 0.9fr) minmax(420px, 1.1fr);
  gap: 20px;
  max-width: 1440px;
  margin: 0 auto;
  align-items: start;
}

.visibility-card {
  min-width: 0;
  padding: 24px;
  border: 1px solid #e2e8f0;
  border-radius: 14px;
  background: rgb(255 255 255 / 94%);
  box-shadow: 0 10px 32px rgb(15 23 42 / 5%);
}

.visibility-card__heading,
.visibility-card__heading > div {
  display: flex;
  align-items: center;
}

.visibility-card__heading {
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 20px;
}

.visibility-card__heading > div {
  gap: 10px;
}

.visibility-card__heading h2 {
  margin: 0;
  font-size: 18px;
}

.visibility-card__heading small {
  color: #94a3b8;
  font-size: 12px;
}

.visibility-section-index {
  color: #94a3b8;
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.08em;
}

.visibility-type-tabs {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 4px;
  margin-bottom: 18px;
  padding: 4px;
  border-radius: 9px;
  background: #f1f5f9;
}

.visibility-type-tabs button {
  min-height: 34px;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: #64748b;
}

.visibility-type-tabs button.active {
  background: #fff;
  color: #2563eb;
  font-weight: 650;
  box-shadow: 0 2px 8px rgb(15 23 42 / 8%);
}

.visibility-selector {
  min-height: 360px;
}

.visibility-search input {
  width: 100%;
  height: 38px;
  padding: 0 12px;
  border: 1px solid #dbe2ed;
  border-radius: 8px;
  outline: none;
  background: #fff;
  color: #334155;
}

.visibility-search input:focus {
  border-color: #2563eb;
  box-shadow: 0 0 0 3px rgb(37 99 235 / 9%);
}

.visibility-tree-wrap {
  height: 308px;
  margin-top: 12px;
  padding: 6px;
  overflow: auto;
  border: 1px solid #edf0f5;
  border-radius: 9px;
}

.visibility-field {
  display: grid;
  gap: 7px;
  color: #475569;
  font-size: 12px;
}

.visibility-department-cascader {
  width: 100%;
}

.visibility-department-cascader :deep(.market-dept-cascader-trigger) {
  width: 100%;
  background: #fff;
}

.visibility-product-options {
  display: grid;
  gap: 6px;
  max-height: 286px;
  margin-top: 14px;
  overflow-y: auto;
}

.visibility-product-options > label {
  display: flex;
  min-width: 0;
  align-items: center;
  gap: 10px;
  padding: 10px 12px;
  border: 1px solid #e8edf4;
  border-radius: 8px;
  cursor: pointer;
}

.visibility-product-options > label:hover {
  border-color: #bfdbfe;
  background: #f8fbff;
}

.visibility-product-options > label.is-disabled {
  background: #f8fafc;
  cursor: not-allowed;
}

.visibility-product-options input {
  flex: 0 0 auto;
  margin: 0;
  accent-color: #2563eb;
}

.visibility-product-options label > span,
.visibility-hidden-list > div > span {
  display: grid;
  min-width: 0;
  gap: 3px;
}

.visibility-product-options strong,
.visibility-hidden-list strong {
  overflow: hidden;
  color: #334155;
  font-size: 13px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.visibility-product-options code,
.visibility-hidden-list code {
  overflow: hidden;
  color: #94a3b8;
  font-size: 11px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.visibility-product-options label > small {
  margin-left: auto;
  color: #94a3b8;
}

.visibility-add-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  margin-top: 18px;
  padding-top: 18px;
  border-top: 1px solid #edf0f5;
  color: #64748b;
  font-size: 13px;
}

.visibility-add-footer strong {
  color: #2563eb;
}

.visibility-primary-button,
.visibility-secondary-button {
  min-height: 36px;
  padding: 7px 16px;
  border-radius: 7px;
  font-weight: 600;
}

.visibility-primary-button {
  border: 1px solid #2563eb;
  background: #2563eb;
  color: #fff;
}

.visibility-primary-button:hover:not(:disabled) {
  border-color: #1d4ed8;
  background: #1d4ed8;
}

.visibility-secondary-button {
  border: 1px solid #cbd5e1;
  background: #fff;
  color: #475569;
}

.visibility-refresh,
.visibility-alert button,
.visibility-products-error button {
  padding: 4px 8px;
  border: 0;
  background: transparent;
  color: #2563eb;
  font-size: 12px;
}

.visibility-hidden-groups {
  display: grid;
  gap: 25px;
}

.visibility-hidden-groups h3 {
  display: flex;
  align-items: center;
  gap: 7px;
  margin: 0 0 10px;
  color: #475569;
  font-size: 13px;
}

.visibility-hidden-groups h3 span {
  display: inline-grid;
  min-width: 20px;
  height: 20px;
  place-items: center;
  border-radius: 10px;
  background: #eff6ff;
  color: #2563eb;
  font-size: 11px;
}

.visibility-hidden-list {
  display: grid;
  gap: 7px;
}

.visibility-hidden-list > div {
  display: flex;
  min-width: 0;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 12px 14px;
  border: 1px solid #e8edf4;
  border-radius: 8px;
  background: #fbfcfe;
}

.visibility-hidden-list > div > span {
  flex: 1;
}

.visibility-hidden-list > .visibility-hidden-department {
  justify-content: flex-start;
  padding: 14px;
  border-color: #dbe7fb;
  background: linear-gradient(135deg, #f8fbff, #fff);
}

.visibility-hidden-list > .visibility-hidden-department > .visibility-hidden-department__avatar {
  display: inline-flex;
  width: 36px;
  height: 36px;
  flex: 0 0 36px;
  align-items: center;
  justify-content: center;
  border-radius: 10px;
  background: #eaf2ff;
  color: #3b6fd4;
}

.visibility-hidden-department__avatar svg {
  width: 20px;
  height: 20px;
}

.visibility-hidden-list .visibility-hidden-department__text {
  flex: 1;
}

.visibility-hidden-list .visibility-hidden-department__text strong {
  color: #1e293b;
  font-size: 14px;
  font-weight: 650;
}

.visibility-hidden-department button {
  margin-left: auto;
}

.visibility-hidden-list button {
  flex: 0 0 auto;
  padding: 5px 9px;
  border: 1px solid #dbe2ed;
  border-radius: 6px;
  background: #fff;
  color: #475569;
  font-size: 12px;
}

.visibility-hidden-list button:hover:not(:disabled) {
  border-color: #93c5fd;
  color: #2563eb;
}

.visibility-empty {
  margin: 0;
  padding: 22px 12px;
  color: #94a3b8;
  font-size: 13px;
  text-align: center;
}

.visibility-alert {
  display: flex;
  max-width: 1440px;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  margin: 0 auto 18px;
  padding: 11px 14px;
  border: 1px solid #fecaca;
  border-radius: 8px;
  background: #fff7f7;
  color: #b91c1c;
  font-size: 13px;
}

.visibility-alert.is-warning {
  border-color: #fde68a;
  background: #fffbeb;
  color: #92400e;
}

.visibility-products-error {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-top: 14px;
  color: #b91c1c;
  font-size: 13px;
}

.visibility-permission {
  max-width: 560px;
  margin: 11vh auto 0;
  padding: 42px;
  border: 1px solid #e2e8f0;
  border-radius: 16px;
  background: #fff;
  text-align: center;
  box-shadow: 0 16px 40px rgb(15 23 42 / 6%);
}

.visibility-permission__icon {
  display: inline-grid;
  width: 46px;
  height: 46px;
  place-items: center;
  border-radius: 50%;
  background: #fff1f2;
  color: #e11d48;
  font-size: 24px;
  font-weight: 700;
}

.visibility-permission h2 {
  margin: 18px 0 8px;
}

.visibility-permission p {
  margin: 0 0 24px;
  color: #64748b;
}

.visibility-permission > div {
  display: flex;
  justify-content: center;
  gap: 10px;
}

.visibility-toast {
  position: fixed;
  right: 26px;
  bottom: 26px;
  z-index: 100;
  padding: 12px 18px;
  border-radius: 9px;
  background: #172033;
  color: #fff;
  box-shadow: 0 12px 30px rgb(15 23 42 / 20%);
  font-size: 13px;
}

.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}

@media (max-width: 980px) {
  .visibility-layout {
    grid-template-columns: 1fr;
  }
}

@media (max-width: 600px) {
  .visibility-page {
    padding: 20px 14px 32px;
  }

  .visibility-card {
    padding: 18px;
  }

  .visibility-layout {
    grid-template-columns: minmax(0, 1fr);
  }

  .visibility-heading h1 {
    font-size: 26px;
  }

  .visibility-permission {
    padding: 30px 20px;
  }
}
</style>
