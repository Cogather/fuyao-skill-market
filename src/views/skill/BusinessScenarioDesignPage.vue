<script setup lang="ts">
import HarnessSelect from '../../components/skill/HarnessSelect.vue';
import { computed, nextTick, reactive, ref, watch } from 'vue';
import HarnessDepartmentPicker from '../../components/skill/HarnessDepartmentPicker.vue';
import WorkflowCapabilityPicker from '../../components/skill/WorkflowCapabilityPicker.vue';
import WorkflowPersonPicker from '../../components/skill/WorkflowPersonPicker.vue';
import WorkflowInheritanceDialog from '../../components/skill/WorkflowInheritanceDialog.vue';
import type { SkillPlanningUserOption } from '../../services/skillMarket/skillPlanningService';
import type { WorkflowCapabilityOption } from '../../services/skillMarket/workflowCapabilitySearchService';
import type {
  WorkflowInheritancePage,
  WorkflowInheritanceSource,
} from '../../services/skillMarket/workflowInheritanceService';
import {
  getProductCatalogItemNamePrefix,
  getSuggestedProductCatalogItemNamePrefix,
} from '../../utils/catalogItemName';
import { validateProductCatalogItemName } from '../../utils/scenarioCreationCode';
import type {
  Asset,
  AssetType,
  Command,
  CommandRef,
  HarnessScenarioWorkspace,
  Scenario,
  Workflow,
} from '../../composables/useHarnessScenarioWorkspace';

const props = withDefaults(
  defineProps<{ workspace: HarnessScenarioWorkspace; active?: boolean }>(),
  { active: true },
);
const {
  departments,
  departmentMaxLevel,
  products,
  scenarios,
  workflows,
  assets,
  commands,
  scopeLevel,
  selectedDeptId,
  productId,
  selectedScenarioId,
  productOptions,
  selectLevel,
  selectDepartment,
  loading,
  available,
  saving,
  workflowLoading,
  error: workspaceError,
} = props.workspace;
type Wizard = {
  workflow: Workflow;
  step: number;
  maxReached: number;
  form: {
    name: string;
    description: string;
    code: string;
    scenarioName: string;
    scenarioDesc: string;
  };
  nodeAssetsMap: Record<string, string[]>;
  poolIds: string[];
  assetTypeTab: AssetType;
  error: string;
  stageDraft: { id?: string; name: string; description: string } | null;
  nodeDraft: { stageId: string; id?: string; name: string; description: string } | null;
  commandDraft: {
    name: string;
    description: string;
    developer: SkillPlanningUserOption | null;
    owner: SkillPlanningUserOption | null;
    dueDate: string;
  } | null;
  assetDraft: {
    name: string;
    assetType: AssetType;
    description: string;
    developer: SkillPlanningUserOption | null;
    owner: SkillPlanningUserOption | null;
    dueDate: string;
  } | null;
};

const tags = ref<string[]>([]);
const tagSearch = ref('');
const filteredTags = computed(() => {
  const query = tagSearch.value.trim().toLocaleLowerCase();
  return tags.value.filter((tag) => tag.toLocaleLowerCase().includes(query));
});
async function loadTags() {
  try {
    tags.value = await props.workspace.listDesignTags();
  } catch (error) {
    workspaceError.value = error instanceof Error ? error.message : '标签加载失败';
  }
}
const accents = ['#2563eb', '#8b5cf6', '#06b6d4', '#10b981', '#f59e0b', '#ec4899'];
const scenarioPageRoot = ref<HTMLElement | null>(null);
const scenarioDialogElement = ref<HTMLElement | null>(null);
const tagDialogElement = ref<HTMLElement | null>(null);
const deleteDialogElement = ref<HTMLElement | null>(null);
const wizardDialogElement = ref<HTMLElement | null>(null);
const structureDeleteDialogElement = ref<HTMLElement | null>(null);
let scenarioDialogOpener: HTMLElement | null = null;
let tagDialogOpener: HTMLElement | null = null;
let deleteDialogOpener: HTMLElement | null = null;
let wizardOpener: HTMLElement | null = null;
let structureDeleteOpener: HTMLElement | null = null;
const focusableSelector =
  'button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])';
