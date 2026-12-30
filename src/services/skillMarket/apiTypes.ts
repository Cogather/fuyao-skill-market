/** 设计文档统一响应壳 */
export type ApiMeta = {
  number?: number;
  message: string;
  success: boolean;
};

export type ApiEnvelope<T> = {
  code: number;
  message: string;
  meta?: ApiMeta;
  data: T;
};

export type UserDepartmentDto = {
  departmentL1: string;
  departmentL2: string;
  departmentL3: string;
  departmentL4: string;
  departmentL5: string;
  departmentL6: string;
};

export type ExpertDepartmentLevelDto = {
  departmentId?: string | number;
  departmentName?: string;
  departmentLevel?: number;
  deptId?: string | number;
  deptName?: string;
  deptLevel?: number;
};

export type ExpertDeptDto = {
  dept3?: string;
  dept4?: string;
  dept5?: string;
  dept6?: string;
  dept7?: string;
  dept8?: string;
  [key: string]: unknown;
};
export type ExpertCheckDto = {
  isExpert: boolean;
  expertName?: string;
  dept?: ExpertDeptDto;
  departmentList?: ExpertDepartmentLevelDto[];
  departments?: ExpertDepartmentLevelDto[];
  departmentInfo?: Record<string, unknown>;
  departmentHierarchy?: Record<string, unknown>;
  [key: string]: unknown;
};

export type BusinessDimensionDto = {
  categoryId: number | string;
  dimensionCode?: string;
  categoryName?: string;
  name?: string;
  nameEn?: string;
  level?: number;
  sortNo: number;
  enabled: 0 | 1;
  createdAt: string;
  updatedAt: string;
  children?: BusinessDimensionDto[];
};

/** §3.3.12 */
export type SuperAdminDto = {
  id: number;
  employeeNo: string;
  employeeName: string | null;
  enabled: boolean;
  remark: string | null;
};

export type SuperAdminCreateBody = {
  employeeNo: string;
  employeeName?: string;
  enabled: boolean;
  remark?: string;
};

export type SuperAdminUpdateBody = {
  enabled?: boolean;
  employeeName?: string | null;
  remark?: string | null;
};

export type SkillListParamsDto = {
  userId?: string;
  keyword?: string;
  level?: string;
  orgId?: number;
  /** §3.3.3 市场列表：按部门层级精确过滤，可与 L2～L6 组合 AND */
  departmentL1?: string;
  departmentL2?: string;
  departmentL3?: string;
  departmentL4?: string;
  departmentL5?: string;
  departmentL6?: string;
  categoryGroupName?: string;
  category?: string;
  /** 多选标签并集，逗号分隔，如 `pdf,api`（与设计文档 §3.3.3 一致） */
  tagList?: string;
  /** 单标签，兼容旧参数；优先使用 tagList */
  tag?: string;
  qualityMark?: string;
  badge?: string;
  scored?: boolean;
  minRating?: number;
  pageNum: number;
  pageSize: number;
};

export type SkillListRecordDto = {
  id: number;
  name: string;
  description: string;
  author: string;
  createdBy?: string;
  version: string;
  category: string;
  categoryGroupName: string;
  tags: string;
  level: string;
  status: string;
  orgId?: number | null;
  orgName: string | null;
  departmentL1?: string;
  departmentL2?: string;
  departmentL3?: string;
  departmentL4?: string;
  departmentL5?: string;
  departmentL6?: string;
  downloads: number;
  /** Skill 累计调用量 */
  totalAccess?: number;
  likes: number;
  dislikes: number;
  rating: number;
  qualityMark: string | null;
  qualityBadges: string[];
  scored: boolean;
  updatedAt: string;
};

export type SkillListPayloadDto = {
  total: number;
  records: SkillListRecordDto[];
};

/**
 * 目录树：`string[]` 为相对路径列表；`string` 可为已排版树文本、换行分隔路径或 JSON 数组字符串。
 */
export type SkillFileTreeField = string | string[];

/** §4.3 `GET /api/skills/my` */
export type MySkillsParams = {
  userId?: string;
  pageNo: number;
  pageSize: number;
  keyword?: string;
  /** 个人级 / 组织级 / 组织审核中 / 组织已驳回 等，取决于后端 */
  status?: string;
};

