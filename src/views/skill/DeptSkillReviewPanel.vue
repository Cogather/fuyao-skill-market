<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import MarketDeptCascader from '../../components/skill/MarketDeptCascader.vue';
import type { MarketDeptCascaderNode } from '../../components/skill/MarketDeptCascader.vue';
import type {
  DeptSkillCommentItem,
  PublishTask,
  PublishTaskSkill,
} from '../../services/skillMarket/deptSkillReviewMock';
import { skillBaseService } from '../../services/skillMarket/skillBaseService';

const props = withDefaults(
  defineProps<{
    userId?: string;
    userName?: string;
    departmentTree?: MarketDeptCascaderNode[];
  }>(),
  { userId: '', userName: '', departmentTree: () => [] },
);

const emit = defineEmits<{
  'open-skill-detail': [skillId: string];
  toast: [message: string];
}>();

type SkillRow = {
  id: string;
  name: string;
  version: string;
  author: string;
  authorId: string;
  deptPath: string;
  downloads: number;
  aiScore: number | null;
  expertScore: number | null;
  badges: string[];
  updatedAt: string | number;
  commentCount: number;
};

type TaskRow = PublishTask & { ownerId: string; isOwner?: boolean };
type TargetOrg = { orgCode: string; orgName: string; deptName: string; ownerId: string };
type Payload = Record<string, unknown>;
type SortOrder = 'asc' | 'desc';
type SkillSortKey = 'downloads' | 'updatedAt' | 'aiScore' | 'finalScore';

const visibleDeptPath = ref<string[]>([]);
const selectedDeptSegments = ref<string[]>([]);
const deptReady = ref(false);
const deptError = ref('');
const searchKeyword = ref('');
const appliedKeyword = ref('');
const skillRows = ref<SkillRow[]>([]);
const publishTasks = ref<TaskRow[]>([]);
const publishTargetOrgs = ref<TargetOrg[]>([]);
const activeSubTab = ref<'skills' | 'tasks'>('skills');
const skillsLoading = ref(false);
const tasksLoading = ref(false);
const skillsError = ref('');
const tasksError = ref('');
const skillsTotal = ref(0);
const tasksTotal = ref(0);
const skillsPage = ref({ pageNum: 1, pageSize: 10 });
const tasksPage = ref({ pageNum: 1, pageSize: 10 });
const sortKey = ref<SkillSortKey>('updatedAt');
const sortOrder = ref<SortOrder>('desc');
const taskStatusFilter = ref('all');
const taskTimeSort = ref<SortOrder>('desc');
const selectedSkillRows = ref(new Map<string, SkillRow>());

const publishDialogOpen = ref(false);
const publishTargetOrgId = ref('');
const orgDropdownOpen = ref(false);
const orgLoading = ref(false);
const orgError = ref('');
const publishing = ref(false);
const commentsTarget = ref<SkillRow | null>(null);
const commentItems = ref<DeptSkillCommentItem[]>([]);
const commentsLoading = ref(false);
const commentsError = ref('');
const draftComment = ref('');
const deptReplyDraft = ref<Record<string, string>>({});
const savingComment = ref(false);
const processingCommentId = ref('');

const taskDetailTarget = ref<TaskRow | null>(null);
const taskDetailLoading = ref(false);
const taskDetailError = ref('');
const taskApprovalInput = ref('');
const taskProcessing = ref(false);
const taskSkillsScrollRef = ref<HTMLElement | null>(null);
const TASK_SKILLS_PAGE_SIZE = 20;
const taskSkillsVisible = ref(TASK_SKILLS_PAGE_SIZE);

let departmentRequest = 0;
let skillsRequest = 0;
let tasksRequest = 0;
let organizationsRequest = 0;
let commentsRequest = 0;
let taskDetailRequest = 0;

const filteredSkills = computed(() => skillRows.value);
const pagedSkills = computed(() => filteredSkills.value);
const skillsTotalPages = computed(() =>
  Math.max(1, Math.ceil(skillsTotal.value / skillsPage.value.pageSize)),
);
const tasksTotalPages = computed(() =>
  Math.max(1, Math.ceil(tasksTotal.value / tasksPage.value.pageSize)),
);
const selectedSkills = computed(() => Array.from(selectedSkillRows.value.values()));
const selectedCount = computed(() => selectedSkillRows.value.size);
const allPageSelected = computed(
  () =>
    pagedSkills.value.length > 0 &&
    pagedSkills.value.every((row) => selectedSkillRows.value.has(row.id)),
);
const somePageSelected = computed(() =>
  pagedSkills.value.some((row) => selectedSkillRows.value.has(row.id)),
);
const selectedPublishOrg = computed(
  () => publishTargetOrgs.value.find((org) => org.orgCode === publishTargetOrgId.value) ?? null,
);
const selectedOrgName = computed(() => selectedPublishOrg.value?.orgName ?? '请选择目标组织');
const taskSkillsTotal = computed(() => taskDetailTarget.value?.skills.length ?? 0);
const visibleTaskSkills = computed(
  () => taskDetailTarget.value?.skills.slice(0, taskSkillsVisible.value) ?? [],
);
const taskSkillsHasMore = computed(() => taskSkillsVisible.value < taskSkillsTotal.value);
const hasFailedTaskSkills = computed(
  () => taskDetailTarget.value?.skills.some((skill) => skill.status === 'FAIL') === true,
);
const isTaskOwner = computed(() => {
  const task = taskDetailTarget.value;
  if (!task || !props.userId) return false;
  const ownerId =
    task.ownerId ||
    publishTargetOrgs.value.find((org) => org.orgCode === task.targetOrgId)?.ownerId;
  return task.isOwner ?? ownerId === props.userId;
});

function showToast(message: string): void {
  emit('toast', message);
}

function record(value: unknown): Payload {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Payload) : {};
}

function text(value: unknown): string {
  return typeof value === 'string' || typeof value === 'number' ? String(value) : '';
}

function numeric(value: unknown): number | null {
  return text(value).trim() && Number.isFinite(Number(value)) ? Number(value) : null;
}

function dateValue(value: unknown): string | number {
  return typeof value === 'number' ? value : text(value);
}

function pathSegments(value: unknown): string[] {
  const segments = Array.isArray(value) ? value : text(value).split('/');
  return segments.map((part) => text(part).trim()).filter(Boolean);
}

function assertSuccess(response: unknown, fallback: string): Payload {
  const envelope = record(response);
  const meta = record(envelope.meta);
  if (meta.success !== true) throw new Error(text(meta.message) || fallback);
  return envelope;
}

function errorText(error: unknown, fallback: string): string {
  const response = record(record(error).response);
  const serverMessage = text(record(record(response.data).meta).message);
  return serverMessage || (error instanceof Error ? error.message : fallback);
}

function readPage(response: unknown, fallback: string): { records: Payload[]; total: number } {
  const data = record(assertSuccess(response, fallback).data);
  if (!Array.isArray(data.records)) throw new Error(fallback);
  return { records: data.records.map(record), total: numeric(data.total) ?? data.records.length };
}

function mapSkill(item: Payload): SkillRow {
  const reviewScore = record(item.reviewScore);
  const opinionSummary = record(item.opinionSummary);
  return {
    id: text(item.skillId),
    name: text(item.skillName),
    version: text(item.currentVersion),
    author: text(item.ownerName ?? item.authorName ?? item.owner ?? item.author),
    authorId: text(item.ownerId ?? item.owner ?? item.authorId ?? item.author),
    deptPath: pathSegments(item.ownerDept).join(' / '),
    downloads: numeric(item.downloads ?? item.downloadCount) ?? 0,
    aiScore: numeric(reviewScore.aiScore),
    expertScore: numeric(reviewScore.finalScore ?? item.finalScore),
    badges: Array.isArray(item.badgeIds) ? item.badgeIds.map(text).filter(Boolean) : [],
    updatedAt: dateValue(item.updatedAt),
    commentCount:
      numeric(
        opinionSummary.totalCount ??
          opinionSummary.total ??
          opinionSummary.count ??
          item.opinionSummary,
      ) ?? 0,
  };
}

function mapTaskSkill(item: Payload): PublishTaskSkill {
  return {
    id: text(item.skillId ?? item.id),
    name: text(item.skillName ?? item.name),
    version: text(item.skillVersion ?? item.currentVersion ?? item.version),
    author: text(item.owner ?? item.author),
    authorName: text(item.ownerName ?? item.authorName),
    status: text(item.status).toUpperCase(),
    errorMessage: text(item.failureReason ?? item.failReason ?? item.errorMessage) || null,
  };
}