const wizardSteps = ['业务场景分析', 'Workflow 规划', 'Command 入口', 'Skill / Agent 集成'];
const collapsed = reactive<Record<string, boolean>>({});
const scenarioDialog = ref<{
  parentId: string | null;
  editingScenario?: Scenario;
  savedIdentity?: Pick<Scenario, '_id' | 'sourceId'>;
} | null>(null);
const scenarioDialogTitle = computed(() =>
  scenarioDialog.value?.editingScenario
    ? scenarioDialog.value.editingScenario.level === 1
      ? '编辑一级场景'
      : '编辑二级场景'
    : scenarioDialog.value?.parentId
      ? '新建下级场景'
      : '新建一级场景',
);
const deleteTarget = ref<Scenario | null>(null);
const tagTarget = ref<Scenario | null>(null);
const wizard = ref<Wizard | null>(null);
const inheritanceOpen = ref(false);
const inheritanceBusy = ref(false);
const inheritanceError = ref('');
let inheritanceOpener: HTMLElement | null = null;
const capabilitySaving = ref(false);
const structureDeleting = ref(false);
const structureDeleteTarget = ref<{
  stageId: string;
  nodeId?: string;
  name: string;
  error: string;
} | null>(null);
const wizardBusy = computed(
  () => saving.value || capabilitySaving.value || structureDeleting.value,
);
const savedWizardSnapshot = ref('');
const wizardSaveConfirmed = ref(false);
function wizardSnapshot(w: Wizard): string {
  return JSON.stringify({
    form: w.form,
    stages: w.workflow.stages,
    commands: w.workflow.commands,
    poolIds: w.poolIds,
    nodeAssetsMap: w.nodeAssetsMap,
  });
}
function hasWizardEditor(w: Wizard): boolean {
  return Boolean(w.stageDraft || w.nodeDraft || w.commandDraft || w.assetDraft);
}
const wizardHasChanges = computed(() => {
  const w = wizard.value;
  return Boolean(w && (hasWizardEditor(w) || wizardSnapshot(w) !== savedWizardSnapshot.value));
});
const wizardSaveStatus = computed(() => {
  if (wizardBusy.value) return '正在保存…';
  if (wizard.value?.error) return '保存未完成，请检查提示';
  if (wizardHasChanges.value) return '有未保存修改，关闭前请保存';
  return wizardSaveConfirmed.value ? '已保存' : '关闭不会保存未提交的修改';
});
const draggedScenarioId = ref('');
const scenarioDropTarget = ref<{ id: string; placement: 'before' | 'after' } | null>(null);
const sortingMessage = ref('');
const sortingFailed = ref(false);
const sortingPending = ref(false);
const canEdit = computed(() => props.workspace.canManageDepartment.value && available.value);
const canSortScenarios = computed(() => canEdit.value && !loading.value && !saving.value);
let sortingScope = 0;
const scenarioError = ref('');
const scenarioForm = reactive({ name: '', code: '', description: '', tags: [] as string[] });
const uid = (prefix: string) => `${prefix}${Date.now()}${Math.random().toString(36).slice(2, 6)}`;
const currentProduct = computed(() => products.find((item) => item._id === productId.value));
const catalogProductName = computed(() =>
  scopeLevel.value === '产品级' ? (currentProduct.value?.name ?? '') : '',
);
const productCatalogItemPrefix = computed(() =>
  getProductCatalogItemNamePrefix(scopeLevel.value, catalogProductName.value),
);
const suggestedProductCatalogItemPrefix = computed(() =>
  scopeLevel.value === '产品级'
    ? getSuggestedProductCatalogItemNamePrefix(currentProduct.value?.name ?? '')
    : '',
);
function isLocalProductOption(item: { sourceId?: string; productId?: string; name: string }) {
  if (item.sourceId) return false;
  if (item.productId) return item.productId === productId.value;
  const prefix = productCatalogItemPrefix.value;
  return Boolean(prefix && item.name.replace(/^\//, '').startsWith(prefix));
}
const localCommandOptions = computed<WorkflowCapabilityOption[]>(() =>
  commands.filter(isLocalProductOption).map((item) => ({ ...item, type: 'Command' })),
);
const localAssetOptions = computed<WorkflowCapabilityOption[]>(() =>
  assets.filter(isLocalProductOption).map((item) => ({ ...item, type: item.assetType })),
);
function selectCapability(option: WorkflowCapabilityOption) {
  if (wizardBusy.value) return;
  if (option.type === 'Command') {
    if (!commands.some((item) => item._id === option._id)) commands.push({ ...option });
    addCommand(option._id);
  } else {
    if (!assets.some((item) => item._id === option._id)) {
      assets.push({ ...option, assetType: option.type, status: option.status || 'active' });
    }
    if (!wizard.value?.poolIds.includes(option._id)) togglePool(option._id);
  }
}
const currentScenario = computed(() =>
  scenarios.find((item) => item._id === selectedScenarioId.value),
);
const currentWorkflows = computed(() =>
  workflows.filter((item) => item.scenarioId === selectedScenarioId.value),
);
const inheritanceTargetConfiguration = computed(() => {
  const workflow = currentWorkflows.value[0];
  return {
    flowName: workflow?.name || currentScenario.value?.name || '',
    stageCount: workflow?.stages.length ?? 0,
    commandCount: workflow?.commands.length ?? 0,
    assetCount: workflow?.assets.length ?? 0,
  };
});
const assetById = computed(() => new Map(assets.map((item) => [item._id, item])));
watch([scopeLevel, selectedDeptId, productId, selectedScenarioId, available], () => {
  if (
    wizard.value &&
    (!available.value || wizard.value.workflow.scenarioId !== selectedScenarioId.value)
  )
    dismissWizard();
});
watch([scopeLevel, selectedDeptId, productId], () => {
  if (scenarioDialog.value) closeScenarioDialog();
  if (deleteTarget.value) closeDeleteDialog();
  if (tagTarget.value) closeTagDialog();
  if (inheritanceOpen.value) dismissInheritanceDialog(false);
});
watch(selectedScenarioId, () => {
  if (inheritanceOpen.value) dismissInheritanceDialog(false);
});
watch([scopeLevel, selectedDeptId, productId, available], () => {
  sortingScope += 1;
  clearScenarioDrag();
  sortingMessage.value = '';
  sortingFailed.value = false;
});
function scenarioValidationError(
  scenario: Pick<Scenario, 'name' | 'description' | 'code' | 'releaseCount'>,
  productName: string,
): string {
  if (!scenario.name.trim()) return '请填写场景名称';
  if (!scenario.code.trim()) return '请填写场景编码';
  if (!scenario.releaseCount) {
    const error = validateProductCatalogItemName(
      scenario.code,
      scopeLevel.value === '产品级' ? productName : '',
    );
    if (error) return `场景编码不符合命名规则：${error}`;
  }
  return '';
}
function workflowNameError(name: string): string {
  return name.trim() ? '' : '请填写流程名称';
}
function workflowPlanningError(workflow: Workflow): string {
  if (!workflow.stages.length) return '请至少定义一个 Workflow 环节';
  if (workflow.stages.some((stage) => !stage.steps.length))
    return '每个 Workflow 环节至少需要一个节点';
  return '';
}
function hasMainEntry(commandsToCheck: CommandRef[], productName: string): boolean {
  const prefix = getProductCatalogItemNamePrefix(scopeLevel.value, productName).replace(/-$/, '');
  return commandsToCheck.some((command) => {
    const name = command.name.trim().replace(/^\//, '');
    return /^e2e(-|$)/.test(name) || Boolean(prefix && name.startsWith(`${prefix}-e2e`));
  });
}
function commandValidationError(workflow: Workflow): string {
  if (!workflow.commands.length) return '请至少设计一个 Command 入口';
  return '';
}
function assetIntegrationError(
  workflow: Workflow,
  poolIds = workflow.assets.map((asset) => asset.assetId),
  nodeAssetsMap: Record<string, string[]> = Object.fromEntries(
    workflow.stages.flatMap((stage) =>
      stage.steps.map((node) => [node.id, node.assets.map((asset) => asset.assetId)]),
    ),
  ),
): string {
  const nodes = workflow.stages.flatMap((stage) => stage.steps);
  if (!poolIds.length) return '请至少添加一个 Agent / Skill 到 Workflow 资产池';
  if (!nodes.length) return '请先在 Workflow 规划中定义至少一个节点';
  if (nodes.some((node) => !(nodeAssetsMap[node.id] || []).length)) {
    return '仍有节点未分配 Agent / Skill，请完成分配后再提交';
  }
  return '';
}
function selectProduct(id: string) {
  productId.value = id;
  const l2wf = scenarios.find(
    (s) => s.productId === id && s.level === 2 && workflows.some((w) => w.scenarioId === s._id),
  );
  const l2 = scenarios.find((s) => s.productId === id && s.level === 2);
  const l1 = scenarios.find((s) => s.productId === id && s.level === 1);
  selectedScenarioId.value = (l2wf || l2 || l1)?._id || '';
}
function tree(parentId: string | null = null): Scenario[] {
  return scenarios.filter((s) => s.productId === productId.value && s.parentId === parentId);
}
function children(id: string) {
  return tree(id);
}
async function saveScenarioOrder(save: () => Promise<void>, sourceId: string) {
  if (!canSortScenarios.value || sortingPending.value) return;
  const scope = sortingScope;
  sortingPending.value = true;
  sortingFailed.value = false;
  sortingMessage.value = '正在保存顺序…';
  try {
    await save();
    if (scope !== sortingScope) return;
    sortingFailed.value = false;
    sortingMessage.value = '顺序已保存';
    await nextTick();
    Array.from(scenarioPageRoot.value?.querySelectorAll<HTMLElement>('[data-scenario-id]') || [])
      .find((element) => element.dataset.scenarioId === sourceId)
      ?.focus({ preventScroll: true });
  } catch (error) {
    if (scope !== sortingScope) return;
    sortingFailed.value = true;
    sortingMessage.value = error instanceof Error ? error.message : '排序保存失败，请重试';
  } finally {
    sortingPending.value = false;
  }
}
function clearScenarioDrag() {
  draggedScenarioId.value = '';
  scenarioDropTarget.value = null;
}
function startScenarioDrag(event: DragEvent, scenario: Scenario) {
  if (!canSortScenarios.value || !event.dataTransfer) {
    event.preventDefault();
    return;
  }
  draggedScenarioId.value = scenario._id;
  sortingMessage.value = '';
  sortingFailed.value = false;
  event.dataTransfer.effectAllowed = 'move';
  event.dataTransfer.setData('text/plain', scenario._id);
  const row = (event.currentTarget as HTMLElement).closest<HTMLElement>('.tree-node');
  if (row) event.dataTransfer.setDragImage(row, 18, row.offsetHeight / 2);
}
function canDropScenario(target: Scenario) {
  const source = scenarios.find((item) => item._id === draggedScenarioId.value);
  return (
    canSortScenarios.value &&
    source &&
    source._id !== target._id &&
    source.productId === productId.value &&
    target.productId === source.productId &&
    target.parentId === source.parentId
  );
}
function previewScenarioDrop(event: DragEvent, target: Scenario) {
  if (!canDropScenario(target)) {
    scenarioDropTarget.value = null;
    if (event.dataTransfer) event.dataTransfer.dropEffect = 'none';
    return;
  }
  event.preventDefault();
  if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';
  const bounds = (event.currentTarget as HTMLElement).getBoundingClientRect();
  scenarioDropTarget.value = {
    id: target._id,
    placement: event.clientY < bounds.top + bounds.height / 2 ? 'before' : 'after',
  };
}
function leaveScenarioDrop(event: DragEvent) {
  const row = event.currentTarget as HTMLElement;
  if (!(event.relatedTarget instanceof Node) || !row.contains(event.relatedTarget)) {
    scenarioDropTarget.value = null;
  }
}
async function dropScenario(event: DragEvent, target: Scenario) {
  if (!canDropScenario(target)) {
    clearScenarioDrag();
    return;
  }
  previewScenarioDrop(event, target);
  const sourceId = draggedScenarioId.value;
  const placement = scenarioDropTarget.value!.placement;
  clearScenarioDrag();
  await saveScenarioOrder(
    () => props.workspace.reorderScenario(sourceId, target._id, placement),
    sourceId,
  );
}
function scenarioDragClass(id: string) {
  return {
    'is-dragging': draggedScenarioId.value === id,
    'drop-before':
      scenarioDropTarget.value?.id === id && scenarioDropTarget.value.placement === 'before',
    'drop-after':
      scenarioDropTarget.value?.id === id && scenarioDropTarget.value.placement === 'after',
  };
}
function activeElement(): HTMLElement | null {
  return document.activeElement instanceof HTMLElement ? document.activeElement : null;
}
function focusDialog(element: { value: HTMLElement | null }) {
  nextTick(() => element.value?.focus());
}
function restoreDialogFocus(opener: HTMLElement | null) {
  nextTick(() => (opener?.isConnected ? opener : scenarioPageRoot.value)?.focus());
}
function handleModalKeydown(event: KeyboardEvent, dialog: HTMLElement | null) {
  if (event.key === 'Escape') {
    event.preventDefault();
    event.stopPropagation();
    return;
  }
  if (event.key !== 'Tab' || !dialog) return;
  const focusable = Array.from(dialog.querySelectorAll<HTMLElement>(focusableSelector)).filter(
    (element) => element.getClientRects().length > 0,
  );
  if (!focusable.length) {
    event.preventDefault();
    dialog.focus();
    return;
  }
  const first = focusable[0]!;
  const last = focusable.at(-1)!;
  const active = document.activeElement;
  const atDialogBoundary = active === dialog || !dialog.contains(active);
  if (event.shiftKey && (active === first || atDialogBoundary)) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && (active === last || atDialogBoundary)) {
    event.preventDefault();
    first.focus();
  }
}
function openScenario(parentId: string | null) {
  if (!canEdit.value) return;
  if (!parentId) void loadTags();
  tagSearch.value = '';
  scenarioDialogOpener = activeElement();
  scenarioForm.name = '';
  scenarioForm.code = parentId ? productCatalogItemPrefix.value : '';
  scenarioForm.description = '';
  scenarioForm.tags = [];
  scenarioError.value = '';
  scenarioDialog.value = { parentId };
  focusDialog(scenarioDialogElement);
}
function openEditScenario(scenario: Scenario) {
  if (saving.value || !canEdit.value) return;
  scenarioDialogOpener = activeElement();
  scenarioForm.name = scenario.name;
  scenarioForm.code = scenario.code;
  scenarioForm.description = scenario.description;
  scenarioForm.tags = [...scenario.tags];
  scenarioError.value = '';
  scenarioDialog.value = {
    parentId: scenario.parentId,
    editingScenario: { ...scenario, tags: [...scenario.tags] },
  };
  focusDialog(scenarioDialogElement);
}
function closeScenarioDialog() {
  scenarioDialog.value = null;
  const opener = scenarioDialogOpener;
  scenarioDialogOpener = null;
  restoreDialogFocus(opener);
}
function handleScenarioDialogKeydown(event: KeyboardEvent) {
  handleModalKeydown(event, scenarioDialogElement.value);
}
async function saveScenario() {
  if (saving.value) return;
  scenarioError.value = '';
  if (!scenarioForm.name.trim()) {
    scenarioError.value = '请填写场景名称';
    return;
  }
  const parentId = scenarioDialog.value?.parentId || null;
  const editingScenario = scenarioDialog.value?.editingScenario;
  if (!editingScenario && parentId && (!props.workspace.isHttp || scenarioForm.code.trim())) {
    const error = validateProductCatalogItemName(scenarioForm.code, catalogProductName.value);
    if (error) {
      scenarioError.value = `场景编码不符合命名规则：${error}`;
      return;
    }
  }
  const scenario: Scenario = {
    _id: uid('s'),
    ...editingScenario,
    ...scenarioDialog.value?.savedIdentity,
    name: scenarioForm.name.trim(),
    code: scenarioForm.code.trim(),
    description: scenarioForm.description.trim(),
    parentId,
    level: parentId ? 2 : 1,
    productId: productId.value,
    tags: parentId ? [] : [...scenarioForm.tags],
    status: editingScenario?.status || 'draft',
    releaseCount: editingScenario?.releaseCount || 0,
  };
  try {
    const saved = await props.workspace.saveScenario(scenario, {
      nameOnly: !!editingScenario,
      creating: !editingScenario,
    });
    if (!editingScenario) selectedScenarioId.value = saved._id;
    closeScenarioDialog();
  } catch (error) {
    if (scenarioDialog.value && scenario.sourceId)
      scenarioDialog.value.savedIdentity = { _id: scenario._id, sourceId: scenario.sourceId };
    scenarioError.value = error instanceof Error ? error.message : '场景保存失败';
  }
}
function openTagDialog(target: Scenario) {
  if (!canEdit.value) return;
  void loadTags();
  tagSearch.value = '';
  tagDialogOpener = activeElement();
  tagTarget.value = target;
  focusDialog(tagDialogElement);
}
function closeTagDialog() {
  tagTarget.value = null;
  const opener = tagDialogOpener;
  tagDialogOpener = null;
  restoreDialogFocus(opener);
}
function handleTagDialogKeydown(event: KeyboardEvent) {
  handleModalKeydown(event, tagDialogElement.value);
}
async function toggleScenarioTag(tag: string) {
  const target = tagTarget.value;
  if (!target || saving.value) return;
  const next = target.tags.includes(tag)
    ? target.tags.filter((item) => item !== tag)
    : [...target.tags, tag];
  try {
    await props.workspace.setScenarioTags(target._id, next);
  } catch (error) {
    workspaceError.value = error instanceof Error ? error.message : '标签保存失败';
  }
}
function toggleFormTag(tag: string) {
  scenarioForm.tags = scenarioForm.tags.includes(tag)
    ? scenarioForm.tags.filter((item) => item !== tag)
    : [...scenarioForm.tags, tag];
}
function openDeleteDialog(target: Scenario) {
  if (!canEdit.value) return;
  deleteDialogOpener = activeElement();
  deleteTarget.value = target;
  focusDialog(deleteDialogElement);
}
function closeDeleteDialog() {
  deleteTarget.value = null;
  const opener = deleteDialogOpener;
  deleteDialogOpener = null;
  restoreDialogFocus(opener);
}
function handleDeleteDialogKeydown(event: KeyboardEvent) {
  handleModalKeydown(event, deleteDialogElement.value);
}
async function deleteScenario() {
  const target = deleteTarget.value;
  if (!target) return;
  if (children(target._id).length) return;
  try {
    await props.workspace.removeScenario(target);
    closeDeleteDialog();
  } catch (error) {
    workspaceError.value = error instanceof Error ? error.message : '场景删除失败';
    closeDeleteDialog();
  }
}
function progress(workflow: Workflow) {
  if (props.workspace.isHttp && workflow.progress) {
    const data = workflow.progress;
    const states = ['scenario', 'workflow', 'command', 'assets'].map(
      (key) => data.steps.find((item) => item.key === key)?.state || 'todo',
    );
    return {
      states,
      next: Math.min(3, Math.max(0, data.nextStep)),
      done: states.filter((state) => state === 'done').length,
      complete: data.allDone,
    };
  }
  const scenario = scenarios.find((s) => s._id === workflow.scenarioId);
  const product = products.find((item) => item._id === scenario?.productId);
  const allNodes = workflow.stages.flatMap((s) => s.steps);
  const emptyStages = workflow.stages.filter((s) => !s.steps.length).length;
  const unbound = allNodes.filter((node) => !node.assets.length).length;
  const states: ('done' | 'partial' | 'todo')[] = [
    scenario && !scenarioValidationError(scenario, product?.name ?? '') ? 'done' : 'todo',
    workflow.stages.length && !emptyStages ? 'done' : workflow.stages.length ? 'partial' : 'todo',
    !commandValidationError(workflow) ? 'done' : 'todo',
    workflow.assets.length && allNodes.length && !unbound
      ? 'done'
      : workflow.assets.length || allNodes.length - unbound
        ? 'partial'
        : 'todo',
  ];
  const next = states.findIndex((state) => state !== 'done');
  return {
    states,
    next: next === -1 ? 3 : next,
    done: states.filter((state) => state === 'done').length,
    complete: next === -1,
  };
}
function openInheritanceDialog() {
  if (
    !canEdit.value ||
    currentScenario.value?.level !== 2 ||
    loading.value ||
    workflowLoading.value ||
    wizardBusy.value ||
    inheritanceBusy.value
  )
    return;
  inheritanceOpener = activeElement();
  inheritanceError.value = '';
  inheritanceOpen.value = true;
}
function dismissInheritanceDialog(restoreFocus = true) {
  inheritanceOpen.value = false;
  inheritanceError.value = '';
  const opener = inheritanceOpener;
  inheritanceOpener = null;
  if (restoreFocus) void nextTick(() => opener?.isConnected && opener.focus());
}
function closeInheritanceDialog() {
  if (!inheritanceBusy.value) dismissInheritanceDialog();
}
function loadInheritancePage(query: {
  keyword: string;
  pageNo: number;
  pageSize: number;
}): Promise<WorkflowInheritancePage> {
  return props.workspace.queryWorkflowInheritance(query);
}
async function confirmWorkflowInheritance(source: WorkflowInheritanceSource) {
  if (inheritanceBusy.value) return;
  inheritanceBusy.value = true;
  inheritanceError.value = '';
  try {
    await props.workspace.inheritWorkflow(source);
    dismissInheritanceDialog();
  } catch (cause) {
    inheritanceError.value = cause instanceof Error ? cause.message : 'Workflow 继承失败，请重试';
  } finally {
    inheritanceBusy.value = false;
  }
}
async function openWizard(workflow?: Workflow, step = 0) {
  const scenario = currentScenario.value;
  if (
    !canEdit.value ||
    !scenario ||
    scenario.level !== 2 ||
    loading.value ||
    workflowLoading.value ||
    wizardBusy.value
  )
    return;
  wizardOpener = activeElement();
  if (props.workspace.isHttp && !props.workspace.hasLoadedWorkflowDetail(scenario._id)) {
    await props.workspace.loadSelectedWorkflow();
    if (workspaceError.value || currentScenario.value?._id !== scenario._id) return;
  }
  const source =
    workflows.find((item) => item.scenarioId === scenario._id) ||
    workflow ||
    props.workspace.ensureWorkflow(scenario._id);
  const wf: Workflow = props.workspace.isHttp ? JSON.parse(JSON.stringify(source)) : source;
  const map: Record<string, string[]> = {};
  wf.stages.forEach((stage) =>
    stage.steps.forEach((node) => {
      map[node.id] = node.assets.map((asset) => asset.assetId);
    }),
  );
  wizard.value = {
    workflow: wf,
    step,
    maxReached: step,
    form: {
      name: wf.name,
      description: wf.description,
      code: scenario.code || (scenario.releaseCount ? '' : productCatalogItemPrefix.value),
      scenarioName: scenario.name,
      scenarioDesc: scenario.description,
    },
    nodeAssetsMap: map,
    poolIds: wf.assets.map((asset) => asset.assetId),
    assetTypeTab: 'Agent',
    error: '',
    stageDraft: null,
    nodeDraft: null,
    commandDraft: null,
    assetDraft: null,
  };
  savedWizardSnapshot.value = wizardSnapshot(wizard.value);
  wizardSaveConfirmed.value = false;
  focusDialog(wizardDialogElement);
}
function syncWizard() {
  const w = wizard.value;
  if (!w || !available.value || w.workflow.scenarioId !== selectedScenarioId.value) return;
  const scenario = scenarios.find((item) => item._id === w.workflow.scenarioId);
  const productName = currentProduct.value?.name ?? '';
  const scenarioDraft = {
    name: w.form.scenarioName,
    description: w.form.scenarioDesc,
    code: w.form.code,
    releaseCount: scenario?.releaseCount,
  };
  if (!props.workspace.isHttp && scenario && !scenarioValidationError(scenarioDraft, productName)) {
    props.workspace.saveScenarioDetails(scenario._id, {
      description: w.form.scenarioDesc,
      code: w.form.code,
      releaseCount: scenario.releaseCount,
    });
  }
  w.workflow.name = w.form.name;
  w.workflow.description = w.form.description;
  w.workflow.businessScenario = scenario?.name ?? w.form.scenarioName;
  w.workflow.assets = w.poolIds.flatMap((id) => {
    const asset = assets.find((item) => item._id === id);
    return asset
      ? [
          {
            assetId: id,
            type: asset.assetType,
            version: asset.version,
            role: 'workflow-resource',
          },
        ]
      : [];
  });
  w.workflow.stages.forEach((stage) =>
    stage.steps.forEach((node) => {
      node.assets = (w.nodeAssetsMap[node.id] || []).flatMap((id) => {
        const asset = assets.find((item) => item._id === id);
        return asset ? [{ assetId: id, type: asset.assetType }] : [];
      });
    }),
  );
}
function wizardStepError(w: Wizard, step: number): string {
  const productName = currentProduct.value?.name ?? '';
  if (step === 0) {
    return scenarioValidationError(
      {
        name: w.form.scenarioName,
        description: w.form.scenarioDesc,
        code: w.form.code,
        releaseCount: currentScenario.value?.releaseCount,
      },
      productName,
    );
  }
  if (step === 1) return workflowNameError(w.form.name) || workflowPlanningError(w.workflow);
  if (step === 2) return commandValidationError(w.workflow);
  return assetIntegrationError(w.workflow, w.poolIds, w.nodeAssetsMap);
}
function dismissWizard() {
  const workflowId = wizard.value?.workflow._id;
  structureDeleteTarget.value = null;
  structureDeleteOpener = null;
  wizard.value = null;
  const opener = wizardOpener;
  wizardOpener = null;
  nextTick(() => {
    if (opener?.isConnected) {
      opener.focus();
      return;
    }
    const workflowCard = Array.from(
      scenarioPageRoot.value?.querySelectorAll<HTMLElement>('.workflow-card') ?? [],
    ).find((card) => card.dataset.workflowId === workflowId);
    (workflowCard?.querySelector<HTMLElement>('button.primary') ?? scenarioPageRoot.value)?.focus();
  });
}
async function saveWizard(): Promise<boolean> {
  const w = wizard.value;
  if (!w || wizardBusy.value) return false;
  if (!wizardHasChanges.value) {
    w.error = '';
    wizardSaveConfirmed.value = true;
    return true;
  }
  w.error = wizardStepError(w, 0);
  if (w.error) {
    w.step = 0;
    showWizardPage();
    return false;
  }
  if (w.step > 0) {
    w.error = workflowNameError(w.form.name);
    if (w.error) {
      w.step = 1;
      showWizardPage();
      return false;
    }
  }
  syncWizard();
  try {
    const saved = await props.workspace.saveWorkflow(w.workflow, {
      name: w.form.scenarioName,
      code: w.form.code,
      description: w.form.scenarioDesc,
      releaseCount: currentScenario.value?.releaseCount,
    });
    if (wizard.value !== w) return false;
    applySavedWizard(w, saved);
    return true;
  } catch (cause) {
    w.error = cause instanceof Error ? cause.message : 'Workflow 保存失败';
    return false;
  }
}
function applySavedWizard(w: Wizard, saved: Workflow) {
  if (props.workspace.isHttp) w.workflow = JSON.parse(JSON.stringify(saved));
  else Object.assign(w.workflow, saved);
  w.poolIds = saved.assets.map((item) => item.assetId);
  w.nodeAssetsMap = Object.fromEntries(
    saved.stages.flatMap((stage) =>
      stage.steps.map((node) => [node.id, node.assets.map((asset) => asset.assetId)]),
    ),
  );
  savedWizardSnapshot.value = wizardSnapshot(w);
  wizardSaveConfirmed.value = true;
}
async function saveCurrentDesign() {
  const w = wizard.value;
  if (!w || wizardBusy.value) return;
  if (hasWizardEditor(w)) {
    w.error = '请先完成或取消当前的环节、节点或能力编辑，再保存 Workflow';
    return;
  }
  await saveWizard();
}
function closeWizard() {
  if (wizardBusy.value) return;
  dismissWizard();
}
function handleWizardKeydown(event: KeyboardEvent) {
  handleModalKeydown(event, wizardDialogElement.value);
}
function handleWizardWheel(event: WheelEvent) {
  if (event.defaultPrevented || event.ctrlKey || event.shiftKey || !event.deltaY) return;
  const dialog = wizardDialogElement.value;
  const page = dialog?.querySelector<HTMLElement>('.wizard-page');
  if (!dialog || !page || wizardBusy.value) return;
  const bounds = dialog.getBoundingClientRect();
  // Picker backdrops extend outside the dialog; only handle the wheel inside its bounds.
  if (
    event.clientX < bounds.left ||
    event.clientX > bounds.right ||
    event.clientY < bounds.top ||
    event.clientY > bounds.bottom
  )
    return;
  let target = event.target instanceof Element ? event.target : null;
  while (target && target !== page && target !== dialog) {
    if (
      target instanceof HTMLElement &&
      /auto|scroll/.test(getComputedStyle(target).overflowY) &&
      (event.deltaY < 0
        ? target.scrollTop > 0
        : target.scrollTop + target.clientHeight < target.scrollHeight)
    )
      return;
    target = target.parentElement;
  }
  event.preventDefault();
  const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? page.clientHeight : 1;
  page.scrollTop += event.deltaY * unit;
}
function showWizardPage() {
  nextTick(() => {
    const dialog = wizardDialogElement.value;
    if (!dialog) return;
    const page = dialog.querySelector<HTMLElement>('.wizard-page');
    if (!page) return;
    page.scrollTop = 0;
    page.focus({ preventScroll: true });
  });
}
async function goNext() {
  const w = wizard.value;
  const scenario = currentScenario.value;
  if (!w || !scenario || wizardBusy.value) return;
  w.error = '';
  if (w.step < 3) {
    w.error = wizardStepError(w, w.step);
    if (w.error) return;
  }
  if (w.step === 3) {
    for (let index = 0; index < wizardSteps.length; index += 1) {
      const error = wizardStepError(w, index);
      if (!error) continue;
      w.step = index;
      w.maxReached = Math.max(w.maxReached, index);
      w.error = `${wizardSteps[index]}：${error}`;
      showWizardPage();
      return;
    }
  }
  if (!(await saveWizard())) return;
  if (w.step === 3) {
    if (!props.workspace.isHttp) w.workflow.status = 'active';
    dismissWizard();
    return;
  }
  w.step += 1;
  w.maxReached = Math.max(w.maxReached, w.step);
  showWizardPage();
}
function canGoStep(step: number): boolean {
  const w = wizard.value;
  if (!w || wizardBusy.value || !Number.isInteger(step) || step < 0 || step >= wizardSteps.length)
    return false;
  const currentProgress = progress(w.workflow);
  return (
    step <= w.maxReached ||
    currentProgress.states[step] === 'done' ||
    currentProgress.states[step] === 'partial' ||
    step === currentProgress.next
  );
}
async function goStep(step: number) {
  const w = wizard.value;
  if (!w || step === w.step || !canGoStep(step)) return;
  if (step < w.step) {
    w.step = step;
    w.error = '';
    showWizardPage();
    return;
  }
  if (!(await saveWizard())) return;
  w.step = step;
  w.maxReached = Math.max(w.maxReached, step);
  w.error = '';
  showWizardPage();
}
function saveStage() {
  const w = wizard.value;
  if (!w?.stageDraft?.name.trim()) return;
  const draft = w.stageDraft;
  if (
    w.workflow.stages.some((stage) => stage.id !== draft.id && stage.name === draft.name.trim())
  ) {
    w.error = '当前场景已存在同名环节';
    return;
  }
  draft.name = draft.name.trim();
  const existing = draft.id ? w.workflow.stages.find((stage) => stage.id === draft.id) : undefined;
  if (existing) Object.assign(existing, draft);
  else
    w.workflow.stages.push({
      id: uid('st'),
      name: draft.name,
      description: draft.description,
      order: w.workflow.stages.length,
      steps: [],
    });
  w.stageDraft = null;
  w.error = '';
  syncWizard();
}
function saveNode() {
  const w = wizard.value;
  const draft = w?.nodeDraft;
  if (!w || !draft?.name.trim()) return;
  const stage = w.workflow.stages.find((item) => item.id === draft.stageId);
  if (!stage) return;
  if (stage.steps.some((node) => node.id !== draft.id && node.name === draft.name.trim())) {
    w.error = '当前环节已存在同名节点';
    return;
  }
  draft.name = draft.name.trim();
  const existing = draft.id ? stage.steps.find((node) => node.id === draft.id) : undefined;
  if (existing) Object.assign(existing, draft);
  else
    stage.steps.push({
      id: uid('n'),
      name: draft.name,
      description: draft.description,
      order: stage.steps.length,
      assets: [],
    });
  w.nodeDraft = null;
  w.error = '';
  syncWizard();
}
function deleteStage(stageId: string) {
  const w = wizard.value;
  const stage = w?.workflow.stages.find((item) => item.id === stageId);
  if (!w || !stage || wizardBusy.value) return;
  structureDeleteOpener = activeElement();
  structureDeleteTarget.value = { stageId, name: stage.name, error: '' };
  focusDialog(structureDeleteDialogElement);
}
function deleteNode(stageId: string, nodeId: string) {
  const w = wizard.value;
  const stage = w?.workflow.stages.find((item) => item.id === stageId);
  const node = stage?.steps.find((item) => item.id === nodeId);
  if (!w || !node || wizardBusy.value) return;
  structureDeleteOpener = activeElement();
  structureDeleteTarget.value = { stageId, nodeId, name: node.name, error: '' };
  focusDialog(structureDeleteDialogElement);
}
function closeStructureDeleteDialog() {
  if (structureDeleting.value) return;
  structureDeleteTarget.value = null;
  const opener = structureDeleteOpener;
  structureDeleteOpener = null;
  nextTick(() => (opener?.isConnected ? opener : wizardDialogElement.value)?.focus());
}
function handleStructureDeleteKeydown(event: KeyboardEvent) {
  handleModalKeydown(event, structureDeleteDialogElement.value);
  if (event.key === 'Escape') closeStructureDeleteDialog();
}
async function confirmStructureDelete() {
  const w = wizard.value;
  const target = structureDeleteTarget.value;
  if (!w || !target || wizardBusy.value) return;
  target.error = wizardStepError(w, 0) || workflowNameError(w.form.name);
  if (target.error) return;
  syncWizard();
  // Keep the displayed draft intact until the complete server save succeeds.
  const draft: Workflow = JSON.parse(JSON.stringify(w.workflow));
  const stage = draft.stages.find((item) => item.id === target.stageId);
  if (!stage) return;
  if (target.nodeId) {
    stage.steps = stage.steps.filter((item) => item.id !== target.nodeId);
    [...stage.steps]
      .sort((a, b) => a.order - b.order)
      .forEach((node, index) => {
        node.order = index;
      });
  } else {
    draft.stages = draft.stages.filter((item) => item.id !== target.stageId);
    [...draft.stages]
      .sort((a, b) => a.order - b.order)
      .forEach((item, index) => {
        item.order = index;
      });
  }
  structureDeleting.value = true;
  target.error = '';
  w.error = '';
  let deleted = false;
  try {
    const saved = await props.workspace.saveWorkflow(draft, {
      name: w.form.scenarioName,
      code: w.form.code,
      description: w.form.scenarioDesc,
      releaseCount: currentScenario.value?.releaseCount,
    });
    if (wizard.value !== w || structureDeleteTarget.value !== target) return;
    if (!target.nodeId && w.stageDraft?.id === target.stageId) w.stageDraft = null;
    if (
      w.nodeDraft?.stageId === target.stageId &&
      (!target.nodeId || w.nodeDraft.id === target.nodeId)
    )
      w.nodeDraft = null;
    applySavedWizard(w, saved);
    deleted = true;
  } catch (cause) {
    target.error = cause instanceof Error ? cause.message : '删除失败，请重试';
  } finally {
    structureDeleting.value = false;
    if (deleted) closeStructureDeleteDialog();
  }
}
function move<T extends { order: number }>(
  items: T[],
  id: string,
  direction: number,
  key: keyof T = 'id' as keyof T,
) {
  const sorted = [...items].sort((a, b) => a.order - b.order);
  const index = sorted.findIndex((item) => String(item[key]) === id);
  const next = index + direction;
  const currentItem = sorted[index];
  const nextItem = sorted[next];
  if (!currentItem || !nextItem) return;
  [currentItem.order, nextItem.order] = [nextItem.order, currentItem.order];
}
function appendCommand(command: Command) {
  const w = wizard.value;
  const id = command._id;
  if (!w || !command || w.workflow.commands.some((item) => item.commandId === id)) return;
  w.workflow.commands.push({
    id: uid('cmd'),
    commandId: id,
    name: command.name,
    description: command.description,
    owner: command.owner,
    developer: command.developer,
    ownerId: command.ownerId,
    developerId: command.developerId,
    ownerDepartment: command.ownerDepartment,
    developerDepartment: command.developerDepartment,
    version: command.version,
  });
  syncWizard();
}
function addCommand(id: string) {
  const w = wizard.value;
  const command = commands.find((item) => item._id === id);
  if (
    !w ||
    !command ||
    wizardBusy.value ||
    w.workflow.commands.some((item) => item.commandId === id)
  )
    return;
  w.error = '';
  appendCommand(command);
}
function openCommandDraft() {
  if (!wizard.value) return;
  wizard.value.error = '';
  wizard.value.commandDraft = {
    name: productCatalogItemPrefix.value ? `/${productCatalogItemPrefix.value}` : '',
    description: '',
    developer: null,
    owner: null,
    dueDate: '',
  };
}
function openAssetDraft(type: AssetType) {
  const w = wizard.value;
  if (!w) return;
  w.error = '';
  w.assetTypeTab = type;
  w.assetDraft = {
    name: productCatalogItemPrefix.value,
    assetType: type,
    description: '',
    developer: null,
    owner: null,
    dueDate: '',
  };
}
function selectDraftAssetType(type: AssetType) {
  const w = wizard.value;
  if (!w?.assetDraft) return;
  w.assetDraft.assetType = type;
  w.assetTypeTab = type;
  w.error = '';
}
function personnelId(person: SkillPlanningUserOption | null) {
  return person?.sAMAccountName || person?.id || '';
}
function personnelLabel(person: SkillPlanningUserOption) {
  return [person.chName, personnelId(person)].filter(Boolean).join(' ') || person.label;
}
function currentLocalDate(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}
async function createCommand() {
  const w = wizard.value;
  const d = w?.commandDraft;
  if (!w || !d || wizardBusy.value) return;
  w.error = '';
  if (!d.developer || !d.owner || !personnelId(d.developer) || !personnelId(d.owner)) {
    w.error = '请通过姓名或工号查询，并从结果中选择开发责任人和责任人';
    return;
  }
  if (!d.description.trim() || !d.dueDate) {
    w.error = '请完整填写 Command 描述、开发责任人、责任人和完成时间';
    return;
  }
  if (d.dueDate < currentLocalDate()) {
    w.error = '计划完成时间不能早于当前日期';
    return;
  }
  const error = validateProductCatalogItemName(
    d.name.trim().replace(/^\//, ''),
    catalogProductName.value,
  );
  if (error) {
    w.error = `Command 名称不符合命名规则：${error}`;
    return;
  }
  const command: Command = {
    _id: uid('rc'),
    productId: productId.value,
    ...d,
    owner: personnelLabel(d.owner),
    developer: personnelLabel(d.developer),
    ownerId: personnelId(d.owner),
    developerId: personnelId(d.developer),
    ownerDepartment: d.owner.deptName,
    developerDepartment: d.developer.deptName,
    name: d.name.trim().startsWith('/') ? d.name.trim() : `/${d.name.trim()}`,
    version: null,
  };
  capabilitySaving.value = true;
  try {
    const saved = await props.workspace.createCapability('Command', command, (created) => {
      if (wizard.value !== w) return;
      if (!commands.some((item) => item._id === created._id)) commands.push(created as Command);
      w.commandDraft = null;
    });
    if (wizard.value !== w) return;
    appendCommand(saved as Command);
  } catch (cause) {
    w.error = cause instanceof Error ? cause.message : 'Command 创建失败';
  } finally {
    capabilitySaving.value = false;
  }
}
function togglePool(id: string) {
  const w = wizard.value;
  const asset = assets.find((item) => item._id === id);
  if (!w || !asset || wizardBusy.value) return;
  w.error = '';
  if (w.poolIds.includes(id)) {
    w.poolIds = w.poolIds.filter((item) => item !== id);
    Object.keys(w.nodeAssetsMap).forEach((key) => {
      w.nodeAssetsMap[key] = (w.nodeAssetsMap[key] || []).filter((item) => item !== id);
    });
  } else w.poolIds.push(id);
  syncWizard();
}
function toggleNodeAsset(nodeId: string, assetId: string) {
  const w = wizard.value;
  if (!w) return;
  const current = w.nodeAssetsMap[nodeId] || [];
  w.nodeAssetsMap[nodeId] = current.includes(assetId)
    ? current.filter((id) => id !== assetId)
    : [...current, assetId];
  syncWizard();
}
async function createAsset() {
  const w = wizard.value;
  const d = w?.assetDraft;
  if (!w || !d || wizardBusy.value) return;
  w.error = '';
  if (!d.developer || !d.owner || !personnelId(d.developer) || !personnelId(d.owner)) {
    w.error = '请通过姓名或工号查询，并从结果中选择开发责任人和责任人';
    return;
  }
  if (!d.description.trim() || !d.dueDate) {
    w.error = '请完整填写资产描述、开发责任人、责任人和完成时间';
    return;
  }
  if (d.dueDate < currentLocalDate()) {
    w.error = '计划完成时间不能早于当前日期';
    return;
  }
  const error = validateProductCatalogItemName(d.name, catalogProductName.value);
  if (error) {
    w.error = `资产名称不符合命名规则：${error}`;
    return;
  }
  const asset: Asset = {
    _id: uid('a'),
    productId: productId.value,
    ...d,
    name: d.name.trim(),
    owner: personnelLabel(d.owner),
    developer: personnelLabel(d.developer),
    ownerId: personnelId(d.owner),
    developerId: personnelId(d.developer),
    ownerDepartment: d.owner.deptName,
    developerDepartment: d.developer.deptName,
    version: null,
    status: 'draft',
  };
  capabilitySaving.value = true;
  try {
    const saved = await props.workspace.createCapability(d.assetType, asset, (created) => {
      if (wizard.value !== w) return;
      if (!assets.some((item) => item._id === created._id)) assets.push(created as Asset);
      w.assetDraft = null;
    });
    if (wizard.value !== w) return;
    w.poolIds.push(saved._id);
    syncWizard();
  } catch (cause) {
    w.error = cause instanceof Error ? cause.message : '资产创建失败';
  } finally {
    capabilitySaving.value = false;
  }
}
</script>

<template>
  <div
    ref="scenarioPageRoot"
    class="scenario-page harness-viewport-page"
    tabindex="-1"
    :inert="scenarioDialog || tagTarget || deleteTarget || wizard ? true : undefined"
    :aria-hidden="scenarioDialog || tagTarget || deleteTarget || wizard ? 'true' : undefined"
  >
    <header class="page-header harness-page-heading">
      <h1 class="harness-page-title">业务场景设计台</h1>
      <p class="harness-page-description">
        围绕业务场景设计工作流，编排环节与节点，配置 Command 入口并集成 Agent 和 Skill。
      </p>
    </header>
    <section class="selector">
      <HarnessSelect
        class="scope-level-select"
        :model-value="scopeLevel"
        aria-label="选择层级"
        :disabled="loading || saving"
        :searchable="false"
        :options="[
          { value: '产品级', label: '产品级' },
          { value: '部门级', label: '部门级' },
        ]"
        @update:model-value="selectLevel($event as '产品级' | '部门级')"
      />
      <span class="selector-divider" aria-hidden="true"></span>
      <HarnessDepartmentPicker
        class="dept-picker"
        :active="props.active"
        :model-value="selectedDeptId"
        :departments="departments"
        :max-level="departmentMaxLevel"
        :disabled="saving"
        @update:model-value="selectDepartment"
      />
      <span v-if="scopeLevel === '产品级' && productOptions.length" class="divider">→</span
      ><HarnessSelect
        v-if="scopeLevel === '产品级' && productOptions.length"
        v-model="productId"
        aria-label="选择产品"
        :disabled="loading || saving"
        @change="selectProduct(productId)"
        :options="[
          { value: '', label: '选产品…' },
          ...productOptions.map((product) => ({ value: product._id, label: product.name })),
        ]"
      />
    </section>
    <p v-if="workspaceError" class="error" role="alert">
      {{ workspaceError }} <button @click="props.workspace.reloadScenes()">重试加载</button>
    </p>
    <p v-if="loading" role="status">
      {{ scopeLevel === '产品级' ? '正在加载部门、产品与场景…' : '正在加载部门与场景…' }}
    </p>
    <section
      class="workspace"
      :inert="!available || loading || saving ? true : undefined"
      :aria-busy="loading || saving"
    >
      <aside class="tree-panel">
        <header>
          场景地图
          <button
            :disabled="!productId || !canEdit"
            :title="
              productId
                ? '新建一级场景'
                : scopeLevel === '产品级'
                  ? '请先选择部门与产品'
                  : '请先选择部门'
            "
            @click="openScenario(null)"
          >
            +
          </button>
        </header>
        <p
          class="tree-sort-hint"
          :class="{
            'sort-failed': sortingFailed,
            'sort-saved': sortingMessage && !sortingFailed && !sortingPending,
          }"
          :role="sortingFailed ? 'alert' : 'status'"
          aria-live="polite"
        >
          {{
            sortingMessage ||
            (draggedScenarioId ? '拖到同级场景之间，松手保存' : '拖动手柄调整同级顺序，自动保存')
          }}
        </p>
        <div class="tree-body" role="tree" aria-label="业务场景地图" @dragend="clearScenarioDrag">
          <p v-if="!productId" class="tree-empty">
            {{ scopeLevel === '产品级' ? '请先在上方选择部门与产品。' : '请先在上方选择部门。' }}
          </p>
          <p v-else-if="!tree().length" class="tree-empty">
            {{ scopeLevel === '产品级' ? '该产品' : '该部门' }}下暂无业务场景，请先创建一级场景。
          </p>
          <template v-else
            ><div v-for="item in tree()" :key="item._id" class="tree-item">
              <div
                class="tree-node"
                :class="[{ active: selectedScenarioId === item._id }, scenarioDragClass(item._id)]"
                :data-scenario-id="item._id"
                role="treeitem"
                tabindex="0"
                :aria-selected="selectedScenarioId === item._id"
                :aria-expanded="children(item._id).length ? !collapsed[item._id] : undefined"
                @click="selectedScenarioId = item._id"
                @keydown.enter="selectedScenarioId = item._id"
                @keydown.space.prevent="selectedScenarioId = item._id"
                @dragover.stop="previewScenarioDrop($event, item)"
                @dragleave.stop="leaveScenarioDrop"
                @drop.stop="dropScenario($event, item)"
              >
                <span
                  class="scenario-drag-handle"
                  :draggable="canSortScenarios"
                  role="img"
                  :aria-label="`拖动排序${item.name}`"
                  title="拖动调整同级顺序"
                  @click.stop
                  @dragstart.stop="startScenarioDrag($event, item)"
                  @dragend.stop="clearScenarioDrag"
                >
                  <svg aria-hidden="true" viewBox="0 0 12 18" fill="currentColor">
                    <circle cx="3" cy="4" r="1.2" />
                    <circle cx="9" cy="4" r="1.2" />
                    <circle cx="3" cy="9" r="1.2" />
                    <circle cx="9" cy="9" r="1.2" />
                    <circle cx="3" cy="14" r="1.2" />
                    <circle cx="9" cy="14" r="1.2" />
                  </svg>
                </span>
                <button
                  class="toggle"
                  :class="{ hidden: !children(item._id).length, collapsed: collapsed[item._id] }"
                  type="button"
                  :aria-label="`${collapsed[item._id] ? '展开' : '收起'}${item.name}`"
                  @click.stop="collapsed[item._id] = !collapsed[item._id]"
                >
                  ▾</button
                ><b class="scenario-name" :title="item.name">{{ item.name }}</b>
                <span class="node-actions" @keydown.stop>
                  <button
                    class="scenario-edit"
                    type="button"
                    :aria-label="`编辑${item.name}`"
                    :title="`编辑${item.name}`"
                    :disabled="saving || !canEdit"
                    @click.stop="openEditScenario(item)"
                    @keydown.stop
                  >
                    <svg
                      aria-hidden="true"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      stroke-width="1.7"
                      stroke-linecap="round"
                      stroke-linejoin="round"
                    >
                      <path d="m16 3 5 5M4 15 16 3a2.1 2.1 0 0 1 5 5L9 20l-6 1z" />
                    </svg>
                  </button>
                  <button
                    v-if="item.level === 1"
                    type="button"
                    :aria-label="`在${item.name}下新建场景`"
                    :title="`在${item.name}下新建场景`"
                    :disabled="!canEdit"
                    @click.stop="openScenario(item._id)"
                  >
                    <svg
                      aria-hidden="true"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      stroke-width="1.7"
                      stroke-linecap="round"
                    >
                      <path d="M12 5v14M5 12h14" />
                    </svg></button
                  ><button
                    class="danger"
                    type="button"
                    :aria-label="`删除${item.name}`"
                    :title="`删除${item.name}`"
                    :disabled="!canEdit"
                    @click.stop="openDeleteDialog(item)"
                  >
                    <svg
                      aria-hidden="true"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      stroke-width="1.7"
                      stroke-linecap="round"
                      stroke-linejoin="round"
                    >
                      <path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5" />
                    </svg></button
                ></span>
              </div>
              <div
                v-if="item.level === 1 && !collapsed[item._id]"
                class="tree-children"
                role="group"
              >
                <div
                  v-for="child in children(item._id)"
                  :key="child._id"
                  class="tree-node child"
                  :class="[
                    { active: selectedScenarioId === child._id },
                    scenarioDragClass(child._id),
                  ]"
                  :data-scenario-id="child._id"
                  role="treeitem"
                  tabindex="0"
                  :aria-selected="selectedScenarioId === child._id"
                  @click="selectedScenarioId = child._id"
                  @keydown.enter="selectedScenarioId = child._id"
                  @keydown.space.prevent="selectedScenarioId = child._id"
                  @dragover.stop="previewScenarioDrop($event, child)"
                  @dragleave.stop="leaveScenarioDrop"
                  @drop.stop="dropScenario($event, child)"
                >
                  <span
                    class="scenario-drag-handle"
                    :draggable="canSortScenarios"
                    role="img"
                    :aria-label="`拖动排序${child.name}`"
                    title="拖动调整同级顺序"
                    @click.stop
                    @dragstart.stop="startScenarioDrag($event, child)"
                    @dragend.stop="clearScenarioDrag"
                  >
                    <svg aria-hidden="true" viewBox="0 0 12 18" fill="currentColor">
                      <circle cx="3" cy="4" r="1.2" />
                      <circle cx="9" cy="4" r="1.2" />
                      <circle cx="3" cy="9" r="1.2" />
                      <circle cx="9" cy="9" r="1.2" />
                      <circle cx="3" cy="14" r="1.2" />
                      <circle cx="9" cy="14" r="1.2" />
                    </svg>
                  </span>
                  <i></i><b class="scenario-name" :title="child.name">{{ child.name }}</b>
                  <span class="node-actions" @keydown.stop>
                    <button
                      class="scenario-edit"
                      type="button"
                      :aria-label="`编辑${child.name}`"
                      :title="`编辑${child.name}`"
                      :disabled="saving || !canEdit"
                      @click.stop="openEditScenario(child)"
                      @keydown.stop
                    >
                      <svg
                        aria-hidden="true"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        stroke-width="1.7"
                        stroke-linecap="round"
                        stroke-linejoin="round"
                      >
                        <path d="m16 3 5 5M4 15 16 3a2.1 2.1 0 0 1 5 5L9 20l-6 1z" />
                      </svg>
                    </button>
                    <button
                      class="danger"
                      type="button"
                      :aria-label="`删除${child.name}`"
                      :title="`删除${child.name}`"
                      :disabled="!canEdit"
                      @click.stop="openDeleteDialog(child)"
                    >
                      <svg
                        aria-hidden="true"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        stroke-width="1.7"
                        stroke-linecap="round"
                        stroke-linejoin="round"
                      >
                        <path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5" />
                      </svg></button
                  ></span>
                </div>
              </div></div
          ></template>
        </div>
      </aside>
      <section class="design-panel">
        <div v-if="!currentScenario" class="empty">
          <b>选择或创建业务场景</b><small>例如：需求开发 → 编解码开发</small>
        </div>
        <template v-else
          ><header class="summary">
            <div>
              <span class="level" :class="`level-${currentScenario.level}`">{{
                currentScenario.level === 1 ? '一级场景 · 业务分组' : '二级场景 · 流程设计'
              }}</span>
              <h2>{{ currentScenario.name }}</h2>
              <p v-if="currentScenario.description">{{ currentScenario.description }}</p>
              <div v-if="currentScenario.level === 1" class="tags">
                <span v-for="tag in currentScenario.tags" :key="tag">#{{ tag }}</span
                ><button :disabled="!canEdit" @click="openTagDialog(currentScenario)">
                  {{ currentScenario.tags.length ? '编辑标签' : '+ 添加标签' }}
                </button>
              </div>
            </div>
            <div
              v-if="currentScenario.level === 2"
              class="summary-actions"
              :class="{ 'summary-actions--paired': !currentWorkflows.length }"
            >
              <button
                class="inherit-workflow-button"
                type="button"
                :disabled="!canEdit || workflowLoading || wizardBusy || inheritanceBusy"
                @click="openInheritanceDialog"
              >
                <svg
                  aria-hidden="true"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="1.8"
                >
                  <path d="M6 4v11a4 4 0 0 0 4 4h8" />
                  <path d="m15 16 3 3-3 3M6 8h7a4 4 0 0 1 4 4v1" />
                  <circle cx="6" cy="4" r="2" />
                </svg>
                继承 Workflow
              </button>
              <button
                v-if="!currentWorkflows.length"
                class="primary start-workflow-button"
                :disabled="!canEdit || workflowLoading || wizardBusy || inheritanceBusy"
                @click="openWizard()"
              >
                <span class="start-workflow-button__plus">+</span>
                <span>开始设计 Workflow</span>
              </button>
            </div>
          </header>
          <div v-if="currentScenario.level === 1" class="empty boxed">
            <b>一级场景为业务分组节点</b
            ><small
              >一级场景不支持直接定义
              Workflow，请在左侧选择或新建下级场景进行流程设计（场景最多两级）。</small
            >
          </div>
          <template v-else
            ><h3>场景 Workflow</h3>
            <div v-if="!currentWorkflows.length" class="empty boxed">
              <b>该场景尚未开始 Workflow 设计</b
              ><small>点击右上角“开始设计 Workflow”，按向导完成规划、Command 与资产集成。</small>
            </div>
            <article
              v-for="workflow in currentWorkflows"
              :key="workflow._id"
              class="workflow-card"
              :data-workflow-id="workflow._id"
            >
              <header>
                <div>
                  <h3>{{ workflow.name || '未命名 Workflow' }}</h3>
                </div>
                <button
                  class="primary"
                  :disabled="!canEdit || workflowLoading || wizardBusy"
                  @click="openWizard(workflow, progress(workflow).next)"
                >
                  {{ progress(workflow).complete ? '查看设计' : '继续设计' }}
                </button>
              </header>
              <div class="progress">
                <button
                  v-for="(label, i) in wizardSteps"
                  :key="label"
                  :class="progress(workflow).states[i]"
                  :disabled="!canEdit"
                  @click="openWizard(workflow, i)"
                >
                  <b>{{ i + 1 }}</b>
                  <span>{{ label }}</span>
                </button>
              </div>
              <div class="config-grid">
                <section>
                  <header>
                    Workflow 资产池 <small>{{ workflow.assets.length }} 个</small>
                  </header>
                  <button
                    v-if="!workflow.assets.length"
                    class="empty-link"
                    :disabled="!canEdit"
                    @click="openWizard(workflow, 3)"
                  >
                    尚未配置 Agent / Skill 资产池
                  </button>
                  <div v-else class="chips">
                    <span v-for="item in workflow.assets" :key="item.assetId"
                      ><b class="asset-type-label" :data-type="item.type">{{ item.type }}</b
                      >{{ assetById.get(item.assetId)?.name || '未找到资产' }}
                      <i
                        v-if="assetById.get(item.assetId)?.packageReady === true"
                        class="asset-package-status"
                        role="img"
                        title="资源包已就绪"
                        aria-label="资源包已就绪"
                        >✓</i
                      ></span
                    >
                  </div>
                </section>
                <section>
                  <header>
                    Command 入口 <small>{{ workflow.commands.length }} 个</small>
                  </header>
                  <button
                    v-if="!workflow.commands.length"
                    class="empty-link"
                    :disabled="!canEdit"
                    @click="openWizard(workflow, 2)"
                  >
                    尚未设计 Command 入口
                  </button>
                  <div v-else class="commands">
                    <div v-for="command in workflow.commands" :key="command.id">
                      <span class="command-name-line">
                        <code :title="command.name">{{ command.name }}</code>
                        <i
                          v-if="command.version?.trim()"
                          class="asset-package-status"
                          role="img"
                          :title="`已有发布版本：${command.version}`"
                          :aria-label="`已有发布版本：${command.version}`"
                          >✓</i
                        >
                      </span>
                      <span
                        v-if="command.description?.trim()"
                        class="command-description"
                        :title="command.description"
                        >{{ command.description }}</span
                      >
                    </div>
                  </div>
                </section>
              </div>
              <header class="stage-title">
                环节与节点 <small>{{ workflow.stages.length }} 个环节</small>
              </header>
              <button
                v-if="!workflow.stages.length"
                class="empty-link"
                :disabled="!canEdit"
                @click="openWizard(workflow, 1)"
              >
                尚未编排环节与节点，点击开始
              </button>
              <div v-else class="pipeline">
                <template
                  v-for="(stage, index) in [...workflow.stages].sort((a, b) => a.order - b.order)"
                  :key="stage.id"
                  ><i v-if="index" class="arrow">→</i>
                  <section class="stage" :style="{ '--accent': accents[index % accents.length] }">
                    <h4>{{ stage.name }}</h4>
                    <div
                      v-for="node in [...stage.steps].sort((a, b) => a.order - b.order)"
                      :key="node.id"
                      class="stage-node"
                    >
                      <b>{{ node.name }}</b><span v-for="asset in node.assets" :key="asset.assetId"
                        ><b>{{ asset.type }}</b
                        >{{
                          assets.find((a) => a._id === asset.assetId)?.name || '未找到资产'
                        }}</span
                      >
                    </div>
                  </section></template
                >
              </div>
            </article></template
          ></template
        >
      </section>
    </section>
  </div>

  <div v-if="scenarioDialog" class="modal scenario-modal">
    <form
      ref="scenarioDialogElement"
      class="dialog scenario-editor"
      role="dialog"
      aria-modal="true"
      :aria-label="scenarioDialogTitle"
      tabindex="-1"
      @submit.prevent="saveScenario"
      @keydown="handleScenarioDialogKeydown"
    >
      <header class="editor-header">
        <span class="editor-icon" aria-hidden="true">
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="1.7"
            stroke-linecap="round"
            stroke-linejoin="round"
          >
            <rect x="8" y="3" width="8" height="6" rx="1.5" />
            <path d="M12 9v5M5 17v-3h14v3" />
            <rect x="2" y="17" width="6" height="4" rx="1" />
            <rect x="16" y="17" width="6" height="4" rx="1" />
          </svg>
        </span>
        <div class="editor-heading">
          <h2>{{ scenarioDialogTitle }}</h2>
          <p>
            {{
              scenarioDialog.editingScenario
                ? scenarioDialog.editingScenario.level === 1
                  ? '修改一级场景名称，下级场景保持归属'
                  : '修改二级场景名称，保留所属一级场景及工作流配置'
                : scenarioDialog.parentId
                  ? '细化业务场景，为工作流设计做好准备'
                  : '定义业务场景，让团队的工作流有序展开'
            }}
          </p>
        </div>
        <button
          class="editor-close"
          type="button"
          :aria-label="scenarioDialog.editingScenario ? '关闭编辑场景' : '关闭新建场景'"
          @click="closeScenarioDialog"
        >
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="1.7"
            stroke-linecap="round"
          >
            <path d="m6 6 12 12M18 6 6 18" />
          </svg>
        </button>
      </header>
      <div class="editor-body">
        <p v-if="scenarioError" class="form-error" role="alert">{{ scenarioError }}</p>
        <label class="editor-field">
          <span>场景名称 <span class="required-mark" aria-hidden="true">*</span></span>
          <input v-model="scenarioForm.name" required placeholder="例如：需求开发" />
        </label>
        <label
          v-if="scenarioDialog.parentId && !scenarioDialog.editingScenario"
          class="editor-field"
        >
          <span>场景编码 <span class="required-mark" aria-hidden="true">*</span></span>
          <input v-model="scenarioForm.code" maxlength="64" required placeholder="请输入场景编码" />
          <small class="catalog-prefix-warning">
            该编码将作为发布的 Extension 名称：{{
              productCatalogItemPrefix
                ? `建议以 ${productCatalogItemPrefix} 开头，`
                : suggestedProductCatalogItemPrefix
                  ? `建议使用“${suggestedProductCatalogItemPrefix}”作为名称前缀，`
                  : ''
            }}仅使用小写字母、数字和连字符。
          </small>
        </label>
        <fieldset v-else-if="!scenarioDialog.editingScenario" class="editor-tags">
          <legend>场景标签 <span>可多选</span></legend>
          <div class="tag-picker-meta">
            <span>选择标签，便于分类和查找场景</span>
            <span class="selection-count" role="status"
              >已选 <b>{{ scenarioForm.tags.length }}</b> 项</span
            >
          </div>
          <div class="tag-picker">
            <div class="tag-search">
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="1.7"
                stroke-linecap="round"
              >
                <circle cx="10.5" cy="10.5" r="6.5" />
                <path d="m16 16 4 4" />
              </svg>
              <input
                v-model="tagSearch"
                type="search"
                aria-label="搜索场景标签"
                placeholder="搜索标签…"
                @keydown.enter.prevent
              />
            </div>
            <div class="tag-choices">
              <button
                v-for="tag in filteredTags"
                :key="tag"
                type="button"
                class="tag-choice"
                :class="{ checked: scenarioForm.tags.includes(tag) }"
                :aria-pressed="scenarioForm.tags.includes(tag)"
                @click="toggleFormTag(tag)"
              >
                <span class="tag-check" aria-hidden="true">{{
                  scenarioForm.tags.includes(tag) ? '✓' : ''
                }}</span>
                <span>{{ tag }}</span>
              </button>
              <p v-if="!filteredTags.length" class="tag-empty">
                {{ tagSearch.trim() ? '未找到匹配的标签' : '暂无可选标签' }}
              </p>
            </div>
          </div>
        </fieldset>
        <label v-if="!scenarioDialog.editingScenario" class="editor-field">
          <span>场景说明 <span class="optional-mark">选填</span></span>
          <textarea
            v-model="scenarioForm.description"
            rows="3"
            placeholder="描述场景目标、输入输出和业务边界"
          ></textarea>
        </label>
      </div>
      <footer class="editor-footer">
        <span class="editor-footer-note">{{
          scenarioDialog.editingScenario ? '保存后更新场景名称' : '创建后可继续完善场景配置'
        }}</span>
        <button type="button" @click="closeScenarioDialog">取消</button>
        <button class="primary" type="submit" :disabled="saving">
          {{ scenarioDialog.editingScenario ? '保存' : '创建' }}
        </button>
      </footer>
    </form>
  </div>
  <div v-if="tagTarget" class="modal scenario-modal">
    <section
      ref="tagDialogElement"
      class="dialog scenario-editor tag-editor"
      role="dialog"
      aria-modal="true"
      aria-label="场景标签"
      tabindex="-1"
      @keydown="handleTagDialogKeydown"
    >
      <header class="editor-header">
        <span class="editor-icon" aria-hidden="true">
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="1.7"
            stroke-linecap="round"
            stroke-linejoin="round"
          >
            <path d="M3 4h8l10 10-7 7L3 10V4Z" />
            <circle cx="7.5" cy="8" r="1" />
          </svg>
        </span>
        <div class="editor-heading">
          <h2>场景标签</h2>
          <p>{{ tagTarget.name }}</p>
        </div>
        <button
          class="editor-close"
          type="button"
          aria-label="关闭场景标签"
          @click="closeTagDialog"
        >
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="1.7"
            stroke-linecap="round"
          >
            <path d="m6 6 12 12M18 6 6 18" />
          </svg>
        </button>
      </header>
      <div class="editor-body">
        <fieldset class="editor-tags">
          <legend>场景标签 <span>可多选</span></legend>
          <div class="tag-picker-meta">
            <span>选择标签，便于分类和查找场景</span>
            <span class="selection-count" role="status"
              >已选 <b>{{ tagTarget.tags.length }}</b> 项</span
            >
          </div>
          <div class="tag-picker">
            <div class="tag-search">
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="1.7"
                stroke-linecap="round"
              >
                <circle cx="10.5" cy="10.5" r="6.5" />
                <path d="m16 16 4 4" />
              </svg>
              <input
                v-model="tagSearch"
                type="search"
                aria-label="搜索场景标签"
                placeholder="搜索标签…"
              />
            </div>
            <div class="tag-choices">
              <button
                v-for="tag in filteredTags"
                :key="tag"
                type="button"
                class="tag-choice"
                :class="{ checked: tagTarget.tags.includes(tag) }"
                :aria-pressed="tagTarget.tags.includes(tag)"
                :aria-disabled="saving"
                @click="toggleScenarioTag(tag)"
              >
                <span class="tag-check" aria-hidden="true">{{
                  tagTarget.tags.includes(tag) ? '✓' : ''
                }}</span>
                <span>{{ tag }}</span>
              </button>
              <p v-if="!filteredTags.length" class="tag-empty">
                {{ tagSearch.trim() ? '未找到匹配的标签' : '暂无可选标签' }}
              </p>
            </div>
          </div>
        </fieldset>
      </div>
      <footer class="editor-footer">
        <span class="editor-footer-note">{{ saving ? '正在保存…' : '选择后自动保存' }}</span>
        <button class="primary" type="button" @click="closeTagDialog">完成</button>
      </footer>
    </section>
  </div>
  <div v-if="deleteTarget" class="modal">
    <section
      ref="deleteDialogElement"
      class="dialog small center"
      role="dialog"
      aria-modal="true"
      aria-label="删除场景"
      tabindex="-1"
      @keydown="handleDeleteDialogKeydown"
    >
      <template v-if="children(deleteTarget._id).length">
        <h2>无法删除</h2>
        <p>
          「{{ deleteTarget.name }}」下有
          {{ children(deleteTarget._id).length }} 个下级场景，请先删除下级场景后再删除该场景。
        </p>
        <footer><button @click="closeDeleteDialog">知道了</button></footer></template
      ><template v-else>
        <h2>删除场景</h2>
        <p>
          确认删除场景「<b>{{ deleteTarget.name }}</b
          >」？<template v-if="workflows.some((item) => item.scenarioId === deleteTarget?._id)"
            >关联的 Workflow 也会一并删除，</template
          >场景下的资产绑定、资产池和规划记录会一并删除，资产本身保留。已发布 Extension
          的场景需先处理 Extension。该操作不可恢复。
        </p>
        <footer>
          <button class="danger-btn" @click="deleteScenario">确认删除</button
          ><button @click="closeDeleteDialog">取消</button>
        </footer></template
      >
    </section>
  </div>
  <WorkflowInheritanceDialog
    :open="inheritanceOpen"
    :busy="inheritanceBusy"
    :error="inheritanceError"
    :target-configuration="inheritanceTargetConfiguration"
    :load-page="loadInheritancePage"
    @close="closeInheritanceDialog"
    @confirm="confirmWorkflowInheritance"
  />
  <Teleport to="body">
    <div v-if="wizard" class="modal harness-workspace-overlay">
      <section
        ref="wizardDialogElement"
        class="dialog wizard"
        role="dialog"
        aria-modal="true"
        aria-label="Workflow 设计"
        :inert="wizardBusy || structureDeleteTarget ? true : undefined"
        :aria-hidden="structureDeleteTarget ? 'true' : undefined"
        :aria-busy="wizardBusy"
        tabindex="-1"
        @keydown="handleWizardKeydown"
        @wheel="handleWizardWheel"
      >
        <header>
          <h2>Workflow 设计</h2>
          <button
            class="close"
            type="button"
            aria-label="关闭 Workflow 设计"
            :disabled="wizardBusy"
            @click="closeWizard"
          >
            ×
          </button>
        </header>
        <nav aria-label="Workflow 设计步骤">
          <template v-for="(label, i) in wizardSteps" :key="label"
            ><i
              v-if="i"
              :class="{
                reached:
                  i <= wizard.maxReached || progress(wizard.workflow).states[i - 1] === 'done',
              }"
            ></i
            ><button
              :class="{ current: i === wizard.step }"
              :aria-current="i === wizard.step ? 'step' : undefined"
              :disabled="!canGoStep(i)"
              @click="goStep(i)"
            >
              <b>{{ i + 1 }}</b><span>{{ label }}</span>
            </button></template
          >
        </nav>
        <section
          v-if="wizard.step === 0"
          class="wizard-page"
          aria-label="业务场景分析"
          tabindex="-1"
        >
          <p class="hint">
            先对齐业务场景：明确场景目标、输入输出与业务边界，后续 Workflow 与资产都围绕它展开。带 *
            为必填项。
          </p>
          <label
            ><span>场景名称 <span class="required-mark" aria-hidden="true">*</span></span
            ><input v-model="wizard.form.scenarioName" required /><small
              >与场景管理同步；改名会同步更新关联资产的场景名称。</small
            ></label
          ><label
            ><span>场景编码 <span class="required-mark" aria-hidden="true">*</span></span
            ><input
              v-model="wizard.form.code"
              required
              maxlength="64"
              :readonly="!!currentScenario?.releaseCount"
              placeholder="请输入场景编码"
            /><small v-if="currentScenario?.releaseCount"
              >该场景已发布过版本，编码已锁定不可修改。</small
            ><small v-else class="catalog-prefix-warning">
              该编码将作为发布的 Extension 名称：{{
                productCatalogItemPrefix
                  ? `建议以 ${productCatalogItemPrefix} 开头，`
                  : suggestedProductCatalogItemPrefix
                    ? `建议使用“${suggestedProductCatalogItemPrefix}”作为名称前缀，`
                    : ''
              }}仅使用小写字母、数字和连字符。</small
            ></label
          ><label
            >场景说明与目标<textarea v-model="wizard.form.scenarioDesc" rows="5"></textarea>
          </label>
        </section>
        <section
          v-else-if="wizard.step === 1"
          class="wizard-page"
          aria-label="Workflow 规划"
          tabindex="-1"
        >
          <p class="hint">
            规划 Workflow 基本信息，并编排「环节 → 节点」：环节是逻辑分组，节点是绑定 Agent / Skill
            的原子执行单元。
          </p>
          <div class="two">
            <label
              ><span>流程名称 <span class="required-mark" aria-hidden="true">*</span></span
              ><input
                v-model="wizard.form.name"
                aria-label="流程名称"
                required
                :placeholder="`例如：${wizard.form.scenarioName.trim()}工作流`" /></label
            ><label>流程说明<input v-model="wizard.form.description" /></label>
          </div>
          <h4>
            环节与节点
            <small
              >{{ wizard.workflow.stages.length }} 个环节 ·
              {{ wizard.workflow.stages.flatMap((s) => s.steps).length }} 个节点，按顺序执行</small
            >
          </h4>
          <p v-if="!wizard.workflow.stages.length && !wizard.stageDraft" class="hint">
            尚未定义环节，点击下方“添加环节”开始编排。
          </p>
          <div
            v-for="stage in [...wizard.workflow.stages].sort((a, b) => a.order - b.order)"
            :key="stage.id"
            class="edit-stage"
          >
            <header>
              <div class="structure-heading">
                <span
                  class="structure-icon stage-structure-icon"
                  data-structure-icon="stage"
                  aria-hidden="true"
                >
                  <svg viewBox="0 0 24 24" fill="none">
                    <path d="m12 3 8 4-8 4-8-4 8-4Z" />
                    <path d="m4 12 8 4 8-4M4 17l8 4 8-4" />
                  </svg>
                </span>
                <div class="structure-info">
                  <b :title="stage.name">{{ stage.name }}</b>
                  <small v-if="stage.description" :title="stage.description">{{
                    stage.description
                  }}</small>
                </div>
              </div>
              <span
                ><button @click="move(wizard.workflow.stages, stage.id, -1)">↑</button
                ><button @click="move(wizard.workflow.stages, stage.id, 1)">↓</button
                ><button
                  @click="
                    wizard.stageDraft = {
                      id: stage.id,
                      name: stage.name,
                      description: stage.description,
                    };
                    wizard.nodeDraft = null;
                  "
                >
                  编辑</button
                ><button @click="deleteStage(stage.id)">删除</button></span
              >
            </header>
            <div class="nodes">
              <div
                v-for="node in [...stage.steps].sort((a, b) => a.order - b.order)"
                :key="node.id"
                class="node-item"
              >
                <div class="node-row">
                  <div class="structure-heading">
                    <span
                      class="structure-icon node-structure-icon"
                      data-structure-icon="node"
                      aria-hidden="true"
                    >
                      <svg viewBox="0 0 24 24" fill="none">
                        <circle cx="7" cy="7" r="2" />
                        <circle cx="17" cy="12" r="2" />
                        <circle cx="7" cy="17" r="2" />
                        <path d="m9 8 6 3M9 16l6-3" />
                      </svg>
                    </span>
                    <div class="structure-info">
                      <b :title="node.name">{{ node.name }}</b>
                      <small v-if="node.description" :title="node.description">{{
                        node.description
                      }}</small>
                    </div>
                  </div>
                  <span
                    ><button @click="move(stage.steps, node.id, -1)">↑</button
                    ><button @click="move(stage.steps, node.id, 1)">↓</button
                    ><button
                      @click="
                        wizard.nodeDraft = {
                          stageId: stage.id,
                          id: node.id,
                          name: node.name,
                          description: node.description,
                        };
                        wizard.stageDraft = null;
                      "
                    >
                      编辑</button
                    ><button @click="deleteNode(stage.id, node.id)">删除</button></span
                  >
                </div>
                <div v-if="wizard.nodeDraft?.id === node.id" class="inline structure-draft">
                  <input v-model="wizard.nodeDraft.name" placeholder="节点名称" /><input
                    v-if="!props.workspace.isHttp"
                    v-model="wizard.nodeDraft.description"
                    placeholder="节点说明（可选）"
                  />
                  <div class="structure-draft-actions">
                    <button class="primary" @click="saveNode">保存节点</button>
                    <button @click="wizard.nodeDraft = null">取消</button>
                  </div>
                </div>
              </div>
              <div
                v-if="wizard.nodeDraft?.stageId === stage.id && !wizard.nodeDraft.id"
                class="inline structure-draft"
              >
                <input v-model="wizard.nodeDraft.name" placeholder="节点名称" /><input
                  v-if="!props.workspace.isHttp"
                  v-model="wizard.nodeDraft.description"
                  placeholder="节点说明（可选）"
                />
                <div class="structure-draft-actions">
                  <button class="primary" @click="saveNode">添加节点</button>
                  <button @click="wizard.nodeDraft = null">取消</button>
                </div>
              </div>
              <button
                v-if="wizard.nodeDraft?.stageId !== stage.id"
                @click="
                  wizard.nodeDraft = { stageId: stage.id, name: '', description: '' };
                  wizard.stageDraft = null;
                "
              >
                + 添加节点
              </button>
            </div>
            <div v-if="wizard.stageDraft?.id === stage.id" class="inline structure-draft">
              <input
                v-model="wizard.stageDraft.name"
                placeholder="环节名称"
                @keyup.enter="saveStage"
              /><input
                v-if="!props.workspace.isHttp"
                v-model="wizard.stageDraft.description"
                placeholder="环节说明（可选）"
              />
              <div class="structure-draft-actions">
                <button class="primary" @click="saveStage">保存环节</button>
                <button @click="wizard.stageDraft = null">取消</button>
              </div>
            </div>
          </div>
          <div v-if="wizard.stageDraft && !wizard.stageDraft.id" class="inline structure-draft">
            <input v-model="wizard.stageDraft.name" placeholder="环节名称" /><input
              v-if="!props.workspace.isHttp"
              v-model="wizard.stageDraft.description"
              placeholder="环节说明（可选）"
            />
            <div class="structure-draft-actions">
              <button class="primary" @click="saveStage">添加环节</button>
              <button @click="wizard.stageDraft = null">取消</button>
            </div>
          </div>
          <button
            v-if="!wizard.stageDraft"
            class="primary add-stage-trigger"
            @click="
              wizard.stageDraft = { name: '', description: '' };
              wizard.nodeDraft = null;
            "
          >
            + 添加环节
          </button>
        </section>
        <section
          v-else-if="wizard.step === 2"
          class="wizard-page"
          aria-label="Command 入口"
          tabindex="-1"
        >
          <p class="hint">
            Command 在 Agent 中通过 / 触发；从资产清单中选择或新定义，参数与正文由流水线发布后回填。
          </p>
          <p class="main-hint">
            <b>主入口建议：</b>建议选择一个包含 <code>e2e</code> 的 Command 作为流程主入口，例如
            <code>/{{ productCatalogItemPrefix }}e2e-codec</code>。
          </p>
          <p
            v-if="
              wizard.workflow.commands.length &&
              !hasMainEntry(wizard.workflow.commands, currentProduct?.name || '')
            "
            class="hint"
            role="status"
          >
            建议添加 e2e 主入口 Command，当前配置仍可继续保存。
          </p>
          <p v-if="!wizard.workflow.commands.length" class="hint">尚未选择 Command 入口。</p>
          <div v-for="command in wizard.workflow.commands" :key="command.id" class="command-row">
            <div class="command-details">
              <span class="command-name-line">
                <code :title="command.name">{{ command.name }}</code>
                <i
                  v-if="command.version?.trim()"
                  class="asset-package-status"
                  role="img"
                  :title="`已有发布版本：${command.version}`"
                  :aria-label="`已有发布版本：${command.version}`"
                  >✓</i
                >
              </span>
              <p v-if="command.description?.trim()" :title="command.description">
                {{ command.description }}
              </p>
            </div>
            <button
              type="button"
              class="command-remove"
              @click="
                wizard.workflow.commands = wizard.workflow.commands.filter(
                  (c) => c.id !== command.id,
                );
                syncWizard();
              "
            >
              删除
            </button>
          </div>
          <h4>从资产清单中选择或新定义</h4>
          <WorkflowCapabilityPicker
            :key="`command-${productId}`"
            :types="['Command']"
            :scope-level="scopeLevel"
            :local-options="localCommandOptions"
            :selected-ids="wizard.workflow.commands.map((item) => item.commandId)"
            :query="props.workspace.queryCapabilityOptions"
            @select="selectCapability"
          />
          <div v-if="wizard.commandDraft" class="inline form capability-create-form">
            <div class="capability-create-heading">自定义 Command</div>
            <div class="capability-create-fields">
              <label>
                Command 名称 *
                <input v-model="wizard.commandDraft.name" placeholder="请输入 Command 名称" />
                <span class="capability-field-hint catalog-prefix-warning">
                  {{
                    productCatalogItemPrefix
                      ? `建议以 ${productCatalogItemPrefix} 开头，`
                      : suggestedProductCatalogItemPrefix
                        ? `建议使用“${suggestedProductCatalogItemPrefix}”作为名称前缀，`
                        : ''
                  }}仅使用小写字母、数字和连字符。
                </span>
              </label>
              <label>
                描述 *
                <textarea
                  v-model="wizard.commandDraft.description"
                  placeholder="请输入描述"
                  rows="3"
                />
              </label>
              <WorkflowPersonPicker
                :query-users="props.workspace.isHttp ? props.workspace.queryDesignUsers : undefined"
                v-model="wizard.commandDraft.developer"
                label="开发责任人 *"
              />
              <WorkflowPersonPicker
                :query-users="props.workspace.isHttp ? props.workspace.queryDesignUsers : undefined"
                v-model="wizard.commandDraft.owner"
                label="责任人 *"
              />
              <label>
                计划完成时间 *
                <input
                  v-model="wizard.commandDraft.dueDate"
                  type="date"
                  :min="currentLocalDate()"
                />
              </label>
              <p class="capability-field-hint">参数与正文由流水线发布后回填。</p>
            </div>
            <p v-if="wizard.error" class="capability-create-error" role="alert">
              {{ wizard.error }}
            </p>
            <div class="capability-create-actions">
              <button class="primary" @click="createCommand">创建并加入资产清单</button>
              <button
                @click="
                  wizard.commandDraft = null;
                  wizard.error = '';
                "
              >
                取消
              </button>
            </div>
          </div>
          <button v-else class="create-command-trigger" @click="openCommandDraft">
            + 新定义 Command
          </button>
        </section>
        <section v-else class="wizard-page" aria-label="Skill / Agent 集成" tabindex="-1">
          <p class="hint">
            先圈定该 Workflow 可用的 Agent / Skill 资产池，再逐节点从池中分配执行资产。
          </p>
          <h4>
            Workflow 资产池
            <small>{{ wizard.poolIds.length }} 个已选 · 移出资产池会同时解除相关节点的绑定</small>
          </h4>
          <div class="chips">
            <span
              v-for="id in wizard.poolIds"
              :key="id"
              class="asset-chip"
              :data-asset-type="assets.find((a) => a._id === id)?.assetType"
              ><b
                class="asset-type-label"
                :data-type="assets.find((a) => a._id === id)?.assetType"
                >{{ assets.find((a) => a._id === id)?.assetType }}</b
              >{{ assets.find((a) => a._id === id)?.name
              }}<button @click="togglePool(id)">×</button></span
            >
          </div>
          <WorkflowCapabilityPicker
            :key="`asset-${productId}`"
            :types="['Agent', 'Skill']"
            :scope-level="scopeLevel"
            :local-options="localAssetOptions"
            :selected-ids="wizard.poolIds"
            :query="props.workspace.queryCapabilityOptions"
            @select="selectCapability"
            @type-change="
              (type) => {
                if (type !== 'Command') wizard!.assetTypeTab = type;
              }
            "
          />
          <div v-if="wizard.assetDraft" class="inline form capability-create-form">
            <div class="capability-create-heading">自定义 Agent / Skill</div>
            <div class="capability-create-fields">
              <div class="capability-type-field">
                <span>资产类型</span>
                <div class="capability-type-picker" role="group" aria-label="资产类型">
                  <button
                    v-for="type in ['Agent', 'Skill'] as const"
                    :key="type"
                    type="button"
                    :aria-pressed="wizard.assetDraft.assetType === type"
                    @click="selectDraftAssetType(type)"
                  >
                    {{ type }}
                  </button>
                </div>
              </div>
              <label>
                {{ wizard.assetDraft.assetType }} 名称 *
                <input
                  v-model="wizard.assetDraft.name"
                  :placeholder="`请输入 ${wizard.assetDraft.assetType} 名称`"
                />
                <span class="capability-field-hint catalog-prefix-warning">
                  {{
                    productCatalogItemPrefix
                      ? `建议以 ${productCatalogItemPrefix} 开头，`
                      : suggestedProductCatalogItemPrefix
                        ? `建议使用“${suggestedProductCatalogItemPrefix}”作为名称前缀，`
                        : ''
                  }}仅使用小写字母、数字和连字符。
                </span>
              </label>
              <label>
                描述 *
                <textarea
                  v-model="wizard.assetDraft.description"
                  placeholder="请输入描述"
                  rows="3"
                />
              </label>
              <WorkflowPersonPicker
                :query-users="props.workspace.isHttp ? props.workspace.queryDesignUsers : undefined"
                :key="`developer-${wizard.assetDraft.assetType}`"
                v-model="wizard.assetDraft.developer"
                label="开发责任人 *"
              />
              <WorkflowPersonPicker
                :query-users="props.workspace.isHttp ? props.workspace.queryDesignUsers : undefined"
                :key="`owner-${wizard.assetDraft.assetType}`"
                v-model="wizard.assetDraft.owner"
                label="责任人 *"
              />
              <label>
                计划完成时间 *
                <input v-model="wizard.assetDraft.dueDate" type="date" :min="currentLocalDate()" />
              </label>
              <p class="capability-field-hint">资产内容由流水线发布后回填。</p>
            </div>
            <p v-if="wizard.error" class="capability-create-error" role="alert">
              {{ wizard.error }}
            </p>
            <div class="capability-create-actions">
              <button class="primary" @click="createAsset">创建并加入资产清单</button>
              <button
                @click="
                  wizard.assetDraft = null;
                  wizard.error = '';
                "
              >
                取消
              </button>
            </div>
          </div>
          <div v-else class="capability-create-entry">
            <button type="button" @click="openAssetDraft('Agent')">+ 自定义 Agent</button>
            <button type="button" @click="openAssetDraft('Skill')">+ 自定义 Skill</button>
          </div>
          <h4>节点资产分配 <small>候选来自上方资产池的勾选结果</small></h4>
          <p v-if="!wizard.workflow.stages.flatMap((s) => s.steps).length" class="hint">
            该 Workflow 尚未定义节点。
          </p>
          <div
            v-for="stage in [...wizard.workflow.stages].sort((a, b) => a.order - b.order)"
            :key="stage.id"
            class="assignment"
          >
            <b :title="stage.name">{{ stage.name }}</b>
            <small
              v-if="stage.description"
              class="assignment-description"
              :title="stage.description"
              >{{ stage.description }}</small
            >
            <div v-for="node in [...stage.steps].sort((a, b) => a.order - b.order)" :key="node.id">
              <strong :title="node.name">{{ node.name }}</strong>
              <small
                v-if="node.description"
                class="assignment-description"
                :title="node.description"
                >{{ node.description }}</small
              >
              <div class="chips">
                <span
                  v-for="id in wizard.nodeAssetsMap[node.id] || []"
                  :key="id"
                  class="asset-chip"
                  :data-asset-type="assets.find((a) => a._id === id)?.assetType"
                  ><b
                    class="asset-type-label"
                    :data-type="assets.find((a) => a._id === id)?.assetType"
                    >{{ assets.find((a) => a._id === id)?.assetType }}</b
                  >{{ assets.find((a) => a._id === id)?.name
                  }}<button @click="toggleNodeAsset(node.id, id)">×</button></span
                >
              </div>
              <HarnessSelect
                :aria-label="`为${node.name}分配资产`"
                v-if="
                  wizard.poolIds.some((id) => !(wizard?.nodeAssetsMap[node.id] || []).includes(id))
                "
                @change="toggleNodeAsset(node.id, $event)"
                placeholder="+ 从资产池添加…"
                :options="[
                  ...wizard.poolIds
                    .filter((id) => !(wizard?.nodeAssetsMap[node.id] || []).includes(id))
                    .map((id) => ({
                      value: id,
                      label: assets.find((a) => a._id === id)?.name || '未找到资产',
                      tag: assets.find((a) => a._id === id)?.assetType,
                    })),
                ]"
              /><small v-else-if="!(wizard.nodeAssetsMap[node.id] || []).length">未分配资产</small>
            </div>
          </div>
        </section>
        <footer class="wizard-footer">
          <button
            v-if="props.workspace.isHttp && wizard.error"
            type="button"
            :disabled="wizardBusy"
            @click="dismissWizard"
          >
            放弃未保存修改
          </button>
          <div class="wizard-save-feedback">
            <span class="error">{{
              (wizard.step === 2 && wizard.commandDraft) || (wizard.step === 3 && wizard.assetDraft)
                ? ''
                : wizard.error
            }}</span>
            <span
              class="wizard-save-status"
              :class="{ pending: wizardHasChanges || wizard.error }"
              role="status"
              >{{ wizardSaveStatus }}</span
            >
          </div>
          <span>
            <button type="button" :disabled="wizardBusy" @click="saveCurrentDesign">保存</button>
            <button :disabled="wizardBusy || wizard.step === 0" @click="goStep(wizard.step - 1)">
              上一步</button
            ><button class="primary" :disabled="wizardBusy" @click="goNext">
              {{ wizardBusy ? '正在保存…' : wizard.step === 3 ? '完成设计' : '下一步' }}
            </button></span
          >
        </footer>
      </section>
    </div>
  </Teleport>
  <Teleport to="body">
    <div
      v-if="wizard && structureDeleteTarget"
      class="modal structure-delete-modal harness-workspace-overlay"
    >
      <section
        ref="structureDeleteDialogElement"
        class="dialog small structure-delete-dialog"
        role="dialog"
        aria-modal="true"
        :aria-label="structureDeleteTarget.nodeId ? '删除节点' : '删除环节'"
        aria-describedby="structure-delete-description"
        :aria-busy="structureDeleting"
        tabindex="-1"
        @keydown="handleStructureDeleteKeydown"
      >
        <h2>{{ structureDeleteTarget.nodeId ? '删除节点' : '删除环节' }}</h2>
        <p id="structure-delete-description">
          确认删除{{ structureDeleteTarget.nodeId ? '节点' : '环节' }}「<b>{{
            structureDeleteTarget.name
          }}</b
          >」？
          {{
            structureDeleteTarget.nodeId
              ? '相关资产绑定和规划记录会一并删除，资产本身保留。'
              : '其下节点及相关资产绑定、规划记录会一并删除，资产本身保留。'
          }}
        </p>
        <p v-if="structureDeleteTarget.error" class="form-error" role="alert">
          {{ structureDeleteTarget.error }}
        </p>
        <footer>
          <button type="button" :disabled="structureDeleting" @click="closeStructureDeleteDialog">
            取消
          </button>
          <button
            class="danger-btn"
            type="button"
            :disabled="structureDeleting"
            @click="confirmStructureDelete"
          >
            {{ structureDeleting ? '正在删除…' : '确认删除' }}
          </button>
        </footer>
      </section>
    </div>
  </Teleport>