export type MySkillListRecordDto = SkillListRecordDto & {
  currentVersion?: string;
  totalDownloads?: number;
};

/**
 * `POST /api/skills/upload/parse`：仅解析压缩包内 SKILL.md，不写入市场。
 * 字段以后端实际响应为准；`nameExists` 表示与已有市场 Skill 重名。
 */
export type SkillUploadParseResultDto = {
  name: string;
  version: string;
  description: string;
  requirements?: string;
  author: string;
  category: string;
  categoryGroupName?: string;
  tags: string[];
  level?: string;
  nameExists?: boolean;
  canSubmit?: boolean;
  warnings?: string[];
  fileTree?: SkillFileTreeField;
};

/** `GET /api/skills/{id}/versions` 单条版本记录（接口返回数组元素） */
export type SkillVersionListItemDto = {
  id: number | string;
  skillId: number | string;
  version: string;
  packagePath: string;
  skillMdContent: string;
  fileTree: SkillFileTreeField;
  createdBy: string;
  createdAt: string;
  mrTitle?: string | null;
  mrDescription?: string | null;
  /** 0 正常，1 已下架（已下架版本不可下载） */
  deleted: number;
};

/** `DELETE /api/skills/{id}/all`：query 传操作者工号 */
export type SkillDeleteAllParams = {
  /** 操作者工号；与全局其它 Skill 接口 query 字段一致 */
  userId: string;
};

/** `DELETE /api/skills/{id}` 下架指定版本：query 传 `version` 与 `userId` */
export type SkillUnpublishVersionParams = {
  version: string;
  userId: string;
};

export type SkillDetailDto = {
  id: number;
  name: string;
  description: string;
  requirements: string;
  author: string;
  createdBy?: string;
  version: string;
  category: string;
  categoryGroupName: string;
  tags: string[];
  level: string;
  status: string;
  orgName: string | null;
  downloads: number;
  /** Skill 累计调用量 */
  totalAccess?: number;
  likes: number;
  dislikes: number;
  rating: number;
  qualityMark: string | null;
  qualityBadges: string[];
  lastReviewComment: string | null;
  lastReviewedAt: string | null;
  fileTree: SkillFileTreeField;
  skillMdContent: string;
};

/** §3.3.3.2.1 `POST /api/skills/{id}/download` */
export type SkillDownloadSourcePage = 'market' | 'detail' | 'my-publish';

export type SkillDownloadRequestBody = {
  userId?: string;
  sourcePage?: SkillDownloadSourcePage;
  /** 可选；版本页下载时由前端传入，可与 query `version` 同时存在以兼容不同后端 */
  version?: string;
};

export type SkillDownloadResultDto = {
  id: number;
  skillId: number;
  name: string;
  version: string;
  currentVersion: string;
  description: string;
  downloads: number;
  packagePath: string;
  downloadUrl: string;
  tags: string;
};

/** §3.3.3.2.2 `GET /api/skills/{id}/download-stats` */
export type SkillDownloadStatsParams = {
  userId?: string;
  startDate?: string;
  endDate?: string;
  granularity?: 'day';
};

export type SkillDownloadTrendPointDto = {
  statDate: string;
  downloads: number;
};

export type SkillDownloadStatsDto = {
  skillId: number;
  name: string;
  totalDownloads: number;
  currentDownloads: number;
  startDate?: string;
  endDate?: string;
  granularity?: string;
  trend: SkillDownloadTrendPointDto[];
};

export type UploadSkillResultDto = {
  skillId: number;
  name: string;
  description: string;
  requirements: string;
  author: string;
  createdBy?: string;
  version: string;
  category: string;
  categoryGroupName: string;
  tags: string[];
  level: string;
  status: string;
  orgId: number | null;
  orgName: string | null;
  ownerUser: string;
  ownerName: string;
  departmentL1: string;
  departmentL2: string;
  departmentL3: string;
  departmentL4: string;
  departmentL5: string;
  departmentL6: string;
  downloads: number;
  fileDir: string;
  packagePath: string;
  fileTree: SkillFileTreeField;
  skillMdContent: string;
  createdAt: string;
  updatedAt: string;
  likes: number | null;
  dislikes: number | null;
  rating: number | null;
  qualityMark: any;
  qualityBadges: any[];
  scored: boolean;
};