function mapTask(item: Payload, previous?: TaskRow): TaskRow {
  const entries = item.items ?? item.skills;
  const skills = Array.isArray(entries)
    ? entries.map((value) => mapTaskSkill(record(value)))
    : (previous?.skills ?? []);
  const isOwner = item.isTaskOwner ?? item.isOwner ?? item.canPublish;
  return {
    id: text(item.taskId ?? item.id) || previous?.id || '',
    taskName: text(item.taskName) || previous?.taskName || '',
    targetOrgId: text(item.targetOrgCode) || previous?.targetOrgId || '',
    targetOrgName: text(item.targetOrgName ?? item.targetOrgCode) || previous?.targetOrgName || '',
    orgOwner: text(item.orgOwnerName ?? item.orgOwner) || previous?.orgOwner || '',
    ownerId:
      text(item.orgOwnerId ?? item.ownerId ?? item.orgOwner ?? item.owner) ||
      previous?.ownerId ||
      '',
    isOwner: typeof isOwner === 'boolean' ? isOwner : previous?.isOwner,
    status: text(item.status).toUpperCase() || previous?.status || '',
    skills,
    totalCount: numeric(item.totalCount) ?? previous?.totalCount ?? skills.length,
    createdAt: formatCommentTime(
      dateValue(item.createdAt ?? item.createTime),
      previous?.createdAt || '',
    ),
    completedAt:
      formatCommentTime(
        dateValue(item.completedAt ?? item.finishedAt),
        previous?.completedAt || '',
      ) || null,
    creator: text(item.operator) || previous?.creator || '',
    operatorName: text(item.operatorName) || previous?.operatorName,
    publisher: text(item.publisher) || previous?.publisher,
    publisherName: text(item.publisherName) || previous?.publisherName,
    approvalComment:
      text(item.approvalComment ?? item.rejectReason ?? item.comment) ||
      previous?.approvalComment ||
      null,
  };
}

async function loadVisibleDepartment(): Promise<void> {
  const request = ++departmentRequest;
  deptReady.value = false;
  deptError.value = '';
  visibleDeptPath.value = [];
  selectedDeptSegments.value = [];
  if (!props.userId) return;
  try {
    const response = await skillBaseService.queryVisibleDepts({ userId: props.userId });
    if (request !== departmentRequest) return;
    const data = assertSuccess(response, '加载可见部门失败').data;
    const entry = record(Array.isArray(data) ? data[0] : data);
    const returnedPath = Array.isArray(data) && data.length === 0 ? undefined : data;
    const pathValue = entry.visibleDeptPath ?? entry.deptPath ?? entry.path ?? returnedPath;
    if (
      typeof pathValue !== 'string' &&
      !(Array.isArray(pathValue) && pathValue.every((part) => typeof part === 'string'))
    ) {
      throw new Error('可见部门数据格式不正确');
    }
    const path = pathSegments(pathValue);
    if (!path.length && pathValue.length > 0) throw new Error('可见部门数据格式不正确');
    visibleDeptPath.value = path;
    selectedDeptSegments.value = [...path];
    deptReady.value = true;
  } catch (error) {
    if (request === departmentRequest) deptError.value = errorText(error, '加载可见部门失败');
  }
}

function guardDeptSelection(value: string[]): boolean {
  if (!visibleDeptPath.value.every((segment, index) => segment === value[index])) {
    showToast('请选择可查看的部门或其下级部门');
    return false;
  }
  return true;
}

async function loadSkills(): Promise<void> {
  const request = ++skillsRequest;
  skillsError.value = '';
  if (!props.userId || !deptReady.value || !guardDeptSelection(selectedDeptSegments.value)) {
    skillRows.value = [];
    skillsTotal.value = 0;
    skillsLoading.value = false;
    return;
  }
  skillsLoading.value = true;
  try {
    const response = await skillBaseService.queryDeptReviewSkills({
      userId: props.userId,
      ...skillsPage.value,
      deptPath: selectedDeptSegments.value.join(' / ') || undefined,
      keyword: appliedKeyword.value || undefined,
      sortBy: sortKey.value,
      sortOrder: sortOrder.value,
    });
    if (request !== skillsRequest) return;
    const page = readPage(response, '加载待发布清单失败');
    skillsTotal.value = page.total;
    skillRows.value = page.records.map(mapSkill).filter((row) => row.id);
    if (skillsPage.value.pageNum > skillsTotalPages.value) {
      skillsPage.value.pageNum = skillsTotalPages.value;
    }
  } catch (error) {
    if (request !== skillsRequest) return;
    skillRows.value = [];
    skillsTotal.value = 0;
    skillsError.value = errorText(error, '加载待发布清单失败');
  } finally {
    if (request === skillsRequest) skillsLoading.value = false;
  }
}

async function loadTasks(): Promise<void> {
  const request = ++tasksRequest;
  tasksError.value = '';
  if (!props.userId) {
    publishTasks.value = [];
    tasksTotal.value = 0;
    tasksLoading.value = false;
    return;
  }
  tasksLoading.value = true;
  try {
    const response = await skillBaseService.queryDeptPublishTasks({
      userId: props.userId,
      ...tasksPage.value,
      status: taskStatusFilter.value === 'all' ? undefined : taskStatusFilter.value,
      sortBy: 'createdAt',
      sortOrder: taskTimeSort.value,
    });
    if (request !== tasksRequest) return;
    const page = readPage(response, '加载发布任务失败');
    tasksTotal.value = page.total;
    publishTasks.value = page.records.map((item) => mapTask(item)).filter((task) => task.id);
    if (tasksPage.value.pageNum > tasksTotalPages.value) {
      tasksPage.value.pageNum = tasksTotalPages.value;
    }
  } catch (error) {
    if (request !== tasksRequest) return;
    publishTasks.value = [];
    tasksTotal.value = 0;
    tasksError.value = errorText(error, '加载发布任务失败');
  } finally {
    if (request === tasksRequest) tasksLoading.value = false;
  }
}

function onSearchKeyword(): void {
  appliedKeyword.value = searchKeyword.value.trim();
}

watch([selectedDeptSegments, appliedKeyword, sortKey, sortOrder], () => {
  skillsPage.value.pageNum = 1;
});

watch([selectedDeptSegments, appliedKeyword], () => selectedSkillRows.value.clear());

watch(
  [
    () => props.userId,
    deptReady,
    selectedDeptSegments,
    appliedKeyword,
    sortKey,
    sortOrder,
    () => skillsPage.value.pageNum,
    () => skillsPage.value.pageSize,
  ],
  () => void loadSkills(),
);

watch([taskStatusFilter, taskTimeSort], () => {
  tasksPage.value.pageNum = 1;
});

watch(
  [
    activeSubTab,
    () => props.userId,
    taskStatusFilter,
    taskTimeSort,
    () => tasksPage.value.pageNum,
    () => tasksPage.value.pageSize,
  ],
  () => {
    if (activeSubTab.value === 'tasks') void loadTasks();
  },
);

watch(
  () => props.userId,
  () => {
    skillsPage.value.pageNum = 1;
    tasksPage.value.pageNum = 1;
    selectedSkillRows.value.clear();
    skillRows.value = [];
    publishTasks.value = [];
    publishTargetOrgs.value = [];
    skillsTotal.value = 0;
    tasksTotal.value = 0;
    publishDialogOpen.value = false;
    commentsTarget.value = null;
    taskDetailTarget.value = null;
    ++organizationsRequest;
    ++commentsRequest;
    ++taskDetailRequest;
    void loadVisibleDepartment();
  },
  { immediate: true },
);

function toggleSkillSelection(row: SkillRow): void {
  if (selectedSkillRows.value.has(row.id)) selectedSkillRows.value.delete(row.id);
  else selectedSkillRows.value.set(row.id, row);
}

function toggleSelectAll(): void {
  const selected = allPageSelected.value;
  for (const row of pagedSkills.value) {
    if (selected) selectedSkillRows.value.delete(row.id);
    else selectedSkillRows.value.set(row.id, row);
  }
}

function openSkillDetail(row: SkillRow): void {
  emit('open-skill-detail', row.id);
}