</template>

<style scoped>
.scenario-page,
.scenario-page *,
.modal,
.modal * {
  box-sizing: border-box;
}
.scenario-page button,
.modal button {
  font: inherit;
}
.scenario-page button:not(:disabled),
.modal button:not(:disabled) {
  cursor: pointer;
}
.scenario-page {
  --blue: #2563eb;
  --line: #e5e7eb;
  --muted: #6b7280;
  color: #111827;
  background: transparent;
  min-height: 100%;
  padding: 0;
  font:
    14px -apple-system,
    BlinkMacSystemFont,
    'Segoe UI',
    sans-serif;
}
.page-header {
  margin-bottom: 1.5rem;
}
.page-header h1 {
  margin: 0.25rem 0 0.4rem;
  font-size: 30px;
  font-weight: 700;
  letter-spacing: -0.02em;
}
.page-header p,
.summary p {
  color: var(--muted);
  margin: 0;
}
.selector,
.tree-panel,
.design-panel {
  background: #fff;
  border: 1px solid var(--line);
  border-radius: 14px;
  box-shadow: 0 1px 3px #0f172a0d;
}
.selector {
  display: flex;
  align-items: center;
  gap: 0.6rem;
  padding: 0.85rem 1rem;
  margin-bottom: 1.25rem;
}
.selector > .scope-level-select {
  min-width: 132px;
  flex: 0 0 132px;
}
.selector-divider {
  width: 1px;
  height: 26px;
  flex: 0 0 1px;
  background: linear-gradient(180deg, transparent, #d8dfeb 20%, #d8dfeb 80%, transparent);
}
.dept-picker {
  position: relative;
  min-width: 320px;
  flex: 1;
}
.selector > :is(select, .harness-select) {
  width: auto;
  min-width: 180px;
  flex: 0 0 180px;
}
:is(select, .harness-select) {
  width: 100%;
  border: 1px solid #d1d5db;
  border-radius: 6px;
  background: #fff;
  padding: 0.55rem 0.75rem;
  text-align: left;
}
.picker-list {
  position: absolute;
  z-index: 5;
  top: calc(100% + 4px);
  left: 0;
  right: 0;
  max-height: 320px;
  overflow: auto;
  padding: 0.25rem;
  background: #fff;
  border: 1px solid var(--line);
  border-radius: 8px;
  box-shadow: 0 12px 32px #0f172a24;
}
.picker-backdrop {
  position: fixed;
  z-index: 4;
  inset: 0;
}
.picker-backdrop {
  z-index: 5;
}
.picker-list {
  z-index: 6;
}
.picker-list > button {
  display: block;
  width: 100%;
  padding: 0.5rem;
  text-align: left;
  border: 0;
  background: transparent;
}
.divider {
  color: #9ca3af;
}
.workspace {
  display: grid;
  grid-template-columns: minmax(240px, 290px) minmax(0, 1fr);
  gap: 1.25rem;
  align-items: start;
}
.tree-panel {
  position: sticky;
  top: 0;
  overflow: hidden;
}
.tree-panel > header {
  display: flex;
  justify-content: space-between;
  padding: 15px 16px;
  border-bottom: 1px solid #f3f4f6;
  font-weight: 700;
}
.tree-panel > header button {
  border: 0;
  border-radius: 8px;
  background: linear-gradient(135deg, #3b82f6, #6366f1);
  color: #fff;
  font-size: 18px;
  width: 26px;
}
.tree-body {
  max-height: calc(100vh - 296px);
  overflow: auto;
  padding: 6px;
}
.tree-sort-hint {
  margin: 0;
  padding: 10px 14px;
  border-bottom: 1px solid #eef1f6;
  background: #fafbfd;
  color: #8a94a5;
  font-size: 11px;
  line-height: 1.6;
  overflow-wrap: anywhere;
}
.tree-sort-hint.sort-saved {
  color: #23815a;
}
.tree-sort-hint.sort-failed {
  color: #c44751;
}
.scenario-drag-handle {
  display: inline-flex;
  flex: 0 0 12px;
  align-items: center;
  justify-content: center;
  width: 12px;
  height: 22px;
  color: #c4ccd8;
  cursor: grab;
  user-select: none;
}
.scenario-drag-handle svg {
  width: 10px;
  height: 16px;
  pointer-events: none;
}
.scenario-drag-handle[draggable='false'] {
  cursor: default;
  opacity: 0.4;
}
.tree-node:hover .scenario-drag-handle {
  color: #8c9cb5;
}
.scenario-drag-handle:active {
  cursor: grabbing;
}
.tree-node.is-dragging {
  opacity: 0.4;
}
.tree-node.drop-before::after,
.tree-node.drop-after::after {
  position: absolute;
  z-index: 1;
  left: 6px;
  right: 6px;
  height: 2px;
  border-radius: 2px;
  background: #4d7efa;
  content: '';
  pointer-events: none;
}
.tree-node.drop-before::after {
  top: -1px;
}
.tree-node.drop-after::after {
  bottom: -1px;
}
.tree-node > b {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.tree-empty {
  text-align: center;
  line-height: 1.7;
  color: #9ca3af;
  padding: 30px 8px;
}
.tree-node {
  position: relative;
  display: flex;
  align-items: center;
  gap: 7px;
  padding: 9px 8px;
  border-radius: 8px;
  cursor: pointer;
}
.tree-node::before {
  position: absolute;
  top: 50%;
  left: 0;
  width: 3px;
  height: 0;
  border-radius: 999px;
  background: linear-gradient(180deg, #3b82f6, #6366f1);
  content: '';
  transform: translateY(-50%);
  transition: height 0.2s ease;
}
.tree-node:hover {
  background: #f9fafb;
}
.tree-node:focus-visible {
  outline: 3px solid rgba(37, 99, 235, 0.22);
  outline-offset: -2px;
}
.tree-node.active {
  color: var(--blue);
  background: linear-gradient(90deg, #eff6ff, #f5f7ff);
}
.tree-node.active::before {
  height: 62%;
}
.toggle,
.scenario-edit,
.node-actions button {
  border: 0;
  background: transparent;
  color: #6b7280;
  cursor: pointer;
}
.scenario-edit {
  display: inline-flex;
  flex: 0 0 24px;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  padding: 4px;
  border-radius: 5px;
}
.scenario-edit svg {
  width: 16px;
  height: 16px;
}
.scenario-edit:hover,
.scenario-edit:focus-visible {
  background: #e8efff;
  color: #2563eb;
}
.scenario-edit:focus-visible {
  outline: 2px solid #6397f5;
  outline-offset: 1px;
}
.scenario-edit:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}
.toggle.hidden {
  visibility: hidden;
}
.toggle {
  flex: 0 0 12px;
  padding: 0;
}
.toggle.collapsed {
  transform: rotate(-90deg);
}
.node-actions {
  margin-left: auto;
  display: flex;
  flex-shrink: 0;
  gap: 3px;
  opacity: 0;
}
.tree-node:hover .node-actions,
.tree-node:focus-within .node-actions {
  opacity: 1;
}
.node-actions button:disabled {
  opacity: 0.25;
  cursor: not-allowed;
}
.node-actions .danger {
  color: #ef4444;
}
.child {
  margin-left: 20px;
}
.child i {
  flex: 0 0 12px;
  width: 12px;
}
.design-panel {
  min-height: 620px;
  padding: 26px;
}
.summary {
  display: flex;
  justify-content: space-between;
  gap: 24px;
  border-bottom: 1px solid #f3f4f6;
  padding-bottom: 20px;
  margin-bottom: 20px;
}
.summary h2 {
  margin: 8px 0;
  font-size: 25px;
}
.summary-actions {
  display: flex;
  flex: 0 0 auto;
  align-items: center;
  align-self: flex-start;
  flex-wrap: nowrap;
  gap: 10px;
  white-space: nowrap;
}
.inherit-workflow-button {
  display: inline-flex;
  height: 38px;
  flex: 0 0 auto;
  align-items: center;
  justify-content: center;
  gap: 7px;
  border: 1px solid #bfd0ff;
  border-radius: 9px;
  background: #fff;
  color: #315ee9;
  padding: 0 15px;
  font: inherit;
  font-size: 13px;
  font-weight: 600;
  line-height: 20px;
  white-space: nowrap;
  box-shadow: 0 1px 2px rgba(49, 94, 233, 0.06);
  transition:
    border-color 0.16s ease,
    background 0.16s ease,
    box-shadow 0.16s ease,
    transform 0.16s ease;
}
.inherit-workflow-button svg {
  width: 17px;
  height: 17px;
}
.inherit-workflow-button:not(:disabled):hover {
  border-color: #7898f5;
  background: #f5f8ff;
  box-shadow: 0 5px 14px rgba(49, 94, 233, 0.13);
  transform: translateY(-1px);
}
.level {
  display: inline-flex;
  padding: 4px 10px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 700;
}
.level-1 {
  background: #ede9fe;
  color: #6d28d9;
}
.level-2 {
  background: #dbeafe;
  color: #1d4ed8;
}
.tags,
.chips {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 10px;
}
.tags span,
.chips span {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 4px 8px;
  border: 1px solid transparent;
  border-radius: 6px;
  background: #f3f4f6;
  font-size: 12px;
}
.tags button {
  border: 0;
  background: transparent;
  color: #6b7280;
}
.chips > span {
  color: var(--hw-text, #334155);
}
.chips .asset-chip {
  min-height: 28px;
  padding: 4px 10px;
  border-radius: 7px;
  box-shadow: 0 1px 2px rgba(15, 23, 42, 0.04);
  transition:
    border-color 0.16s ease,
    background-color 0.16s ease,
    box-shadow 0.16s ease;
}
.chips .asset-chip[data-asset-type='Agent'] {
  border-color: #bfd3ff;
  background: #edf4ff;
}
.chips .asset-chip[data-asset-type='Skill'] {
  border-color: #d9c6ff;
  background: #f5f0ff;
}
.chips .asset-chip:hover {
  border-color: #9ebaf5;
  box-shadow: 0 3px 8px rgba(37, 99, 235, 0.1);
}
.chips .asset-type-label[data-type='Agent'] {
  color: var(--hw-primary, #2563eb);
}
.chips .asset-type-label[data-type='Skill'] {
  color: #7c3aed;
}
.asset-package-status {
  flex-shrink: 0;
  color: #059669;
  font-size: 14px;
  font-style: normal;
  font-weight: 700;
  line-height: 1;
}
.primary {
  display: inline-flex;
  flex-shrink: 0;
  align-self: center;
  align-items: center;
  justify-content: center;
  height: 32px;
  border: 0 !important;
  border-radius: 6px !important;
  background: #2563eb !important;
  color: #fff !important;
  padding: 0 12px !important;
  font: inherit;
  font-size: 13px;
  font-weight: 600;
  line-height: 20px;
  white-space: nowrap;
  cursor: pointer;
  transition:
    background 0.16s ease,
    transform 0.16s ease;
}
.primary:hover {
  background: #1e40af !important;
  transform: translateY(-1px);
}
.start-workflow-button {
  height: 38px;
  align-self: center;
  gap: 7px;
  border-radius: 9px !important;
  background: linear-gradient(135deg, #3f70f4 0%, #315ee9 100%) !important;
  padding: 0 16px !important;
  line-height: 20px;
  box-shadow: 0 5px 13px rgba(49, 94, 233, 0.22);
  transition:
    box-shadow 0.16s ease,
    filter 0.16s ease,
    transform 0.16s ease;
}
.start-workflow-button__plus {
  font-size: 17px;
  font-weight: 500;
  line-height: 1;
}
.start-workflow-button:not(:disabled):hover {
  background: linear-gradient(135deg, #315ee9 0%, #244bd0 100%) !important;
  box-shadow: 0 7px 17px rgba(49, 94, 233, 0.28);
}
.summary-actions > button:active:not(:disabled) {
  box-shadow: none;
  transform: translateY(0);
}
.empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 7px;
  min-height: 320px;
  text-align: center;
  color: #6b7280;
  font-size: 14px;
}
.empty > b {
  color: #374151;
  font-size: 16px;
}
.boxed {
  min-height: 240px;
  border: 2px dashed #d1d5db;
  border-radius: 14px;
}
.workflow-card {
  position: relative;
  overflow: hidden;
  margin-top: 12px;
  padding: 22px;
  border: 1px solid var(--line);
  border-radius: 14px;
  background: #fff;
  transition:
    border-color 0.2s ease,
    box-shadow 0.2s ease,
    transform 0.2s ease;
}
.workflow-card:hover {
  border-color: #dbe3ef;
  box-shadow: 0 12px 28px rgba(15, 23, 42, 0.09);
  transform: translateY(-2px);
}
.workflow-card:before {
  position: absolute;
  inset: 0 0 auto;
  height: 3px;
  background: linear-gradient(90deg, #3b82f6, #6366f1, #8b5cf6);
  content: '';
}
.workflow-card > header,
.config-grid section > header,
.stage-title {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
}
.workflow-card h3 {
  margin: 0 0 6px;
}
.progress {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin: 16px 0;
}
.progress button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  border: 1px solid #e5e7eb;
  border-radius: 999px;
  padding: 5px 10px 5px 5px;
  background: #f3f4f6;
  color: #6b7280;
  line-height: 18px;
}
.progress b {
  display: inline-grid;
  flex: 0 0 18px;
  place-items: center;
  width: 18px;
  height: 18px;
  margin: 0;
  border-radius: 50%;
  background: #e5e7eb;
  font-size: 10px;
  line-height: 18px;
}
.progress button > span {
  display: inline-flex;
  align-items: center;
  height: 18px;
  line-height: 18px;
}
.progress .done {
  background: #d1fae5;
  color: #065f46;
}
.progress .partial {
  background: #fef3c7;
  color: #92400e;
}
.config-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px;
}
.config-grid section {
  min-height: 92px;
  padding: 14px;
  border: 1px solid var(--line);
  border-radius: 10px;
  background: #fcfcfd;
}
.config-grid small,
.stage-title small,
h4 small {
  color: #9ca3af;
  font-weight: 400;
}
.empty-link {
  margin-top: 10px;
  border: 0;
  background: transparent;
  color: var(--blue);
  cursor: pointer;
}
.commands {
  display: grid;
  gap: 6px;
  margin-top: 8px;
}
.commands div {
  display: grid;
  grid-template-columns: fit-content(66.666667%) minmax(0, 1fr);
  align-items: baseline;
  gap: 8px;
  padding: 7px 9px;
  border-radius: 7px;
  background: #0f172a;
  color: #cbd5e1;
  font-size: 11px;
}
.commands code {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: #7dd3fc;
  font-size: 13px;
  padding: 0;
  background: transparent;
}
.command-name-line {
  display: flex;
  min-width: 0;
  align-items: center;
  gap: 6px;
}
.commands .command-description {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.stage-title {
  border-top: 1px solid #f3f4f6;
  margin-top: 20px;
  padding-top: 16px;
}
.pipeline {
  display: flex;
  align-items: stretch;
  overflow-x: auto;
  margin-top: 12px;
}
.arrow {
  align-self: center;
  padding: 0 8px;
  font-style: normal;
  color: #2563eb;
  font-size: 18px;
}
.stage {
  min-width: 240px;
  flex: 1;
  padding: 14px;
  border: 1px solid var(--line);
  border-top: 3px solid var(--accent);
  border-radius: 10px;
}
.stage h4 {
  margin: 3px 0;
}
.stage-node {
  display: flex;
  flex-direction: column;
  gap: 4px;
  margin-top: 10px;
  padding: 8px;
  border-left: 3px solid var(--accent);
  background: #f9fafb;
}
.stage-node span {
  display: inline-flex;
  gap: 4px;
  padding: 3px 5px;
  background: #eef2ff;
  color: #3730a3;
  font-size: 11px;
}
.modal {
  position: fixed;
  z-index: 1000;
  inset: 0;
  display: grid;
  place-items: center;
  padding: 20px;
  background: #0008;
  backdrop-filter: blur(3px);
}
.dialog {
  width: min(600px, 90vw);
  max-height: 90vh;
  overflow: auto;
  padding: 28px;
  background: #fff;
  border-radius: 14px;
  box-shadow: 0 24px 60px #0f172a40;
}
.dialog h2 {
  margin: 0 0 18px;
}
.structure-delete-modal {
  z-index: 1100;
}
.structure-delete-dialog {
  width: min(440px, 90vw);
}
.structure-delete-dialog:focus {
  outline: none;
}
.structure-delete-dialog p {
  line-height: 1.7;
  overflow-wrap: anywhere;
}
.structure-delete-dialog .form-error {
  margin: 16px 0 0;
}
.form-error {
  margin: -6px 0 16px;
  padding: 9px 11px;
  border-radius: 6px;
  background: #fee2e2;
  color: #991b1b;
  font-size: 13px;
}
.dialog label {
  display: block;
  margin: 0 0 14px;
  font-weight: 600;
}
.dialog input,
.dialog textarea,
.dialog :is(select, .harness-select) {
  display: block;
  width: 100%;
  margin-top: 6px;
  padding: 8px;
  border: 1px solid #d1d5db;
  border-radius: 6px;
  font: inherit;
}
.dialog small {
  display: block;
  margin-top: 5px;
  color: #6b7280;
  font-weight: 400;
}
.dialog fieldset {
  margin: 0 0 14px;
  border: 0;
  padding: 0;
}
.dialog fieldset button {
  margin: 5px;
  border: 1px solid #d1d5db;
  background: #fff;
  border-radius: 6px;
  padding: 7px;
}
.dialog fieldset .checked {
  color: #1d4ed8;
  border-color: #2563eb;
  background: #eff6ff;
}
.dialog footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  margin-top: 20px;
}
.dialog footer button,
.dialog > button,
.nodes button,
.edit-stage button,
.picker > button,
.command-row button,
.wizard > section > button,
.inline button,
.capability-create-entry button,
.asset-option button {
  display: inline-flex;
  flex-shrink: 0;
  align-self: center;
  align-items: center;
  justify-content: center;
  box-sizing: border-box;
  height: 32px;
  border: 1px solid #d1d5db;
  border-radius: 6px;
  background: #fff;
  padding: 0 12px;
  font-size: 13px;
  line-height: 20px;
  white-space: nowrap;
  cursor: pointer;
}
.small {
  max-width: 440px;
}
.center {
  text-align: center;
}
.center > i {
  font-size: 30px;
  font-style: normal;
}
.danger-btn {
  background: #ef4444 !important;
  color: #fff !important;
}
.dialog.wizard {
  display: flex;
  flex-direction: column;
  width: min(92vw, 1760px, calc(100vw - 32px));
  height: min(88vh, 980px);
  height: min(88dvh, 980px);
  min-height: 0;
  max-height: calc(100vh - 92px);
  max-height: calc(100dvh - 92px);
  overflow: hidden;
  padding: 24px 32px;
  color: #334155;
  font:
    14px/1.6 -apple-system,
    BlinkMacSystemFont,
    'Segoe UI',
    'Microsoft YaHei',
    sans-serif;
  letter-spacing: 0;
}
.wizard > header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  border-bottom: 1px solid #f3f4f6;
  padding-bottom: 20px;
}
.wizard > header,
.wizard > nav,
.wizard > .wizard-footer {
  flex-shrink: 0;
}
.wizard > .wizard-page {
  flex: 1;
  min-height: 0;
  overflow-x: hidden;
  overflow-y: auto;
  overscroll-behavior: contain;
  scrollbar-gutter: stable;
  padding-right: 8px;
}
.wizard > header h2 {
  margin: 0;
  font-size: 22px;
  font-weight: 600;
}
.wizard label {
  margin-bottom: 24px;
  font-size: 14px;
  font-weight: 500;
}
.wizard input,
.wizard textarea,
.wizard :is(select, .harness-select) {
  margin-top: 8px;
  padding: 7px 10px;
  color: #334155;
  font-size: 13px;
  font-weight: 400;
  line-height: 20px;
}
.wizard textarea {
  min-height: 112px;
  resize: vertical;
}
.wizard input:focus-visible,
.wizard textarea:focus-visible,
.wizard :is(select, .harness-select):focus-visible {
  outline: none;
  border-color: #9bbbf5;
  box-shadow: 0 0 0 3px #eff4ff;
}
.wizard input[readonly] {
  background: #f8fafc;
  color: #64748b;
}
.wizard small {
  margin-top: 8px;
  font-size: 12px;
  line-height: 1.7;
}
.wizard .hint,
.wizard .main-hint {
  margin: 0 0 24px;
  padding: 12px 14px;
  font-size: 13px;
  line-height: 1.7;
}
.wizard button {
  font-size: 13px;
}
.wizard code {
  font-size: 13px;
}
.wizard .primary {
  padding: 0 12px !important;
  font-size: 13px;
  line-height: 20px;
}
.wizard .close {
  width: 32px;
  height: 32px;
  padding: 0;
  font-size: 22px;
  line-height: 1;
}
.wizard .two {
  gap: 12px;
}
.wizard .two label {
  min-width: 0;
  margin-bottom: 0;
}
.wizard-page:focus {
  outline: none;
}
.wizard .inline {
  align-items: center;
  gap: 10px;
}
.wizard .inline input,
.wizard .inline :is(select, .harness-select) {
  margin-top: 0;
}
.wizard .edit-stage > header button,
.wizard .node-row > span > button,
.wizard .nodes > button {
  min-width: 28px;
  height: 28px;
  padding: 0 8px;
  font-size: 12px;
}
.wizard .edit-stage > header > span,
.wizard .node-row > span {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px;
  flex-shrink: 0;
}
.wizard .wizard-footer {
  align-items: center;
  gap: 16px;
  margin-top: 20px;
  padding-top: 20px;
}
.wizard-footer > span:last-child {
  display: flex;
  flex-shrink: 0;
  align-items: center;
  gap: 8px;
}
.wizard-save-feedback {
  display: grid;
  flex: 1;
  min-width: 0;
  gap: 4px;
}
.wizard-save-status {
  color: #64748b;
  font-size: 13px;
}
.wizard-save-status.pending {
  color: #92400e;
}
.wizard .wizard-footer button {
  min-width: 68px;
  height: 32px;
  padding: 0 12px;
  font-weight: 500;
  line-height: 20px;
}
.close {
  border: 0;
  background: transparent;
  color: #9ca3af;
  font-size: 26px;
}
.wizard > nav {
  display: flex;
  align-items: flex-start;
  margin: 20px 0;
}
.wizard > nav i {
  flex: 1;
  height: 2px;
  margin: 14px 8px;
  background: #e5e7eb;
}
.wizard > nav i.reached {
  background: #2563eb;
}
.wizard > nav button {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 5px;
  border: 0;
  background: transparent;
  color: #6b7280;
  font-size: 11px;
  font-weight: 400;
}
.wizard > nav button > b {
  display: grid;
  place-items: center;
  width: 30px;
  height: 30px;
  border-radius: 50%;
  background: #f3f4f6;
}
.wizard > nav .current > b {
  background: #2563eb;
  color: #fff;
  box-shadow: 0 0 0 4px rgba(37, 99, 235, 0.15);
}
.wizard > nav .current > span {
  color: #2563eb;
  font-weight: 700;
}
.wizard > nav button:disabled {
  opacity: 1;
}
.hint,
.main-hint {
  padding: 10px 13px;
  border: 1px solid #e5e7eb;
  border-radius: 8px;
  background: #f9fafb;
  color: #4b5563;
  line-height: 1.6;
}
.main-hint {
  border-left: 3px solid #2563eb;
  background: #eff6ff;
}
.two {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px;
}
.wizard h4 {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;
  margin: 24px 0 12px;
}
.wizard h4 small {
  margin-top: 0;
  font-weight: 400;
  text-align: right;
}
.edit-stage,
.assignment {
  margin-bottom: 8px;
  border: 1px solid #e5e7eb;
  border-radius: 8px;
  overflow: hidden;
}
.edit-stage > header {
  display: flex;
  align-items: center;
  gap: 12px;
  justify-content: space-between;
  padding: 12px 14px;
  background: #f9fafb;
}
.structure-heading {
  display: flex;
  flex: 1;
  align-items: flex-start;
  gap: 10px;
  min-width: 0;
}
.structure-icon {
  display: inline-grid;
  flex: 0 0 auto;
  place-items: center;
  box-sizing: border-box;
  border: 1px solid;
  border-radius: 8px;
}
.structure-icon svg {
  width: 16px;
  height: 16px;
  stroke: currentColor;
  stroke-width: 1.7;
  stroke-linecap: round;
  stroke-linejoin: round;
}
.stage-structure-icon {
  width: 30px;
  height: 30px;
  border-color: #bed2ff;
  background: #eaf2ff;
  color: #2563eb;
}
.node-structure-icon {
  width: 26px;
  height: 26px;
  margin-top: 1px;
  border-color: #ddd1ff;
  background: #f5f1ff;
  color: #7c3aed;
}
.node-structure-icon svg {
  width: 14px;
  height: 14px;
}
.nodes {
  padding: 8px 14px 12px 32px;
}
.node-row {
  display: flex;
  align-items: center;
  gap: 12px;
  justify-content: space-between;
  padding: 6px 0;
}
.structure-info {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-width: 0;
  overflow-wrap: anywhere;
}
.structure-info b,
.assignment > b,
.assignment > div > strong {
  display: block;
  min-width: 0;
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.wizard .structure-info small,
.wizard .assignment-description {
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: normal;
  overflow-wrap: anywhere;
}
.wizard .structure-info small,
.wizard .assignment-description {
  margin: 2px 0 0;
  color: #7b8799;
  font-weight: 400;
}
.wizard .structure-draft {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 10px;
  padding: 12px;
}
.nodes .structure-draft {
  margin: 8px 0;
}
.structure-draft-actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}
.add-stage-trigger {
  margin-top: 10px;
}
.inline {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin: 8px;
  padding: 9px;
  background: #f9fafb;
  border: 1px solid #e5e7eb;
  border-radius: 7px;
}
.inline input,
.inline :is(select, .harness-select) {
  flex: 1;
  min-width: 130px;
}
.form input {
  min-width: 190px;
}
.wizard .capability-create-form {
  display: block;
  min-width: 0;
  margin: 14px 0 18px;
  padding: 0;
  overflow: hidden;
  border-color: #e3e8f0;
  border-radius: 8px;
  background: #fff;
}
.capability-create-heading {
  padding: 14px 16px;
  border-bottom: 1px solid #edf0f5;
  color: #334155;
  font-size: 14px;
  font-weight: 600;
}
.capability-create-entry {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
  margin: 14px 0 18px;
}
.capability-create-entry button {
  color: #475569;
  border-color: #dce3ee;
}
.capability-create-entry button:hover {
  color: #2563eb;
  border-color: #a8c1f9;
  background: #f5f8ff;
}
.capability-type-field {
  display: grid;
  gap: 6px;
  color: #64748b;
  font-size: 12px;
}
.capability-type-picker {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 4px;
  padding: 3px;
  border: 1px solid #e3e8f0;
  border-radius: 7px;
  background: #f5f7fa;
}
.wizard .capability-type-picker button {
  height: 30px;
  border-color: transparent;
  background: transparent;
  color: #64748b;
}
.wizard .capability-type-picker button[aria-pressed='true'] {
  border-color: #d6e2ff;
  background: #fff;
  color: #2563eb;
  box-shadow: 0 1px 3px #0f172a0d;
  font-weight: 600;
}
.capability-type-picker button:focus-visible,
.capability-create-entry button:focus-visible {
  outline: 2px solid #6397f5;
  outline-offset: 2px;
}
.capability-field-hint {
  margin: 0;
  color: #8a96a8;
  font-size: 12px;
  font-weight: 400;
  line-height: 1.6;
}
.capability-create-error {
  margin: 0 16px 16px;
  padding: 9px 12px;
  border-radius: 6px;
  background: #fff1f2;
  color: #be4354;
  font-size: 12px;
}
.capability-create-fields {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 16px;
  padding: 16px;
}
.wizard .capability-create-fields label {
  display: grid;
  gap: 6px;
  min-width: 0;
  margin: 0;
  color: #64748b;
  font-size: 12px;
  font-weight: 500;
}
.wizard .capability-create-fields input,
.wizard .capability-create-fields textarea,
.wizard .capability-create-fields :is(select, .harness-select) {
  width: 100%;
  min-width: 0;
  margin: 0;
  background: #fff;
}
.wizard .capability-create-fields textarea {
  min-height: 76px;
}
.capability-create-actions {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 10px;
  padding: 12px 16px;
  border-top: 1px solid #edf0f5;
  background: #f8fafc;
}
.wizard > .wizard-page {
  scrollbar-width: thin;
  scrollbar-color: #cbd5e1 transparent;
}
.picker {
  position: relative;
  margin: 10px 0;
}
.picker > button,
.wizard .create-command-trigger {
  width: 100%;
  justify-content: flex-start;
  text-align: left;
}
.picker-list {
  z-index: 6;
}
.picker-list small {
  display: block;
  color: #6b7280;
}
.wizard .command-picker {
  width: 100%;
  min-width: 0;
  margin: 14px 0 18px;
}
.wizard .command-picker-trigger {
  position: relative;
  z-index: 6;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  width: 100%;
  min-height: 38px;
  padding: 8px 12px;
  border: 1px solid #dce2eb;
  border-radius: 8px;
  background: #fff;
  color: #536178;
  line-height: 20px;
  transition:
    border-color 0.15s,
    box-shadow 0.15s;
}
.command-picker-trigger > span {
  min-width: 0;
  overflow-wrap: anywhere;
}
.command-picker-trigger:hover,
.command-picker-trigger[aria-expanded='true'] {
  border-color: #9bbbf5;
  color: #245dc1;
}
.command-picker-trigger[aria-expanded='true'] {
  box-shadow: 0 0 0 3px #eff4ff;
}
.picker-chevron {
  flex: 0 0 18px;
  width: 18px;
  height: 18px;
  color: #8a96a8;
  transition: transform 0.15s;
}
.command-picker-trigger[aria-expanded='true'] .picker-chevron {
  transform: rotate(180deg);
  color: #3478ed;
}
.wizard .command-picker .picker-list {
  position: relative;
  inset: auto;
  width: 100%;
  max-height: 240px;
  margin-top: 8px;
  padding: 6px;
  border: 1px solid #dfe5ee;
  border-radius: 10px;
  background: #fff;
  box-shadow: 0 4px 14px rgba(30, 50, 80, 0.06);
  overscroll-behavior: contain;
  scrollbar-width: thin;
  scrollbar-color: #cdd5e1 transparent;
}
.wizard .command-picker-option {
  display: flex;
  align-items: center;
  gap: 12px;
  width: 100%;
  min-width: 0;
  padding: 12px;
  border: 0;
  border-radius: 7px;
  background: #f8fafc;
  text-align: left;
  transition: background 0.15s;
}
.command-picker-option + .command-picker-option {
  margin-top: 4px;
}
.wizard .command-picker-option:hover,
.wizard .command-picker-option:focus-visible {
  background: #edf4ff;
}
.command-option-icon {
  display: grid;
  flex: 0 0 32px;
  height: 32px;
  place-items: center;
  border: 1px solid #dce8fc;
  border-radius: 8px;
  background: #eff5ff;
  color: #3478ed;
  font:
    500 18px/1 ui-monospace,
    Consolas,
    monospace;
}
.command-option-content {
  flex: 1;
  min-width: 0;
}
.command-option-content code {
  display: block;
  padding: 0;
  background: transparent;
  color: #334764;
  font-weight: 500;
  line-height: 1.6;
  white-space: normal;
  overflow-wrap: anywhere;
}
.wizard .command-option-content small {
  margin-top: 4px;
  color: #7b8799;
  line-height: 1.6;
  overflow-wrap: anywhere;
}
.command-option-action {
  flex-shrink: 0;
  color: #3478ed;
  font-size: 12px;
  font-weight: 500;
}
.wizard .command-picker button:focus-visible {
  outline: 2px solid #6397f5;
  outline-offset: -2px;
}
.command-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 40px;
  gap: 16px;
  align-items: center;
  margin: 10px 0;
  padding: 12px 14px;
  border: 1px solid #e3e8f0;
  border-radius: 8px;
  background: #fff;
}
.command-details {
  min-width: 0;
}
.command-details .command-name-line {
  width: 100%;
}
.command-details code {
  display: block;
  flex: 0 1 auto;
  min-width: 0;
  padding: 0;
  background: transparent;
  color: #334764;
  font-weight: 500;
  line-height: 1.6;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.command-details p {
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  overflow: hidden;
  text-overflow: ellipsis;
  margin: 4px 0 0;
  color: #7b8799;
  font-size: 12px;
  line-height: 1.6;
  white-space: normal;
  overflow-wrap: anywhere;
}
.wizard .command-remove {
  min-width: 40px;
  height: 28px;
  padding: 3px 7px;
  border: 1px solid transparent;
  border-radius: 5px;
  background: transparent;
  color: #a9666e;
  font-size: 12px;
  font-weight: 400;
  line-height: 20px;
  transition:
    color 0.15s,
    background 0.15s;
}
.wizard .command-remove:hover {
  background: #fff1f2;
  color: #d5485d;
}
.wizard .command-remove:focus-visible {
  outline: 2px solid #6397f5;
  outline-offset: 2px;
}
.tabs {
  display: flex;
  gap: 4px;
}
.tabs button {
  border: 0 !important;
}
.tabs .active {
  color: #2563eb;
  background: #eff6ff;
}
.asset-option {
  display: flex;
  justify-content: space-between;
  padding: 8px;
}
.asset-option small {
  display: block;
}
.chips span button {
  padding: 0;
  border: 0;
  background: transparent;
  color: #9ca3af;
  line-height: 1;
}
.chips span button:hover {
  color: #ef4444;
}
.assignment {
  padding: 12px;
}
.assignment > div {
  margin: 10px 0 0;
  padding: 8px 0 8px 18px;
  border-top: 1px solid #f3f4f6;
  border-left: 2px solid #e5e7eb;
}
.assignment :is(select, .harness-select) {
  width: 100%;
  padding: 7px;
  border: 1px solid #d1d5db;
  border-radius: 6px;
}
.wizard-footer {
  justify-content: space-between !important;
  border-top: 1px solid #f3f4f6;
  padding-top: 16px;
}
.error {
  color: #ef4444;
  align-self: center;
}
.scenario-modal {
  padding: 24px;
  background: rgba(15, 23, 42, 0.38);
  backdrop-filter: blur(4px);
  color: #25324b;
  font:
    14px/1.5 -apple-system,
    BlinkMacSystemFont,
    'Segoe UI',
    'Microsoft YaHei',
    sans-serif;
  letter-spacing: 0;
}
.scenario-editor {
  display: flex;
  flex-direction: column;
  width: min(720px, 100%);
  max-height: calc(100dvh - 48px);
  padding: 0;
  overflow: hidden;
  border: 1px solid rgba(255, 255, 255, 0.8);
  border-radius: 18px;
  box-shadow:
    0 24px 80px rgba(15, 23, 42, 0.2),
    0 4px 16px rgba(15, 23, 42, 0.06);
}
.scenario-editor:focus {
  outline: none;
}
.tag-editor {
  width: min(640px, 100%);
}
.editor-header {
  display: flex;
  flex-shrink: 0;
  align-items: center;
  gap: 14px;
  padding: 24px 28px;
  border-bottom: 1px solid #edf0f5;
}
.editor-icon {
  display: grid;
  flex: 0 0 44px;
  height: 44px;
  place-items: center;
  border: 1px solid #dfeaff;
  border-radius: 12px;
  background: #f0f5ff;
  color: #2563eb;
}
.editor-icon svg {
  width: 23px;
  height: 23px;
}
.editor-heading {
  flex: 1;
  min-width: 0;
}
.editor-heading h2 {
  margin: 0;
  color: #17243b;
  font-size: 21px;
  font-weight: 650;
  line-height: 1.4;
  letter-spacing: 0;
}
.editor-heading p {
  margin: 5px 0 0;
  color: #7a8597;
  font-size: 13px;
  overflow-wrap: anywhere;
}
.editor-close {
  display: grid;
  flex: 0 0 32px;
  height: 32px;
  align-self: flex-start;
  place-items: center;
  padding: 7px;
  border: 0;
  border-radius: 8px;
  background: transparent;
  color: #8792a4;
}
.editor-close svg {
  width: 18px;
  height: 18px;
}
.editor-close:hover {
  background: #f1f4f8;
  color: #334155;
}
.editor-body {
  display: flex;
  flex-direction: column;
  gap: 22px;
  min-height: 0;
  padding: 24px 28px;
  overflow-y: auto;
  overscroll-behavior: contain;
}
.scenario-editor .editor-field,
.scenario-editor .editor-tags {
  min-width: 0;
  margin: 0;
}
.scenario-editor .editor-field {
  font-weight: 600;
  font-size: 14px;
}
.required-mark {
  color: #ed6464;
  margin-left: 2px;
}
.optional-mark,
.editor-tags legend > span {
  margin-left: 7px;
  color: #8a94a5;
  font-size: 12px;
  font-weight: 400;
}
.scenario-editor .editor-field input,
.scenario-editor .editor-field textarea {
  margin-top: 9px;
  padding: 10px 12px;
  border-color: #dce2eb;
  border-radius: 8px;
  background: #fff;
  color: #25324b;
  font-weight: 400;
  transition:
    border-color 0.15s,
    box-shadow 0.15s;
}
.scenario-editor .editor-field textarea {
  min-height: 90px;
  resize: vertical;
}
.scenario-editor input::placeholder,
.scenario-editor textarea::placeholder {
  color: #9aa4b4;
}
.scenario-editor .editor-field input:focus,
.scenario-editor .editor-field textarea:focus {
  outline: none;
  border-color: #7da6fa;
  box-shadow: 0 0 0 3px #edf3ff;
}
.editor-tags legend {
  padding: 0;
  font-size: 14px;
  font-weight: 600;
}
.tag-picker-meta {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  margin: 7px 0 12px;
  color: #8a94a5;
  font-size: 12px;
}
.selection-count {
  flex-shrink: 0;
  color: #69768c;
}
.selection-count b {
  color: #2563eb;
  font-weight: 600;
}
.tag-picker {
  overflow: hidden;
  border: 1px solid #e3e8f0;
  border-radius: 10px;
  background: #fafbfd;
}
.tag-search {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 0 14px;
  border-bottom: 1px solid #e9edf4;
  background: #fff;
  color: #9aa4b4;
}
.tag-search svg {
  width: 17px;
  height: 17px;
  flex-shrink: 0;
}
.scenario-editor .tag-search input {
  min-width: 0;
  height: 42px;
  margin: 0;
  padding: 0;
  border: 0;
  background: transparent;
  font-size: 13px;
  font-weight: 400;
  outline: none;
}
.tag-search:focus-within {
  box-shadow: inset 0 -2px #7da6fa;
  color: #2563eb;
}
.tag-choices {
  display: flex;
  flex-wrap: wrap;
  align-content: flex-start;
  gap: 8px;
  height: 192px;
  max-height: 192px;
  padding: 12px;
  overflow-y: auto;
  overscroll-behavior: contain;
}
.scenario-editor .tag-choice {
  display: inline-flex;
  align-items: flex-start;
  gap: 7px;
  max-width: 100%;
  margin: 0;
  padding: 7px 10px;
  border: 1px solid #e1e6ef;
  border-radius: 7px;
  background: #fff;
  color: #536178;
  font-size: 13px;
  font-weight: 400;
  line-height: 18px;
  text-align: left;
  overflow-wrap: anywhere;
  transition:
    background 0.15s,
    border-color 0.15s,
    color 0.15s;
}
.scenario-editor .tag-choice:hover {
  border-color: #a9c5fb;
  color: #2563eb;
}
.scenario-editor .tag-choice.checked {
  border-color: #9cbdfb;
  background: #edf4ff;
  color: #245dc1;
}
.tag-check {
  display: grid;
  flex: 0 0 14px;
  height: 14px;
  margin-top: 2px;
  place-items: center;
  border: 1px solid #cbd4e2;
  border-radius: 4px;
  background: #fff;
  color: transparent;
  font-size: 10px;
  line-height: 1;
}
.checked .tag-check {
  border-color: #3478ed;
  background: #3478ed;
  color: #fff;
}
.tag-empty {
  width: 100%;
  margin: 20px 0;
  color: #8a94a5;
  font-size: 13px;
  text-align: center;
}
.scenario-editor .editor-footer {
  flex-shrink: 0;
  align-items: center;
  gap: 10px;
  margin: 0;
  padding: 18px 28px;
  border-top: 1px solid #edf0f5;
  background: #fafbfd;
}
.editor-footer-note {
  flex: 1;
  color: #8a94a5;
  font-size: 12px;
}
.scenario-editor .editor-footer button {
  min-width: 68px;
  min-height: 32px;
  padding: 0 12px;
  border-color: #dce2eb;
  border-radius: 6px;
  color: #536178;
  font-size: 13px;
  font-weight: 500;
}
.scenario-editor .editor-footer .primary {
  border-radius: 6px !important;
}
.scenario-editor button:focus-visible {
  outline: 2px solid #6397f5;
  outline-offset: 2px;
}
.scenario-editor button:disabled,
.scenario-editor button[aria-disabled='true'] {
  opacity: 0.55;
  cursor: not-allowed;
}
.scenario-editor .form-error {
  margin: 0;
}
.editor-body,
.tag-choices {
  scrollbar-width: thin;
  scrollbar-color: #cdd5e1 transparent;
}
@media (max-height: 800px) {
  .editor-header {
    padding-top: 20px;
    padding-bottom: 20px;
  }
  .editor-body {
    gap: 18px;
    padding-top: 20px;
    padding-bottom: 20px;
  }
  .tag-choices {
    max-height: 128px;
  }
  .scenario-editor .editor-footer {
    padding-top: 14px;
    padding-bottom: 14px;
  }
}
@media (max-height: 760px) {
  .dialog.wizard {
    height: calc(100vh - 84px);
    height: calc(100dvh - 84px);
    max-height: calc(100vh - 84px);
    max-height: calc(100dvh - 84px);
  }
}
@media (max-width: 650px) {
  .scenario-modal {
    padding: 12px;
  }
  .scenario-editor {
    max-height: calc(100dvh - 24px);
    border-radius: 14px;
  }
  .editor-header {
    gap: 10px;
    padding: 20px 18px;
  }
  .editor-icon {
    flex-basis: 38px;
    height: 38px;
    border-radius: 10px;
  }
  .editor-heading h2 {
    font-size: 19px;
  }
  .editor-heading p {
    font-size: 12px;
  }
  .editor-body {
    gap: 20px;
    padding: 20px 18px;
  }
  .scenario-editor .editor-footer {
    padding: 16px 18px;
  }
  .editor-footer-note {
    display: none;
  }
  .tag-picker-meta {
    gap: 6px;
  }
}
@media (max-width: 1100px) {
  .workspace {
    grid-template-columns: 1fr;
  }
  .tree-panel {
    position: static;
  }
  .tree-body {
    max-height: 320px;
  }
  .config-grid {
    grid-template-columns: 1fr;
  }
}
@media (max-width: 650px) {
  .scenario-page {
    padding: 14px;
  }
  .selector {
    flex-wrap: wrap;
  }
  .dept-picker {
    min-width: 100%;
  }
  .selector > :is(select, .harness-select) {
    width: 100%;
    flex-basis: 100%;
  }
  .selector > .scope-level-select {
    min-width: 100%;
  }
  .selector-divider {
    display: none;
  }
  .design-panel {
    padding: 16px;
  }
  .summary,
  .workflow-card > header {
    flex-direction: column;
  }
  .summary-actions {
    width: 100%;
  }
  .summary-actions--paired {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  }
  .summary-actions--paired > button {
    width: 100%;
    min-width: 0;
    padding-right: 10px !important;
    padding-left: 10px !important;
  }
  .two,
  .config-grid {
    grid-template-columns: 1fr;
  }
  .dialog.wizard {
    min-width: 0;
    padding: 18px;
  }
  .wizard > nav span {
    display: none;
  }
  .wizard .command-row {
    grid-template-columns: minmax(0, 1fr) auto;
    gap: 8px 12px;
    padding: 12px;
  }
  .wizard .command-row > button {
    justify-self: end;
  }
}
.scenario-page {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.selector {
  flex-shrink: 0;
  margin-bottom: 0;
}

@media (min-width: 1101px) {
  .scenario-page {
    height: 100%;
    min-height: 0;
    overflow: hidden;
  }

  .workspace {
    flex: 1;
    min-height: 0;
    align-items: stretch;
    gap: 16px;
  }

  .tree-panel {
    position: static;
    display: flex;
    min-height: 0;
    flex-direction: column;
  }

  .tree-panel > header,
  .tree-sort-hint {
    flex-shrink: 0;
  }

  .tree-body {
    flex: 1;
    min-height: 0;
    max-height: none;
  }

  .design-panel {
    min-height: 0;
    overflow: auto;
  }
}
</style>