/**
 * 自进化草稿（skill draft）实体，对应 `GET /api/skill-drafts` 列表项与详情。
 * `skillStatus`：`PENDING` 待审批 / `APPROVED` 已通过 / `REJECTED` 已驳回。
 */
export type SkillDraftDto = {
  skillId: string;
  skillName: string;
  description: string;
  /** 草稿类型，为空时前端默认展示为「轨迹提取skill」 */
  type?: string;
  userId: string;
  archiveData: string;
  archiveSize: number;
  sessionId: string;
  sessionCreateTime: string;
  skillGenerateTime: string;
  skillStatus: 'PENDING' | 'APPROVED' | 'REJECTED' | string;
  downloadCount: number;
  ide: string;
  codeRepo: string;
  firstMessage: string;
  version: string;
  skillMdContent: string;
  fileTree: SkillFileTreeField;
  createdAt: string;
  updatedAt: string | null;
};

/** `GET /api/skill-drafts` 查询参数 */
export type SkillDraftListParams = {
  userId?: string;
  skillStatus?: string;
  skillName?: string;
  pageNo?: number;
  pageSize?: number;
};

/** `POST /api/skill-drafts/{id}/approve` query 参数 */
export type SkillDraftApproveParams = {
  /** 审批人工号 */
  userId: string;
};

/** `POST /api/skill-drafts/{id}/reject` query 参数 */
export type SkillDraftRejectParams = {
  /** 审批人工号 */
  userId: string;
  /** 驳回原因 */
  reason?: string;
};

/** `POST /api/skill-drafts/{id}/download` query 参数 */
export type SkillDraftDownloadParams = {
  /** 操作人工号 */
  userId: string;
};

export type CreateSkillBody = {
  userId?: string;
  name: string;
  description: string;
  requirements?: string;
  author: string;
  version: string;
  category: string;
  tags?: string;
  packagePath: string;
  skillMdContent: string;
  fileTree: SkillFileTreeField;
};

export type CreateSkillResultDto = {
  skillId: number;
  level: string;
  status: string;
};

export type SyncApplicationBody = {
  userId?: string;
  targetOrgId: number;
  reason: string;
};

export type SyncUpdateApplicationBody = {
  userId?: string;
  targetOrgId: number;
  version: string;
  updateReason: string;
};

export type SyncApplicationResultDto = {
  applicationId: number;
  status: string;
  skillStatus?: string;
  syncType?: string;
};

export type SyncReviewBody = {
  decision: 'approve' | 'reject';
  comment: string;
};

export type SyncApplicationsParams = {
  tab: 'pending' | 'done';
  orgId?: number;
  pageNo: number;
  pageSize: number;
};

/** 审核中心列表行（接口可只返回部分字段，前端做展示补全） */
export type SyncApplicationListItemDto = {
  id: number;
  skillId?: number;
  skillName: string;
  applyType?: string;
  targetLevel?: string;
  targetOrgId?: number;
  targetOrgName?: string;
  reason?: string;
  reasonDetail?: string;
  approverLabel?: string;
  status?: string;
  reviewResult?: string;
  reviewComment?: string;
  completedAt?: string;
};

export type OrganizationDto = {
  id: number;
  orgName: string;
  orgCode: string;
  admins: string;
  enabled: number;
};

export type OrganizationUpsertBody = {
  orgName: string;
  orgCode: string;
  admins: string;
  enabled: number;
};

export type SkillPlanningDepartmentAdminsBody = {
  userId: string;
  adminUserIds: string;
  l3DeptCode: string | null;
  l3DeptName: string | null;
  l4DeptCode: string | null;
  l4DeptName: string | null;
  l5DeptCode: string | null;
  l5DeptName: string | null;
  l6DeptCode: string | null;
  l6DeptName: string | null;
};
export type QueryHarnessPermissionUsersParams = {
  userId: string;
  l3DeptCode: string;
  l4DeptCode: string;
  l5DeptCode: string;
  l6DeptCode: string;
};

export type UpdateHarnessPermissionUsersRequest = {
  adminUserIds: string;
  l3DeptCode: string;
  l3DeptName: string;
  l4DeptCode: string;
  l4DeptName: string;
  l5DeptCode: string;
  l5DeptName: string;
  l6DeptCode: string;
  l6DeptName: string;
  userId: string;
};