function formatCommentTime(value: string | number | null, fallback = '—'): string {
  if (value == null || value === '') return fallback;
  const timestamp = numeric(value);
  const date = new Date(timestamp ?? value);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleString('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

function badgeImageSrc(id: string): string {
  return '/badges/' + encodeURIComponent(id) + '.png';
}

function scoreText(score: number | null): string {
  return score == null ? '—' : score.toFixed(0);
}

function toggleSort(key: SkillSortKey): void {
  if (sortKey.value === key) {
    sortOrder.value = sortOrder.value === 'desc' ? 'asc' : 'desc';
  } else {
    sortKey.value = key;
    sortOrder.value = 'desc';
  }
}

function sortArrow(key: SkillSortKey): string {
  return sortKey.value === key ? (sortOrder.value === 'desc' ? '▼' : '▲') : '';
}

function updatePageSize(page: { pageNum: number; pageSize: number }, event: Event): void {
  const size = Number((event.target as HTMLSelectElement).value);
  if (!Number.isInteger(size) || size < 1) return;
  page.pageSize = size;
  page.pageNum = 1;
}

async function loadOrganizations(selectSingle = true): Promise<void> {
  const request = ++organizationsRequest;
  orgLoading.value = true;
  orgError.value = '';
  try {
    const response = await skillBaseService.queryReviewOrganizations({ userId: props.userId });
    if (request !== organizationsRequest) return;
    const data = assertSuccess(response, '加载目标组织失败').data;
    if (!Array.isArray(data)) throw new Error('加载目标组织失败');
    publishTargetOrgs.value = data
      .map((value) => {
        const org = record(value);
        return {
          orgCode: text(org.orgCode),
          orgName: text(org.orgName ?? org.orgCode),
          deptName: text(org.deptName),
          ownerId: text(org.ownerId ?? org.owner),
        };
      })
      .filter((org) => org.orgCode);
    if (selectSingle && publishTargetOrgs.value.length === 1)
      selectOrg(publishTargetOrgs.value[0]!);
  } catch (error) {
    if (request !== organizationsRequest) return;
    publishTargetOrgs.value = [];
    orgError.value = errorText(error, '加载目标组织失败');
  } finally {
    if (request === organizationsRequest) orgLoading.value = false;
  }
}

function selectOrg(org: TargetOrg): void {
  publishTargetOrgId.value = org.orgCode;
  orgDropdownOpen.value = false;
}

function openPublishDialog(): void {
  if (!selectedCount.value || !props.userId) return;
  publishTargetOrgId.value = '';
  orgDropdownOpen.value = false;
  publishDialogOpen.value = true;
  void loadOrganizations();
}

function closePublishDialog(): void {
  if (publishing.value) return;
  publishDialogOpen.value = false;
  orgDropdownOpen.value = false;
}

async function confirmPublish(): Promise<void> {
  const org = selectedPublishOrg.value;
  const userId = props.userId;
  if (publishing.value || !org || !selectedCount.value || !userId) return;
  publishing.value = true;
  try {
    const response = await skillBaseService.createDeptPublishTask({
      userId,
      userName: props.userName,
      targetOrgCode: org.orgCode,
      items: selectedSkills.value.map((row) => ({ skillId: row.id })),
    });
    assertSuccess(response, '创建发布任务失败');
    if (userId !== props.userId) return;
    selectedSkillRows.value.clear();
    publishDialogOpen.value = false;
    orgDropdownOpen.value = false;
    showToast('已创建发布任务');
    void loadSkills();
    if (activeSubTab.value === 'tasks') void loadTasks();
  } catch (error) {
    if (userId === props.userId) showToast(errorText(error, '创建发布任务失败'));
  } finally {
    publishing.value = false;
  }
}

function mapComment(item: Payload): DeptSkillCommentItem {
  const reviewer = text(item.reviewer);
  return {
    id: text(item.opinionId ?? item.id),
    type: 'review',
    content: text(item.opinion),
    submitter: reviewer,
    submitterName: text(item.reviewerName),
    submitterId: reviewer,
    createdAt: dateValue(item.createdAt),
    status: text(item.status).toUpperCase() === 'CLOSED' ? 'closed' : 'processing',
    isMine: reviewer === props.userId,
    canOperate: item.canOperate === true,
    skillVersion: text(item.skillVersion),
    replies: Array.isArray(item.replies)
      ? item.replies.map((value) => {
          const reply = record(value);
          return {
            id: text(reply.replyId ?? reply.id),
            replier: text(reply.replier),
            replierName: text(reply.replierName),
            content: text(reply.content),
            createdAt: dateValue(reply.createdAt),
            canDelete: reply.canDelete === true,
          };
        })
      : [],
  };
}

async function reloadComments(): Promise<void> {
  const target = commentsTarget.value;
  if (!target || !props.userId) return;
  const request = ++commentsRequest;
  commentsLoading.value = true;
  commentsError.value = '';
  try {
    const response = await skillBaseService.queryDeptSkillComments(target.id, {
      userId: props.userId,
    });
    if (request !== commentsRequest) return;
    const data = readPage(response, '加载评审意见失败');
    commentItems.value = data.records.map(mapComment).filter((item) => item.id);
    const row = skillRows.value.find((item) => item.id === target.id);
    if (row) row.commentCount = data.total;
  } catch (error) {
    if (request !== commentsRequest) return;
    commentItems.value = [];
    commentsError.value = errorText(error, '加载评审意见失败');
  } finally {
    if (request === commentsRequest) commentsLoading.value = false;
  }
}

function openCommentsDialog(row: SkillRow): void {
  commentsTarget.value = row;
  commentItems.value = [];
  draftComment.value = '';
  deptReplyDraft.value = {};
  void reloadComments();
}

function closeCommentsDialog(): void {
  if (savingComment.value || processingCommentId.value) return;
  ++commentsRequest;
  commentsTarget.value = null;
}

async function submitReviewComment(): Promise<void> {
  const target = commentsTarget.value;
  const opinion = draftComment.value.trim();
  const userId = props.userId;
  if (!target || !opinion || !userId || savingComment.value || processingCommentId.value) return;
  savingComment.value = true;
  try {
    const response = await skillBaseService.submitDeptSkillComment(target.id, {
      userId,
      userName: props.userName,
      opinion,
      version: target.version,
    });
    assertSuccess(response, '提交意见失败');
    if (target !== commentsTarget.value || userId !== props.userId) return;
    draftComment.value = '';
    showToast('意见已提交');
    await reloadComments();
  } catch (error) {
    if (target === commentsTarget.value) showToast(errorText(error, '提交意见失败'));
  } finally {
    savingComment.value = false;
  }
}

async function updateComment(
  item: DeptSkillCommentItem,
  operation: () => Promise<unknown>,
  successMessage: string,
): Promise<void> {
  const target = commentsTarget.value;
  if (!target || savingComment.value || processingCommentId.value) return;
  processingCommentId.value = item.id;
  try {
    assertSuccess(await operation(), '操作失败，请稍后重试');
    if (target !== commentsTarget.value) return;
    delete deptReplyDraft.value[item.id];
    showToast(successMessage);
    await reloadComments();
  } catch (error) {
    if (target === commentsTarget.value) showToast(errorText(error, '操作失败，请稍后重试'));
  } finally {
    processingCommentId.value = '';
  }
}

function closeComment(item: DeptSkillCommentItem): void {
  if (!item.canOperate || item.status === 'closed') return;
  void updateComment(
    item,
    () => skillBaseService.closeDeptSkillComment(item.id, props.userId),
    '意见已关闭',
  );
}

function deleteComment(item: DeptSkillCommentItem): void {
  if (!item.isMine) return;
  void updateComment(
    item,
    () => skillBaseService.deleteDeptSkillComment(item.id, props.userId),
    '意见已删除',
  );
}

function submitReply(item: DeptSkillCommentItem): void {
  const content = deptReplyDraft.value[item.id]?.trim();
  if (!item.canOperate || item.status === 'closed' || !content) return;
  void updateComment(
    item,
    () => skillBaseService.addDeptSkillReply(item.id, props.userId, props.userName, content),
    '回复已提交',
  );
}

function deleteReply(
  item: DeptSkillCommentItem,
  reply: DeptSkillCommentItem['replies'][number],
): void {
  if (!reply.canDelete) return;
  void updateComment(
    item,
    () => skillBaseService.deleteDeptSkillReply(item.id, reply.id, props.userId),
    '回复已删除',
  );
}

async function openTaskDetail(task: TaskRow): Promise<void> {
  const request = ++taskDetailRequest;
  taskDetailTarget.value = task;
  taskDetailLoading.value = true;
  taskDetailError.value = '';
  taskApprovalInput.value = '';
  taskSkillsVisible.value = TASK_SKILLS_PAGE_SIZE;
  try {
    const response = await skillBaseService.queryDeptPublishTaskDetail(task.id, {
      userId: props.userId,
    });
    if (request !== taskDetailRequest) return;
    const data = record(assertSuccess(response, '加载任务详情失败').data);
    const detail = record(data.task ?? data);
    if (!Object.keys(detail).length) throw new Error('任务详情格式不正确');
    const nextTask = mapTask({ ...detail, items: data.items ?? detail.items }, task);
    taskDetailTarget.value = nextTask;
    if (nextTask.isOwner === undefined && !nextTask.ownerId && !publishTargetOrgs.value.length) {
      await loadOrganizations(false);
    }
  } catch (error) {
    if (request === taskDetailRequest) taskDetailError.value = errorText(error, '加载任务详情失败');
  } finally {
    if (request === taskDetailRequest) taskDetailLoading.value = false;
  }
}

function closeTaskDetail(): void {
  if (taskProcessing.value) return;
  ++taskDetailRequest;
  taskDetailTarget.value = null;
}

function onTaskSkillsScroll(): void {
  const element = taskSkillsScrollRef.value;
  if (!element || !taskSkillsHasMore.value) return;
  if (element.scrollHeight - element.scrollTop - element.clientHeight < 60) {
    taskSkillsVisible.value += TASK_SKILLS_PAGE_SIZE;
  }
}

async function processTask(task: TaskRow, action: 'reject' | 'approve'): Promise<void> {
  const userId = props.userId;
  if (!userId || !isTaskOwner.value || task.status !== 'PRE_SUBMIT' || taskProcessing.value) return;
  const comment = taskApprovalInput.value.trim();
  if (action === 'reject' && !comment) {
    showToast('请填写驳回原因');
    return;
  }
  taskProcessing.value = true;
  try {
    const response = await skillBaseService.publishDeptTask(task.id, {
      userId,
      userName: props.userName,
      status: action === 'approve' ? '' : 'REJECTED',
      comment,
    });
    assertSuccess(response, '操作失败，请稍后重试');
    if (userId !== props.userId) return;
    taskDetailTarget.value = null;
    showToast(action === 'approve' ? '已确认发布到组织' : '发布任务已驳回');
    void loadTasks();
  } catch (error) {
    if (userId === props.userId) showToast(errorText(error, '操作失败，请稍后重试'));
  } finally {
    taskProcessing.value = false;
  }
}

async function retryTask(task: TaskRow): Promise<void> {
  const userId = props.userId;
  if (!userId || !isTaskOwner.value || !hasFailedTaskSkills.value || taskProcessing.value) return;
  taskProcessing.value = true;
  try {
    assertSuccess(
      await skillBaseService.retryDeptTaskFailedItems(task.id, {
        userId,
        userName: props.userName,
      }),
      '重试失败，请稍后再试',
    );
    if (userId !== props.userId) return;
    showToast('已提交失败项重试');
    await openTaskDetail(task);
    void loadTasks();
  } catch (error) {
    if (userId === props.userId) showToast(errorText(error, '重试失败，请稍后再试'));
  } finally {
    taskProcessing.value = false;
  }
}

const taskStatusLabels: Record<string, { label: string; cls: string }> = {
  PRE_SUBMIT: { label: '等待 owner 确认', cls: 'st-reviewing-dev' },
  PROCESSING: { label: '发布中', cls: 'st-reviewing-dev' },
  SUCCESS: { label: '已发布到组织', cls: 'st-published' },
  FAIL: { label: '发布失败', cls: 'st-rejected-pdu' },
  PARTIAL_SUCCESS: { label: '部分发布成功', cls: 'st-reviewing-dev' },
  REJECTED: { label: 'owner 已驳回', cls: 'st-rejected-pdu' },
};

function taskStatusBadge(status: string): { label: string; cls: string } {
  return taskStatusLabels[status] ?? { label: status || '—', cls: 'st-neutral' };
}

function taskCompletionTime(task: TaskRow): string {
  return task.status === 'PRE_SUBMIT' || task.status === 'PROCESSING'
    ? '—'
    : task.completedAt || '—';
}
</script>

<template>
  <section class="dept-review">
    <div class="dept-review-subtabs" role="tablist" aria-label="个人级管理分区">
      <button
        type="button"
        class="mini-tab"
        :class="{ active: activeSubTab === 'skills' }"
        role="tab"
        :aria-selected="activeSubTab === 'skills'"
        @click="activeSubTab = 'skills'"
      >
        待发布清单
      </button>
      <button
        type="button"
        class="mini-tab"
        :class="{ active: activeSubTab === 'tasks' }"
        role="tab"
        :aria-selected="activeSubTab === 'tasks'"
        @click="activeSubTab = 'tasks'"
      >
        发布任务清单
      </button>
    </div>

    <div v-show="activeSubTab === 'skills'" class="dept-review-body">
      <div class="dept-review-toolbar">
        <div class="dept-filter-group">
          <MarketDeptCascader
            v-model="selectedDeptSegments"
            :tree="props.departmentTree"
            :max-level="6"
            all-label="全部部门"
            aria-label="个人级管理部门筛选"
            selection-mode="confirm"
            permission-mode="review-center"
            :permission-path="visibleDeptPath"
            :before-done="guardDeptSelection"
            clear-behavior="reset"
            :clear-value="visibleDeptPath"
            clear-text="重置部门"
            :disabled="!deptReady"
          />
          <form class="dept-search" role="search" @submit.prevent="onSearchKeyword">
            <input
              v-model="searchKeyword"
              type="search"
              aria-label="搜索 Skill"
              placeholder="搜索 Skill"
              :disabled="!deptReady"
            />
            <button type="submit" class="btn outline sm" :disabled="!deptReady">搜索</button>
          </form>
        </div>
        <div class="dept-publish-wrap">
          <button
            type="button"
            class="btn primary dept-publish-btn"
            :disabled="selectedCount === 0"
            @click="openPublishDialog"
          >
            一键发布到组织（{{ selectedCount }}）
          </button>
        </div>
      </div>

      <div class="table-wrap dept-table-wrap">
        <table class="table dept-table">
          <thead>
            <tr>
              <th class="col-check">
                <input
                  type="checkbox"
                  aria-label="选择当前页全部 Skill"
                  :checked="allPageSelected"
                  :indeterminate.prop="somePageSelected && !allPageSelected"
                  :disabled="skillsLoading || !pagedSkills.length"
                  @change="toggleSelectAll"
                />
              </th>
              <th class="col-skill">Skill 名称</th>
              <th class="col-dept">部门</th>
              <th class="col-author">发布人</th>
              <th class="col-ver">最新版本</th>
              <th class="col-dl th-sortable" @click="toggleSort('downloads')">
                下载量<span class="th-sort-arrow">{{ sortArrow('downloads') }}</span>
              </th>
              <th class="col-updated th-sortable" @click="toggleSort('updatedAt')">
                更新时间<span class="th-sort-arrow">{{ sortArrow('updatedAt') }}</span>
              </th>
              <th class="col-ai th-sortable" @click="toggleSort('aiScore')">
                AI评分<span class="th-sort-arrow">{{ sortArrow('aiScore') }}</span>
              </th>
              <th class="col-expert th-sortable" @click="toggleSort('finalScore')">
                专家评分<span class="th-sort-arrow">{{ sortArrow('finalScore') }}</span>
              </th>
              <th class="col-badge">勋章</th>
              <th class="col-comment">评审意见</th>
              <th class="col-ops">操作</th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="row in skillsLoading ? [] : pagedSkills"
              :key="row.id"
              class="dept-skill-row"
            >
              <td class="col-check-td" @click.stop>
                <input
                  type="checkbox"
                  :aria-label="`选择 ${row.name}`"
                  :checked="selectedSkillRows.has(row.id)"
                  @change="toggleSkillSelection(row)"
                />
              </td>
              <td>
                <button
                  type="button"
                  class="skill-name skill-name-link"
                  @click="openSkillDetail(row)"
                >
                  {{ row.name }}
                </button>
              </td>
              <td class="cell-sub" :title="row.deptPath">
                {{ row.deptPath.split(' / ').pop() || '—' }}
              </td>
              <td class="cell-sub" :title="row.authorId">
                {{ row.author || row.authorId || '—' }}
                <small v-if="row.author && row.authorId && row.author !== row.authorId">{{
                  row.authorId
                }}</small>
              </td>
              <td>
                <div class="cell-main cell-main-plain">{{ row.version }}</div>
              </td>
              <td class="num">{{ row.downloads.toLocaleString('zh-CN') }}</td>
              <td class="cell-sub">{{ formatCommentTime(row.updatedAt) }}</td>
              <td class="num" :class="{ muted: row.aiScore == null }">
                {{ scoreText(row.aiScore) }}
              </td>
              <td class="num" :class="{ muted: row.expertScore == null }">
                {{ scoreText(row.expertScore) }}
              </td>
              <td>
                <div class="badge-cell">
                  <span v-if="row.badges.length === 0" class="muted">—</span>
                  <img
                    v-for="id in row.badges"
                    :key="id"
                    class="dept-badge-icon"
                    :src="badgeImageSrc(id)"
                    :alt="id"
                    :title="id"
                  />
                </div>
              </td>
              <td class="col-comment-td" @click.stop>
                <button
                  type="button"
                  class="dept-comment-count"
                  :class="{ 'has-comments': row.commentCount > 0 }"
                  :title="
                    row.commentCount > 0
                      ? `共 ${row.commentCount} 条意见，点击查看`
                      : '点击添加评审意见'
                  "
                  @click="openCommentsDialog(row)"
                >
                  <span class="dept-comment-icon" aria-hidden="true">💬</span>
                  <span class="dept-comment-num">{{ row.commentCount }}</span>
                </button>
              </td>
              <td class="col-ops-td" @click.stop>
                <button
                  type="button"
                  class="dept-view-btn"
                  title="查看详情"
                  @click="openSkillDetail(row)"
                >
                  <svg viewBox="0 0 24 24" fill="none" width="16" height="16">
                    <path
                      d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7z"
                      stroke="currentColor"
                      stroke-width="1.8"
                    />
                    <circle cx="12" cy="12" r="3" stroke="currentColor" stroke-width="1.8" />
                  </svg>
                </button>
              </td>
            </tr>
            <tr
              v-if="
                deptError ||
                skillsError ||
                (props.userId && (!deptReady || skillsLoading)) ||
                pagedSkills.length === 0
              "
            >
              <td colspan="12" class="empty-row">
                <template v-if="deptError || skillsError">
                  <span role="alert">{{ deptError || skillsError }}</span>
                  <button
                    type="button"
                    class="mini dept-retry"
                    @click="deptError ? loadVisibleDepartment() : loadSkills()"
                  >
                    重试
                  </button>
                </template>
                <template v-else-if="props.userId && (!deptReady || skillsLoading)"
                  >加载中…</template
                >
                <template v-else>暂无符合条件的 Skill</template>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <div class="dept-pagination">
        <span class="dept-pagination-info">
          共 {{ skillsTotal }} 条 · 第 {{ skillsPage.pageNum }} / {{ skillsTotalPages }} 页
        </span>
        <label class="dept-pagination-size">
          每页
          <select
            :value="skillsPage.pageSize"
            :disabled="!deptReady || skillsLoading"
            @change="updatePageSize(skillsPage, $event)"
          >
            <option :value="10">10</option>
            <option :value="20">20</option>
            <option :value="50">50</option>
          </select>
          条
        </label>
        <div class="dept-pagination-ops">
          <button
            type="button"
            class="mini"
            :disabled="skillsLoading || skillsPage.pageNum <= 1"
            @click="skillsPage.pageNum -= 1"
          >
            上一页
          </button>
          <button
            type="button"
            class="mini"
            :disabled="skillsLoading || skillsPage.pageNum >= skillsTotalPages"
            @click="skillsPage.pageNum += 1"
          >
            下一页
          </button>
        </div>
      </div>
    </div>

    <section v-show="activeSubTab === 'tasks'" class="dept-task-section">
      <div class="dept-task-head">
        <h3>发布任务清单</h3>
        <p class="muted dept-task-tip">
          一键发布到组织后会生成任务，等待组织 owner 确认；确认后即上架组织。
        </p>
      </div>

      <div class="table-wrap dept-task-table-wrap">
        <table class="table dept-task-table">
          <thead>
            <tr>
              <th>目标组织</th>
              <th>发起人</th>
              <th>Skill 数</th>
              <th class="th-filter">
                状态
                <select v-model="taskStatusFilter" class="th-filter-select" @click.stop>
                  <option value="all">全部</option>
                  <option v-for="(status, key) in taskStatusLabels" :key="key" :value="key">
                    {{ status.label }}
                  </option>
                </select>
              </th>
              <th
                class="th-sortable"
                @click="taskTimeSort = taskTimeSort === 'desc' ? 'asc' : 'desc'"
              >
                创建时间
                <span class="th-sort-arrow">{{ taskTimeSort === 'desc' ? '▼' : '▲' }}</span>
              </th>
              <th>完成时间</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="task in tasksLoading ? [] : publishTasks"
              :key="task.id"
              class="dept-task-row"
            >
              <td>
                <strong>{{ task.targetOrgName }}</strong>
              </td>
              <td :title="task.creator">{{ task.operatorName || task.creator || '—' }}</td>
              <td class="num">{{ task.totalCount }}</td>
              <td>
                <span class="st" :class="taskStatusBadge(task.status).cls">
                  {{ taskStatusBadge(task.status).label }}
                </span>
              </td>
              <td>{{ task.createdAt }}</td>
              <td>{{ taskCompletionTime(task) }}</td>
              <td class="col-ops-td">
                <button
                  type="button"
                  class="dept-view-btn"
                  title="查看详情"
                  @click="openTaskDetail(task)"
                >
                  <svg viewBox="0 0 24 24" fill="none" width="16" height="16">
                    <path
                      d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7z"
                      stroke="currentColor"
                      stroke-width="1.8"
                    />
                    <circle cx="12" cy="12" r="3" stroke="currentColor" stroke-width="1.8" />
                  </svg>
                </button>
              </td>
            </tr>
            <tr v-if="tasksError || tasksLoading || publishTasks.length === 0">
              <td colspan="7" class="empty-row">
                <template v-if="tasksError">
                  <span role="alert">{{ tasksError }}</span>
                  <button type="button" class="mini dept-retry" @click="loadTasks">重试</button>
                </template>
                <template v-else-if="tasksLoading">加载中…</template>
                <template v-else>暂无符合条件的发布任务</template>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <div class="dept-pagination">
        <span class="dept-pagination-info">
          共 {{ tasksTotal }} 条 · 第 {{ tasksPage.pageNum }} / {{ tasksTotalPages }} 页
        </span>
        <label class="dept-pagination-size">
          每页
          <select
            :value="tasksPage.pageSize"
            :disabled="tasksLoading"
            @change="updatePageSize(tasksPage, $event)"
          >
            <option :value="10">10</option>
            <option :value="20">20</option>
            <option :value="50">50</option>
          </select>
          条
        </label>
        <div class="dept-pagination-ops">
          <button
            type="button"
            class="mini"
            :disabled="tasksLoading || tasksPage.pageNum <= 1"
            @click="tasksPage.pageNum -= 1"
          >
            上一页
          </button>
          <button
            type="button"
            class="mini"
            :disabled="tasksLoading || tasksPage.pageNum >= tasksTotalPages"
            @click="tasksPage.pageNum += 1"
          >
            下一页
          </button>
        </div>
      </div>
    </section>

    <Teleport to="body">
      <div
        v-if="publishDialogOpen"
        class="overlay dept-overlay"
        role="presentation"
        @click.self="closePublishDialog"
      >
        <div
          class="v-dialog v-dialog-wide dept-publish-dialog"
          role="dialog"
          aria-modal="true"
          aria-labelledby="dept-publish-title"
        >
          <div class="v-head">
            <strong id="dept-publish-title">发布到组织</strong>
            <button
              type="button"
              class="close-x"
              aria-label="关闭"
              :disabled="publishing"
              @click="closePublishDialog"
            >
              ×
            </button>
          </div>
          <p class="v-sub">
            已勾选 <b>{{ selectedCount }}</b> 个 Skill，将创建发布任务并通知组织 owner 确认。
          </p>
          <div class="admin-form">
            <div class="dept-org-dropdown" @keydown.esc.stop="orgDropdownOpen = false">
              <span id="dept-target-org-label">目标组织</span>
              <button
                type="button"
                class="dept-org-trigger"
                :aria-expanded="orgDropdownOpen"
                aria-labelledby="dept-target-org-label dept-target-org-value"
                :disabled="publishing || orgLoading || publishTargetOrgs.length === 0"
                @click="orgDropdownOpen = !orgDropdownOpen"
              >
                <span id="dept-target-org-value">{{ selectedOrgName }}</span>
                <span aria-hidden="true">▾</span>
              </button>
              <ul v-if="orgDropdownOpen" class="dept-org-options">
                <li v-for="org in publishTargetOrgs" :key="org.orgCode">
                  <button
                    type="button"
                    :aria-pressed="publishTargetOrgId === org.orgCode"
                    @click="selectOrg(org)"
                  >
                    <strong>{{ org.orgName }}</strong>
                    <small v-if="org.deptName">{{ org.deptName }}</small>
                  </button>
                </li>
              </ul>
              <p v-if="orgLoading" role="status" class="dept-org-message">正在加载目标组织…</p>
              <p v-else-if="orgError" role="alert" class="dept-org-message">
                {{ orgError }}
                <button type="button" class="mini dept-retry" @click="loadOrganizations()">
                  重试
                </button>
              </p>
              <p v-else-if="!publishTargetOrgs.length" class="dept-org-message">暂无可发布的组织</p>
            </div>
            <div class="dept-publish-skills">
              <div class="dept-publish-skills-title">本次发布的 Skill：</div>
              <ul class="dept-publish-skill-list">
                <li v-for="s in selectedSkills" :key="s.id">
                  <strong>{{ s.name }}</strong>
                  <span class="v-meta-sep">·</span>
                  <span>{{ s.version }}</span>
                  <span class="v-meta-sep">·</span>
                  <span>{{ s.author }}</span>
                </li>
              </ul>
            </div>
          </div>
          <div class="v-actions">
            <button
              type="button"
              class="btn outline sm"
              :disabled="publishing"
              @click="closePublishDialog"
            >
              取消
            </button>
            <button
              type="button"
              class="btn primary sm"
              :disabled="publishing || orgLoading || !selectedPublishOrg || !selectedCount"
              @click="confirmPublish"
            >
              {{ publishing ? '提交中…' : '创建任务并通知 owner' }}
            </button>
          </div>
        </div>
      </div>
    </Teleport>

    <Teleport to="body">
      <div
        v-if="commentsTarget"
        class="overlay dept-overlay"
        role="presentation"
        @click.self="closeCommentsDialog"
      >
        <div
          class="v-dialog v-dialog-wide dept-comments-dialog"
          role="dialog"
          aria-modal="true"
          aria-labelledby="dept-comments-title"
        >
          <div class="v-head">
            <strong id="dept-comments-title">评审意见 · {{ commentsTarget.name }}</strong>
            <button
              type="button"
              class="close-x"
              aria-label="关闭"
              :disabled="savingComment || !!processingCommentId"
              @click="closeCommentsDialog"
            >
              ×
            </button>
          </div>
          <p class="v-sub">
            {{ commentsTarget.version }} · {{ commentsTarget.author || commentsTarget.authorId }} ·
            {{ commentsTarget.deptPath }}
          </p>

          <div class="dept-comments-list">
            <div
              v-for="item in commentItems"
              :key="item.id"
              class="dept-comment-item"
              :class="{ mine: item.isMine }"
            >
              <div class="dept-comment-head">
                <strong class="dept-comment-submitter">{{
                  item.submitterName || item.submitterId
                }}</strong>
                <span v-if="item.submitterName && item.submitterId" class="muted">{{
                  item.submitterId
                }}</span>
                <span v-if="item.skillVersion" class="dept-comment-version">{{
                  item.skillVersion
                }}</span>
                <span
                  class="st"
                  :class="item.status === 'closed' ? 'st-neutral' : 'st-reviewing-dev'"
                >
                  {{ item.status === 'closed' ? '已关闭' : '处理中' }}
                </span>
                <span class="dept-comment-time muted">{{ formatCommentTime(item.createdAt) }}</span>
              </div>
              <p class="dept-comment-content">{{ item.content }}</p>
              <ul v-if="item.replies.length" class="dept-reply-list">
                <li v-for="reply in item.replies" :key="reply.id" class="dept-reply">
                  <div class="dept-comment-head">
                    <strong>{{ reply.replierName || reply.replier }}</strong>
                    <span v-if="reply.replierName && reply.replier" class="muted">{{
                      reply.replier
                    }}</span>
                    <span class="dept-comment-time muted">{{
                      formatCommentTime(reply.createdAt)
                    }}</span>
                    <button
                      v-if="reply.canDelete"
                      type="button"
                      class="btn danger sm"
                      :disabled="!!processingCommentId || savingComment"
                      @click="deleteReply(item, reply)"
                    >
                      删除回复
                    </button>
                  </div>
                  <p class="dept-comment-content">{{ reply.content }}</p>
                </li>
              </ul>
              <form
                v-if="item.canOperate && item.status !== 'closed'"
                class="dept-reply-form"
                @submit.prevent="submitReply(item)"
              >
                <input
                  v-model="deptReplyDraft[item.id]"
                  type="text"
                  aria-label="回复意见"
                  placeholder="回复意见"
                  :disabled="!!processingCommentId || savingComment"
                />
                <button
                  type="submit"
                  class="btn outline sm"
                  :disabled="
                    !!processingCommentId || savingComment || !deptReplyDraft[item.id]?.trim()
                  "
                >
                  回复
                </button>
              </form>
              <div
                v-if="item.isMine || (item.canOperate && item.status !== 'closed')"
                class="dept-comment-ops"
              >
                <button
                  v-if="item.canOperate && item.status !== 'closed'"
                  type="button"
                  class="btn outline sm"
                  :disabled="!!processingCommentId || savingComment"
                  @click="closeComment(item)"
                >
                  关闭意见
                </button>
                <button
                  v-if="item.isMine"
                  type="button"
                  class="btn danger sm"
                  :disabled="!!processingCommentId || savingComment"
                  @click="deleteComment(item)"
                >
                  删除意见
                </button>
              </div>
            </div>
            <div v-if="commentsLoading" class="empty-row dept-comments-empty" role="status">
              正在加载意见…
            </div>
            <div v-else-if="commentsError" class="empty-row dept-comments-empty" role="alert">
              {{ commentsError }}
              <button type="button" class="mini dept-retry" @click="reloadComments">重试</button>
            </div>
            <div v-else-if="!commentItems.length" class="empty-row dept-comments-empty">
              暂无意见
            </div>
          </div>

          <div class="dept-comments-add">
            <h4>添加评审意见</h4>
            <p class="dept-review-comment-hint muted">
              评审意见提交后将在该 Skill 的「个人发布」详情中标记展示，供大家查看。
            </p>
            <textarea
              v-model="draftComment"
              class="admin-textarea"
              rows="4"
              :disabled="savingComment || !!processingCommentId"
              placeholder="对该 Skill 的评审意见"
            />
            <div class="v-actions">
              <button
                type="button"
                class="btn outline sm"
                :disabled="savingComment || !!processingCommentId"
                @click="closeCommentsDialog"
              >
                关闭
              </button>
              <button
                type="button"
                class="btn primary sm"
                :disabled="savingComment || !!processingCommentId || !draftComment.trim()"
                @click="submitReviewComment"
              >
                {{ savingComment ? '提交中…' : '提交意见' }}
              </button>
            </div>
          </div>
        </div>
      </div>
    </Teleport>

    <Teleport to="body">
      <div
        v-if="taskDetailTarget"
        class="overlay dept-overlay"
        role="presentation"
        @click.self="closeTaskDetail"
      >
        <div
          class="v-dialog v-dialog-wide dept-task-detail-dialog"
          role="dialog"
          aria-modal="true"
          aria-labelledby="dept-task-detail-title"
        >
          <div class="v-head">
            <strong id="dept-task-detail-title">发布任务详情</strong>
            <button
              type="button"
              class="close-x"
              aria-label="关闭"
              :disabled="taskProcessing"
              @click="closeTaskDetail"
            >
              ×
            </button>
          </div>
          <p v-if="taskDetailTarget.taskName" class="v-sub">{{ taskDetailTarget.taskName }}</p>
          <p v-if="taskDetailLoading" role="status">正在加载任务详情…</p>
          <p v-else-if="taskDetailError" role="alert">
            {{ taskDetailError }}
            <button type="button" class="mini dept-retry" @click="openTaskDetail(taskDetailTarget)">
              重试
            </button>
          </p>
          <template v-else>
            <div class="dept-task-detail-grid">
              <div>
                <span class="muted">目标组织</span
                ><strong>{{ taskDetailTarget.targetOrgName }}</strong>
              </div>
              <div>
                <span class="muted">发起人</span>
                <strong :title="taskDetailTarget.creator">{{
                  taskDetailTarget.operatorName || taskDetailTarget.creator || '—'
                }}</strong>
              </div>
              <div v-if="taskDetailTarget.publisher || taskDetailTarget.publisherName">
                <span class="muted">操作人</span>
                <strong :title="taskDetailTarget.publisher">{{
                  taskDetailTarget.publisherName || taskDetailTarget.publisher
                }}</strong>
              </div>
              <div>
                <span class="muted">状态</span>
                <strong>
                  <span class="st" :class="taskStatusBadge(taskDetailTarget.status).cls">
                    {{ taskStatusBadge(taskDetailTarget.status).label }}
                  </span>
                </strong>
              </div>
              <div>
                <span class="muted">创建时间</span><strong>{{ taskDetailTarget.createdAt }}</strong>
              </div>
              <div>
                <span class="muted">完成时间</span
                ><strong>{{ taskCompletionTime(taskDetailTarget) }}</strong>
              </div>
              <div>
                <span class="muted">发布 Skill 数</span
                ><strong>{{ taskDetailTarget.totalCount }}</strong>
              </div>
            </div>
            <div class="dept-task-detail-skills">
              <h4>本次发布的 Skill 清单（共 {{ taskSkillsTotal }} 个）</h4>
              <div
                ref="taskSkillsScrollRef"
                class="dept-task-skills-scroll"
                @scroll="onTaskSkillsScroll"
              >
                <table class="table dept-task-detail-table">
                  <thead>
                    <tr>
                      <th>Skill 名称</th>
                      <th>版本</th>
                      <th>作者</th>
                      <th>状态</th>
                      <th v-if="hasFailedTaskSkills">失败原因</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr v-for="s in visibleTaskSkills" :key="s.id">
                      <td>
                        <strong>{{ s.name }}</strong>
                      </td>
                      <td>{{ s.version }}</td>
                      <td :title="s.author">{{ s.authorName || s.author || '—' }}</td>
                      <td>{{ taskStatusBadge(s.status || '').label }}</td>
                      <td v-if="hasFailedTaskSkills">{{ s.errorMessage || '—' }}</td>
                    </tr>
                  </tbody>
                </table>
                <p v-if="taskSkillsHasMore" class="dept-task-skills-hint muted">
                  已加载 {{ visibleTaskSkills.length }} / {{ taskSkillsTotal }}，继续下拉加载更多
                </p>
                <p v-else class="dept-task-skills-hint muted">
                  已全部加载（{{ taskSkillsTotal }} 个）
                </p>
              </div>
            </div>
            <div v-if="taskDetailTarget.approvalComment" class="dept-task-approval">
              <h4>owner 审批意见</h4>
              <p>{{ taskDetailTarget.approvalComment }}</p>
            </div>
            <div
              v-if="isTaskOwner && taskDetailTarget.status === 'PRE_SUBMIT'"
              class="dept-task-owner-ops"
            >
              <label class="admin-field dept-task-approval-field">
                <span>审批意见 <em class="dept-required">*</em>驳回时必填，确认时可选</span>
                <textarea
                  v-model="taskApprovalInput"
                  class="admin-textarea"
                  rows="3"
                  :disabled="taskProcessing"
                  placeholder="请填写审批意见；驳回时必填，将通知任务发起人"
                />
              </label>
              <div class="v-actions">
                <button
                  type="button"
                  class="btn danger sm"
                  :disabled="taskProcessing"
                  @click="processTask(taskDetailTarget, 'reject')"
                >
                  {{ taskProcessing ? '处理中…' : '驳回' }}
                </button>
                <button
                  type="button"
                  class="btn primary sm"
                  :disabled="taskProcessing"
                  @click="processTask(taskDetailTarget, 'approve')"
                >
                  确认发布到组织
                </button>
              </div>
            </div>
            <div v-else class="v-actions">
              <button
                type="button"
                class="btn outline sm"
                :disabled="taskProcessing"
                @click="closeTaskDetail"
              >
                关闭
              </button>
              <button
                v-if="isTaskOwner && hasFailedTaskSkills"
                type="button"
                class="btn primary sm"
                :disabled="taskProcessing"
                @click="retryTask(taskDetailTarget)"
              >
                重试失败项
              </button>
            </div>
          </template>
        </div>
      </div>
    </Teleport>
  </section>
</template>

<style scoped lang="scss">
@use '@/style/UserMarketShell.scss';

.dept-review {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.dept-review-subtabs {
  display: inline-flex;
  border: 1px solid #d8e1ec;
  border-radius: 8px;
  overflow: hidden;
  background: #fff;
  align-self: flex-start;
}

.dept-review-subtabs .mini-tab {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 5px 12px;
  font-size: 12px;
  color: #475569;
  cursor: pointer;
  border: none;
  background: transparent;
}

.dept-review-subtabs .mini-tab.active {
  background: #edf5ff;
  color: #2563eb;
  font-weight: 700;
}

.dept-review-body {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.dept-review-toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px;
}

.dept-filter-group {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}

.dept-search,
.dept-reply-form {
  display: flex;
  gap: 6px;
}

.dept-search input,
.dept-reply-form input {
  min-width: 0;
  padding: 6px 9px;
  border: 1px solid #d8e1ec;
  border-radius: 6px;
  color: #111827;
  background: #fff;
  font: inherit;
}

.dept-retry {
  margin-left: 8px;
}

.dept-overlay {
  z-index: 1000;
}

.dept-publish-wrap {
  margin-left: auto;
}

.dept-publish-btn {
  white-space: nowrap;
}

.dept-table,
.dept-task-table {
  width: 100%;
  border-collapse: separate;
  border-spacing: 0;
  border: 1px solid #e5e7eb;
  border-radius: 8px;
  background: #fff;
  overflow: hidden;
  font-size: 13px;
}

.dept-table thead th,
.dept-task-table thead th {
  padding: 7px 12px;
  line-height: 1.3;
  color: #475569;
  background: #f8fafc;
  font-size: 12px;
  font-weight: 700;
  white-space: nowrap;
  border-bottom: 1px solid #e5e7eb;
  text-align: left;
  vertical-align: middle;
}

.dept-table tbody td,
.dept-task-table tbody td {
  padding: 9px 12px;
  border-bottom: 1px solid #e5e7eb;
  text-align: left;
  vertical-align: middle;
}

.dept-table tbody tr:last-child td,
.dept-task-table tbody tr:last-child td {
  border-bottom: 0;
}

.dept-table tbody tr:hover td,
.dept-task-table tbody tr:hover td {
  background: #f8fafc;
}

.dept-table th,
.dept-task-table th {
  line-height: 1.3;
}

.dept-table .col-check input,
.dept-table .col-check-td input {
  margin: 0;
  width: 14px;
  height: 14px;
  vertical-align: middle;
  cursor: pointer;
}

.dept-table .skill-name,
.dept-task-table .skill-name {
  color: #111827;
  font-weight: 700;
}

.dept-table .skill-name-link {
  padding: 0;
  border: 0;
  text-align: left;
  background: transparent;
  font: inherit;
  font-weight: 700;
  cursor: pointer;
}

.dept-table .skill-name-link:hover {
  color: #2563eb;
}

.dept-table .cell-sub {
  color: #64748b;
  font-size: 13px;
  white-space: nowrap;
}

.dept-table .cell-sub small {
  display: block;
  color: #64748b;
  font-size: 11px;
}

.dept-table .col-check,
.dept-table .col-check-td {
  width: 40px;
  text-align: center;
}

.dept-table .col-skill {
  min-width: 160px;
}

.dept-table .col-dept {
  width: 110px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.dept-table .col-author {
  width: 80px;
}

.dept-table .col-ver {
  width: 80px;
}

.dept-table .col-dl {
  width: 72px;
}

.dept-table .col-updated {
  min-width: 112px;
}

.dept-table .col-ai {
  width: 64px;
}

.dept-table .col-expert {
  width: 64px;
}

.dept-table .col-badge {
  min-width: 100px;
}

.dept-table .col-comment {
  width: 76px;
  text-align: center;
}

.dept-table .col-ops-td {
  width: 44px;
  text-align: center;
}

.dept-view-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  border: 1px solid #e2e8f0;
  border-radius: 6px;
  background: #fff;
  color: #64748b;
  cursor: pointer;
  padding: 0;
  transition: all 0.15s ease;
}

.dept-view-btn:hover {
  border-color: #91d5ff;
  color: #2563eb;
  background: #eff6ff;
}

.dept-table .num {
  font-size: 14px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}

.dept-table .num.muted {
  color: rgba(0, 0, 0, 0.35);
  font-weight: 500;
}

.dept-table .badge-cell {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px;
}

.dept-badge-icon {
  width: 24px;
  height: 24px;
  object-fit: contain;
  cursor: help;
}

.dept-comment-count {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 4px 10px;
  border-radius: 999px;
  border: 1px solid #e2e8f0;
  background: #f8fafc;
  color: #94a3b8;
  font-size: 13px;
  font-variant-numeric: tabular-nums;
  cursor: pointer;
  transition: all 0.15s ease;
}

.dept-comment-count:hover {
  border-color: #cbd5e1;
  background: #fff;
}

.dept-comment-count.has-comments {
  color: #1d4ed8;
  background: #eff6ff;
  border-color: #bfdbfe;
  font-weight: 700;
}

.dept-comment-count.has-comments:hover {
  background: #dbeafe;
}

.dept-comment-icon {
  font-size: 13px;
  line-height: 1;
}

.dept-task-section {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.dept-task-head {
  display: flex;
  align-items: center;
  gap: 16px;
}

.dept-task-head h3 {
  margin: 0;
  font-size: 16px;
  font-weight: 700;
}

.dept-task-tip {
  margin: 0;
  font-size: 12px;
}

.th-filter {
  position: relative;
}

.th-filter-select {
  margin-left: 6px;
  padding: 1px 4px;
  border: 1px solid #e2e8f0;
  border-radius: 4px;
  background: #fff;
  font-size: 11px;
  height: 22px;
  cursor: pointer;
}

.th-sortable {
  cursor: pointer;
  user-select: none;
  white-space: nowrap;
}

.th-sortable:hover {
  color: #2563eb;
}

.th-sort-arrow {
  margin-left: 2px;
  font-size: 10px;
  color: #2563eb;
}

.dept-org-dropdown {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 5px;
  margin-bottom: 12px;
}

.dept-org-trigger {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 8px 10px;
  border: 1px solid #d8e1ec;
  border-radius: 6px;
  color: #111827;
  background: #fff;
  font: inherit;
  cursor: pointer;
}

.dept-org-trigger:disabled {
  cursor: default;
  opacity: 0.65;
}

.dept-org-options {
  position: absolute;
  z-index: 2;
  top: 100%;
  right: 0;
  left: 0;
  max-height: 210px;
  overflow: auto;
  margin: 4px 0 0;
  padding: 4px;
  list-style: none;
  border: 1px solid #d8e1ec;
  border-radius: 6px;
  background: #fff;
  box-shadow: 0 4px 12px rgba(15, 23, 42, 0.12);
}

.dept-org-options button {
  display: flex;
  flex-direction: column;
  gap: 3px;
  width: 100%;
  padding: 8px;
  border: 0;
  border-radius: 4px;
  background: transparent;
  color: #111827;
  text-align: left;
  cursor: pointer;
}

.dept-org-options button:hover,
.dept-org-options button:focus-visible,
.dept-org-options button[aria-pressed='true'] {
  background: #edf5ff;
}

.dept-org-options small,
.dept-org-message {
  color: #64748b;
  font-size: 12px;
}

.dept-org-message {
  margin: 0;
}

.dept-publish-skills-title {
  font-size: 13px;
  margin-bottom: 6px;
  color: rgba(0, 0, 0, 0.7);
}

.dept-publish-skill-list {
  list-style: none;
  margin: 0;
  padding: 0;
  max-height: 180px;
  overflow: auto;
  border: 1px solid #e8ecf1;
  border-radius: 10px;
  padding: 8px 12px;
  display: flex;
  flex-direction: column;
  gap: 6px;
  font-size: 13px;
}

.dept-review-comment-hint {
  font-size: 12px;
  margin: 0 0 8px;
}

.dept-comments-dialog {
  max-width: 600px;
}

.dept-comments-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
  max-height: 340px;
  overflow: auto;
  margin: 8px 0 14px;
}

.dept-comment-item {
  border: 1px solid #e8ecf1;
  border-radius: 10px;
  padding: 10px 12px;
  background: #fafbfd;
}

.dept-comment-item.mine {
  border-color: #bfdbfe;
  background: #eff6ff;
}

.dept-comment-head {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  margin-bottom: 6px;
  font-size: 13px;
}

.dept-comment-version {
  display: inline-flex;
  align-items: center;
  padding: 1px 8px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 700;
  color: #475569;
  background: #e2e8f0;
}

.dept-comment-submitter {
  font-size: 13px;
}

.dept-comment-time {
  margin-left: auto;
  font-size: 12px;
}

.dept-comment-content {
  margin: 0;
  font-size: 13px;
  line-height: 1.6;
  color: rgba(0, 0, 0, 0.75);
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

.dept-reply-list {
  margin: 8px 0 0;
  padding: 0 0 0 10px;
  border-left: 2px solid #d8e1ec;
  list-style: none;
}

.dept-reply + .dept-reply {
  margin-top: 8px;
}

.dept-reply-form {
  margin-top: 8px;
}

.dept-reply-form input {
  flex: 1;
}

.dept-comment-ops {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  margin-top: 8px;
}

.dept-comments-empty {
  text-align: center;
  padding: 24px 0;
}

.dept-comments-add {
  border-top: 1px solid #f0f0f0;
  padding-top: 12px;
}

.dept-comments-add h4 {
  margin: 0 0 6px;
  font-size: 14px;
}

.dept-comments-add .admin-textarea {
  width: 100%;
  margin-bottom: 4px;
}

.dept-task-detail-dialog {
  max-width: 640px;
}

.dept-task-detail-grid {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 10px 24px;
  margin: 8px 0 14px;
  font-size: 13px;
}

.dept-task-detail-grid > div {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.dept-task-detail-grid .muted {
  font-size: 12px;
}

.dept-task-detail-skills h4 {
  margin: 0 0 8px;
  font-size: 14px;
}

.dept-task-skills-scroll {
  max-height: 320px;
  overflow-y: auto;
  border: 1px solid #e5e7eb;
  border-radius: 8px;
}

.dept-task-skills-hint {
  margin: 0;
  padding: 8px 0;
  text-align: center;
  font-size: 12px;
}

.dept-task-detail-table {
  width: 100%;
  border-collapse: separate;
  border-spacing: 0;
  font-size: 13px;
}

.dept-task-detail-table th,
.dept-task-detail-table td {
  border-bottom: 1px solid #e5e7eb;
  padding: 8px 10px;
  text-align: left;
}

.dept-task-detail-table thead th {
  position: sticky;
  top: 0;
  z-index: 1;
  background: #f8fafc;
  color: #475569;
  font-size: 12px;
  font-weight: 700;
  border-bottom: 1px solid #e5e7eb;
}

.dept-task-detail-table tbody tr:last-child td {
  border-bottom: 0;
}

.dept-task-approval {
  margin: 14px 0;
  padding: 10px 12px;
  border-radius: 10px;
  background: #f8fafd;
  border: 1px solid #e8ecf1;
  font-size: 13px;
}

.dept-task-approval h4 {
  margin: 0 0 6px;
  font-size: 14px;
}

.dept-task-owner-ops {
  margin-top: 8px;
}

.dept-task-owner-ops .v-actions {
  border-top: none;
  padding-top: 0;
  margin-top: 6px;
}

.dept-task-approval-field {
  margin-bottom: 8px;
}

.dept-task-approval-field .admin-textarea {
  width: 100%;
}

.dept-required {
  color: #dc2626;
  font-style: normal;
  margin-right: 2px;
}

.dept-pagination {
  display: flex;
  align-items: center;
  gap: 16px;
  flex-wrap: wrap;
  padding: 10px 4px 0;
  font-size: 13px;
  color: rgba(0, 0, 0, 0.65);
}

.dept-pagination-info {
  font-variant-numeric: tabular-nums;
}

.dept-pagination-size {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.dept-pagination-size select {
  padding: 3px 6px;
  border: 1px solid #e2e8f0;
  border-radius: 4px;
  background: #fff;
  font-size: 13px;
}

.dept-pagination-ops {
  display: flex;
  gap: 6px;
  margin-left: auto;
}

.muted {
  color: rgba(0, 0, 0, 0.5);
}
</style>