/**
 * 市场总览等部门级联：全量部门树（设计文档未定稿）。
 * 节点字段与 `DashboardOverviewDto.deptTree` 单节点对齐，便于后端与 Mock 复用。
 */
export type DepartmentTreeNodeDto = {
  deptId?: string | number;
  deptCode?: string | number;
  deptName: string;
  deptLevel: number;
  children?: DepartmentTreeNodeDto[];
};

export type DashboardOverviewParams = {
  system: 'fuyao' | 'company';
  statDate?: string;
  deptLevel?: number;
  deptName?: string;
  metric?: 'count' | 'downloads';
};

export type DashboardOverviewDto = {
  system: string;
  statDate: string;
  kpis: {
    totalSkills?: number;
    /** 兼容部分旧文档里的字段名；优先使用 totalSkills */
    skillCount?: number;
    personalSkillCount: number;
    verifiedSkillCount: number;
    downloads: number;
  };
  deptTree: {
    deptName: string;
    deptLevel: number;
    totalSkills?: number;
    skillCount?: number;
    downloads: number;
    children: unknown[];
  }[];
  rankings: { name: string; totalSkills?: number; skillCount?: number; downloads: number }[];
  topSkills: {
    skillId: number;
    name: string;
    downloads: number;
    likes: number;
    dislikes: number;
    rating: number;
    qualityBadges: string[];
  }[];
};

export type QualityReviewListParams = {
  reviewMonth: string;
  deptLevel?: number;
  deptName?: string;
  reviewStatus?: string;
  keyword?: string;
  pageNo: number;
  pageSize: number;
};

export type QualityReviewSaveBody = {
  reviewMonth: string;
  deptLevel: number;
  deptName: string;
  items: {
    skillId: number;
    score: number;
    qualityMark: string;
    reviewComment: string;
  }[];
};

export type QualityReviewArchiveBody = {
  reviewMonth: string;
  deptLevel?: number;
  deptName?: string;
};

export type ExpertReviewDimensionDto = {
  dimensionId: string;
  name: string;
  description: string;
  weight: number;
};

export type ReviewBadgeDto = {
  badgeId: string;
  name: string;
  description: string;
};

export type ExpertReviewDimensionScoreDto = {
  dimensionId: string;
  score?: number;
  reason?: string;
};

export type SkillExpertReviewDetailDto = {
  reviewId: string;
  skillId: string;
  aiScore: number;
  reviewStatus: 'pending' | 'draft' | 'submitted';
  totalScore?: number | null;
  dimensionScores: ExpertReviewDimensionScoreDto[];
  badgeIds: string[];
  badgeReason?: string;
  overallOpinion?: string;
  updatedAt?: string;
};

export type ExpertReviewDraftBody = {
  reviewId?: string;
  totalScore?: number | null;
  dimensionScores: ExpertReviewDimensionScoreDto[];
  badgeIds: string[];
  badgeReason?: string;
  overallOpinion?: string;
};

export type ExpertReviewSubmitBody = {
  reviewId: string;
  totalScore: number;
  dimensionScores: {
    dimensionId: string;
    score: number;
    reason: string;
  }[];
  badgeIds: string[];
  badgeReason?: string;
  overallOpinion?: string;
};

/** Skill 清单详情中的统一评估查询参数；后端契约确认后可在 service 层集中调整。 */
export type SkillEvaluationDetailParams = {
  skillName: string;
  version: string;
};

export type SkillEvaluationDimensionDto = {
  id: string;
  name: string;
  score: number;
  max: number;
  confidence?: string;
  low_confidence?: boolean;
  evidence?: string;
  rationale?: string;
  raw_score?: number;
  adjusted_by_precheck?: boolean;
  adjustment_reason?: string;
  derivation_reason?: string;
};

export type SkillEvaluationFindingDto = {
  id: string;
  severity?: string;
  dimensions?: string[];
  evidence?: string;
  message: string;
};

export type SkillEvaluationImprovementDto = {
  action: string;
  linked_finding_ids?: string[];
  linked_dimensions?: string[];
};

export type SkillEvaluationCriticalIssueDto =
  | string
  | {
      id?: string;
      severity?: string;
      dimensions?: string[];
      evidence?: string;
      message?: string;
      title?: string;
      description?: string;
    };

export type SkillEvaluationMetricGlossaryDto = {
  dimensions?: Record<string, string>;
  knowledge_ratio?: string;
  confidence?: string;
  pattern?: string;
};

/** Skill 清单详情中的统一评估响应数据。 */
export type SkillEvaluationDetailDto = {
  skillName: string;
  version: string;
  taskId?: string;
  state?: string;
  modelName?: string;
  total?: number;
  max?: number;
  percent?: number;
  grade?: string;
  pattern?: string;
  knowledgeRatio?: {
    E?: number;
    A?: number;
    R?: number;
  };
  dimensions?: SkillEvaluationDimensionDto[];
  findings?: SkillEvaluationFindingDto[];
  improvements?: SkillEvaluationImprovementDto[];
  criticalIssues?: SkillEvaluationCriticalIssueDto[];
  top3Improvements?: string[];
  metricGlossary?: SkillEvaluationMetricGlossaryDto;
  createTime?: string;
  updateTime?: string;
};

/** 评估接口不返回公共响应中的 code 字段，因此单独定义响应结构。 */
export type SkillEvaluationDetailResponseDto = {
  meta: ApiMeta;
  data: SkillEvaluationDetailDto | null;
};

/** Skill 清单新增（POST /management/add） */
export type CreateSkillMasterManagementParams = {
  userId: string;
  dimType: string;
  dimCode: string;
  dimName: string;
};

/** Skill 清单新增来源：规划（直接新建）/ 引用（从 Skill 广场引入） */
export type SkillMasterSkillSource = '规划' | '引用';

export type CreateSkillMasterManagementBody = {
  skillName: string;
  skillDescription: string;
  ownerName: string;
  ownerId: string;
  developOwnerName: string;
  developOwnerId: string;
  planFinishDate: string;
  /** 来源标识：规划（直接新建）/ 引用（从 Skill 广场引入） */
  skillSource?: SkillMasterSkillSource;
};

export type CreateCommandMasterManagementBody = Omit<
  CreateSkillMasterManagementBody,
  'skillName' | 'skillDescription'
> & {
  commandName: string;
  commandDescription: string;
};

export type CreateAgentMasterManagementBody = Omit<
  CreateSkillMasterManagementBody,
  'skillName' | 'skillDescription'
> & {
  agentName: string;
  agentDescription: string;
};

export type HarnessAssetQueryStatus = '开发中' | '待发布' | '已发布';

/** 资产清单统一筛选列表（POST /api/harness/components/query）。 */
export type QueryHarnessAssetComponentsBody = {
  userId: string;
  deptCode?: string;
  productCode?: string;
  keyword?: string;
  status?: HarnessAssetQueryStatus;
  type: 'AGENT' | 'SKILL' | 'COMMAND' | 'EXTENSION';
  sortBy: 'updatedAt';
  sortOrder: 'desc';
  pageNo: number;
  pageSize: number;
};

export type HarnessAssetComponentDto = {
  name: string;
  description: string;
  /** 组件查询记录返回的资产类型。 */
  type?: QueryHarnessAssetComponentsBody['type'];
  latestVersion: string | null;
  status: string;
  skillId?: string | null;
  agentId?: string | null;
  commandId?: string | null;
  owner?: string | null;
  developer?: string | null;
  /** Extension 当前版本的发布人；原子资产不使用。 */
  publisher?: string | null;
  /** 兼容组件列表以版本上传人命名发布人的响应。 */
  uploadedBy?: string | null;
  category: string;
  updatedAt: string;
  dimType?: string | null;
  dimCode?: string | null;
  dimName?: string | null;
  firstScene?: string | null;
  secondScene?: string | null;
  canPublish?: boolean;
  canEdit?: boolean | null;
};

export type HarnessAssetComponentsResponse = {
  meta: ApiMeta;
  data: {
    records: HarnessAssetComponentDto[];
    total: number;
    pageNo: number;
    pageSize: number;
  };
};

/** 点击资产卡片查询详情；Extension 的 name 为二级场景编码。 */
export type QueryHarnessAssetComponentDetailParams = {
  userId: string;
  type: QueryHarnessAssetComponentsBody['type'];
  name: string;
};

export type HarnessAssetComponentDetailDto = {
  name: string;
  description: string;
  category: string;
  ownerName: string | null;
  ownerId: string | null;
  developerName: string | null;
  developerId: string | null;
  /** 仅明确返回 true 时允许编辑，未返回时使用列表的显式权限。 */
  canEdit?: boolean | null;
  type: QueryHarnessAssetComponentsBody['type'];
  firstScene: string | null;
  secondScene: string | null;
  versions: Array<{
    version: string;
    uploadedAt: string | null;
    uploadedBy: string;
    /** 当前版本对应的来源仓地址。 */
    reportUrl?: string | null;
    /** 兼容部分环境返回的来源仓字段名。 */
    repoUrl?: string | null;
    /** 当前版本来源 MR 的标题与描述。 */
    mrTitle?: string | null;
    mrDescription?: string | null;
    releaseNote?: string | null;
  }>;
};

export type QueryExtensionVersionHistoryParams = {
  userId: string;
  dimType: string;
  dimCode: string;
  name: string;
  version?: string;
};

export type ExtensionFrozenComponentDto = {
  name: string;
  version: string;
};

export type ExtensionVersionHistoryDto = {
  extensionName: string;
  version: string;
  description: string;
  dimType: string;
  dimCode: string;
  dimName: string;
  targetOrgCode: string;
  targetOrgName: string;
  operatorName: string;
  publishStatus: string;
  releaseType: string;
  agents: ExtensionFrozenComponentDto[];
  commands: ExtensionFrozenComponentDto[];
  skills: ExtensionFrozenComponentDto[];
};

/** Skill 清单查询（POST /management/query）；字段均可为空 */
export type QuerySkillMasterManagementBody = {
  userId: string;
  keyword?: string;
  dimType?: string;
  dimCode?: string;
  dimName?: string;
  statusList?: string[];
  ownerId?: string;
  developOwnerId?: string;
  sortBy?: string;
  sortOrder?: string;
  pageNum?: number;
  pageSize?: number;
};

/** Skill 清单查询行 */
export type SkillMasterManagementVersionDto = {
  version: string;
  uploadedAt?: string | null;
  mrId?: string | null;
  repoUrl?: string | null;
  reportUrl?: string | null;
  mrTitle?: string | null;
  mrDescription?: string | null;
  releaseNote?: string | null;
  tagName?: string | null;
};

export type SkillMasterManagementItemDto = {
  id: string | number;
  skillName: string;
  skillDescription: string;
  dimType: string;
  dimCode: string;
  dimName: string;
  ownerName: string;
  ownerId: string;
  developOwnerName: string;
  developOwnerId: string;
  status: string;
  planFinishDate: string;
  createdAt?: number[] | string | null;
  updatedAt?: number[] | string | null;
  skillMatchId?: string | null;
  skillMatchLevel?: string | null;
  /** 来源：规划（直接新建）/ 引用（从 Skill 广场引入） */
  skillSource?: string;
  referenceCount?: number;
  planningCount?: number;
  planningReferenceCount?: number;
  supplementCount?: number;
  configCount?: number;
  relatedPlanningCount?: number;
  versions?: SkillMasterManagementVersionDto[] | null;
};

/** Skill 清单更新（PUT /management/update） */
export type UpdateSkillMasterManagementParams = {
  userId: string;
  dimType: string;
  dimCode: string;
  dimName: string;
};

export type UpdateSkillMasterManagementBody = {
  id: string | number;
  skillName?: string;
  skillDescription?: string;
  ownerName?: string;
  ownerId?: string;
  developOwnerName?: string;
  developOwnerId?: string;
  planFinishDate?: string;
  /** 来源标识：规划（直接新建）/ 引用（从 Skill 广场引入） */
  skillSource?: SkillMasterSkillSource;
};

export type UpdateCommandMasterManagementBody = Omit<
  UpdateSkillMasterManagementBody,
  'skillName' | 'skillDescription'
> & {
  commandName?: string;
  commandDescription?: string;
};

export type UpdateAgentMasterManagementBody = Omit<
  UpdateSkillMasterManagementBody,
  'skillName' | 'skillDescription'
> & {
  agentName?: string;
  agentDescription?: string;
};

/** Shared query params for Skill planning/master import and export. */
export type SkillTransferParams = {
  userId: string;
  dimType: string;
  dimCode: string;
  dimName: string;
};

export type SkillPlanningSupplementEntity = {
  activityNodeName: string;
  firstScene: string;
  level: string;
  name: string;
  offeringId: string;
  offeringName: string;
  secondScene: string;
  subActivityNodeName: string;
  description: string;
  owner: string;
  developOwner: string;
  planedCompleteDate: string;
  status: string;
  deptCode: string;
  deptName: string;
  planDeptCode: string;
  planDeptName: string;
  l5DeptCode: string;
  l5DeptName: string;
  l4DeptCode: string;
  l4DeptName: string;
  l3DeptCode: string;
  l3DeptName: string;
  l2DeptCode: string;
  l2DeptName: string;
  l1DeptCode: string;
  l1DeptName: string;
  createTime: string;
  updateTime: string;
};

/** Skill 规划补充新增（POST /config/add） */
export type SkillPlanningSupplementMutationParams = {
  userId: string;
  dimCode: string;
  dimType: string;
  dimName: string;
};

export type CreateSkillPlanningSupplementBody = {
  activityNodeName: string;
  dimCode: string;
  dimName: string;
  dimType: string;
  firstScene: string;
  secondScene: string;
  skillName: string;
  subActivityNodeName: string;
};

export type CreateCommandPlanningSupplementBody = Omit<
  CreateSkillPlanningSupplementBody,
  'skillName'
> & {
  commandName: string;
};

export type CreateAgentPlanningSupplementBody = Omit<
  CreateSkillPlanningSupplementBody,
  'skillName'
> & {
  agentName: string;
};

/** Skill 规划补充查询（POST /config/query） */
export type QuerySkillPlanningSupplementParams = {
  userId: string;
  dimType: string;
  dimCode: string;
  dimName: string;
  keyword?: string;
  pageNum?: number;
  pageSize?: number;
};

export type QuerySkillPlanningSupplementQuery = {
  activityNodeName?: string[];
  departmentL3?: string;
  departmentL4?: string;
  departmentL5?: string;
  departmentL6?: string;
  departmentL7?: string;
  departmentL8?: string;
  deptCode?: string;
  deptCodes?: string[];
  firstScene?: string[];
  keyword?: string;
  level?: string[];
  pageNum?: number;
  pageSize?: number;
  secondScene?: string[];
  sortBy?: string;
  sortOrder?: string;
  status?: string[];
  subActivityNodeName?: string[];
};

export type QuerySkillPlanningSupplementBody = {
  query: QuerySkillPlanningSupplementQuery;
};

/** Skill 规划补充列表行（查询返回；展示字段可能随 Skill 清单关联带回） */
export type SkillPlanningSupplementItemDto = {
  id: string | number;
  skillName?: string;
  name?: string;
  firstScene: string;
  secondScene: string;
  activityNodeName: string;
  subActivityNodeName: string;
  dimType?: string;
  dimCode?: string;
  dimName?: string;
  level?: string;
  offeringId?: string;
  offeringName?: string;
  skillDescription?: string;
  description?: string;
  ownerName?: string;
  ownerId?: string;
  owner?: string;
  developOwnerName?: string;
  developOwnerId?: string;
  developOwner?: string;
  status?: string;
  planFinishDate?: string;
  planedCompleteDate?: string;
  deptCode?: string;
  deptName?: string;
  planDeptCode?: string;
  planDeptName?: string;
  planningDeptCode?: string;
  planningDeptName?: string;
  l5DeptCode?: string;
  l5DeptName?: string;
  l4DeptCode?: string;
  l4DeptName?: string;
  l3DeptCode?: string;
  l3DeptName?: string;
  l2DeptCode?: string;
  l2DeptName?: string;
  l1DeptCode?: string;
  l1DeptName?: string;
  createTime?: string;
  updateTime?: string;
};

/** Skill 规划补充更新（PUT /config/update） */
export type UpdateSkillPlanningSupplementBody = CreateSkillPlanningSupplementBody & {
  id: string | number;
};

export type UpdateCommandPlanningSupplementBody = CreateCommandPlanningSupplementBody & {
  id: string | number;
};

export type UpdateAgentPlanningSupplementBody = CreateAgentPlanningSupplementBody & {
  id: string | number;
};

/** Skill 规划补充批量删除（DELETE /config/batch_delete） */
export type BatchDeleteSkillPlanningSupplementBody = {
  ids: Array<string | number>;
};
