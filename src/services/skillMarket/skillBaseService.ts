import httpRequest from '@/services/skillMarket/request';
import type { AxiosResponse } from 'axios';
import type { HarnessBatchPublishInput, HarnessBatchPublishQuery } from './batchAssetPublishTypes';
import type {
  ExtensionBypassDownloadInput,
  ExtensionBypassIdentity,
  ExtensionBypassInheritInput,
  ExtensionLayoutInput,
  ExtensionStructureComponent,
} from './extensionBypassService';
import type {
  ApiEnvelope,
  BatchDeleteSkillPlanningSupplementBody,
  CreateAgentMasterManagementBody,
  CreateAgentPlanningSupplementBody,
  CreateCommandMasterManagementBody,
  CreateCommandPlanningSupplementBody,
  CreateSkillMasterManagementBody,
  CreateSkillMasterManagementParams,
  CreateSkillPlanningSupplementBody,
  ExpertCheckDto,
  MySkillListRecordDto,
  MySkillsParams,
  SkillEvaluationDetailParams,
  SkillEvaluationDetailResponseDto,
  SkillPlanningDepartmentAdminsBody,
  QuerySkillMasterManagementBody,
  QueryHarnessAssetComponentsBody,
  HarnessAssetComponentsResponse,
  QueryHarnessAssetComponentDetailParams,
  HarnessAssetComponentDetailDto,
  QueryExtensionVersionHistoryParams,
  ExtensionVersionHistoryDto,
  QueryHarnessPermissionUsersParams,
  QuerySkillPlanningSupplementParams,
  SkillPlanningSupplementMutationParams,
  SkillTransferParams,
  UpdateAgentMasterManagementBody,
  UpdateAgentPlanningSupplementBody,
  UpdateCommandMasterManagementBody,
  UpdateCommandPlanningSupplementBody,
  UpdateSkillMasterManagementBody,
  UpdateSkillMasterManagementParams,
  UpdateHarnessPermissionUsersRequest,
  UpdateSkillPlanningSupplementBody,
} from './apiTypes';

export interface SceneOptionGroupsParams {
  userId: string;
  /** 部门级 / 产品级 */
  dimType: string;
  dimCode: string;
  dimName: string;
}

export interface ScenePair {
  firstScene: string;
  secondScene: string;
  tags: string[];
}

export interface SceneOptionGroupRow extends ScenePair {
  deptCode: string;
  deptName: string;
  firstSceneDescription?: string | null;
  sort: number;
  referenceCount: number;
}

export type SceneOptionGroupsResponse = ApiEnvelope<SceneOptionGroupRow[]> | SceneOptionGroupRow[];

export interface ActivityOptionGroupRow {
  deptCode: string;
  deptName: string;
  activityNodeName: string;
  subActivityNodeName: string;
  sort: number;
  referenceCount: number;
}

export type ActivityOptionGroupsResponse =
  ApiEnvelope<ActivityOptionGroupRow[]> | ActivityOptionGroupRow[];

export interface RefreshTaxonomyItem {
  firstScene?: string;
  firstSceneDescription?: string | null;
  secondScene?: string;
  activityNodeName?: string;
  subActivityNodeName?: string;
  sort: number;
}

export interface RefreshSceneOptionGroupsBody {
  scenes: RefreshTaxonomyItem[];
}

export interface RefreshActivityOptionGroupsBody {
  activities: RefreshTaxonomyItem[];
}

export interface QueryHarnessDeptProductsParams {
  deptCode: string;
  userName?: string;
}

const _corecode_env = import.meta.env.VITE_SKILL_CORE_CODE_PROD_URL;

export const corecode = _corecode_env;

export const ai = import.meta.env.VITE_SKILL_CORE_CODE_URL;

function resolveWebfrondOrigin(raw: string | undefined): string {
  if (!raw) {
    return '';
  }
  try {
    return new URL(raw).origin;
  } catch {
    return raw;
  }
}

export const webfrondUrl = resolveWebfrondOrigin(import.meta.env.VITE_WEBFROND_APP_BASE);

const transportIsHttp = import.meta.env.VITE_SKILL_MARKET_TRANSPORT === 'http';
let departmentLinkLogSequence = 0;

function errorResponseData(error: unknown): unknown {
  if (!error || typeof error !== 'object') return error;
  const response = (error as Record<string, unknown>).response;
  if (!response || typeof response !== 'object') return response ?? error;
  return (response as Record<string, unknown>).data ?? response;
}

/** HTTP 模式部门选择链路日志：同时保留原始 response，便于排查权限、产品和部门树问题。 */
function withDepartmentLinkResponseLog<T>(
  methodName: string,
  endpoint: string,
  requestParams: unknown,
  request: () => Promise<T>,
): Promise<T> {
  if (!transportIsHttp) return request();

  departmentLinkLogSequence += 1;
  const traceId = `dept-link-${Date.now()}-${departmentLinkLogSequence}`;
  const startedAt = Date.now();
  return request().then(
    (response) => {
      console.info(`[部门选择链路][${methodName}] response`, {
        traceId,
        endpoint,
        requestParams,
        durationMs: Date.now() - startedAt,
        response,
      });
      return response;
    },
    (error: unknown) => {
      console.error(`[部门选择链路][${methodName}] error response`, {
        traceId,
        endpoint,
        requestParams,
        durationMs: Date.now() - startedAt,
        response: errorResponseData(error),
      });
      return Promise.reject(error);
    },
  );
}

export const skillBaseService = {
  // 获取用户部门信息
  getUserDepartment: (params: any): any => {
    return httpRequest.fuyao<any>({
      url: '/dataengineering/config-center/hw-userinfo',
      method: 'get',
      params,
    });
  },

  // skill压缩包解析接口
  parseSkillPackage: (formData: FormData, params: any): any => {
    return httpRequest.skill<any>({
      url: '/upload/parse',
      method: 'post',
      data: formData,
      params: params,
      headers: {
        'Content-Type': 'multipart/form-data',
      },
    });
  },

  // skill压缩包上传接口
  uploadSkillPackage: (formData: FormData, params?: any): any => {
    return httpRequest.skill<any>({
      url: '/upload',
      method: 'post',
      withCredentials: true,
      data: formData,
      params: params,
      headers: {
        'Content-Type': 'multipart/form-data',
      },
    });
  },

  // storage file上传接口
  uploadStorageFile: (formData: FormData): any => {
    return httpRequest.fuyao<any>({
      url: '/resource/resource-management/v1/storage/file',
      method: 'post',
      data: formData,
      headers: {
        'Content-Type': 'multipart/form-data',
      },
    });
  },

  // workspace清理并上传接口 (FormData 参数名：flie)
  clearAndUploadWorkspace: (formData: FormData, userId: string, agentId: string): any => {
    return httpRequest.direct<any>({
      baseURL: ai,
      url: `/aiapp-v2/v1/skills/${userId}/${agentId}/workspace/clear-and-upload`,
      method: 'post',
      data: formData,
      headers: {
        'Content-Type': 'multipart/form-data',
      },
    });
  },

  // skill创建接口
  createSkill: (body: any): any => {
    return httpRequest.skill<any>({
      url: '',
      method: 'post',
      data: body,
    });
  },

  // skill列表查询接口
  querySkillList: (params: any): any => {
    return httpRequest.skill<any>({
      url: '',
      method: 'get',
      params,
    });
  },

  // skill清单列表引入skill广场列表接口
  querySkillmarketList: (params: any): any => {
    return httpRequest.harnessSkill<any>({
      url: '/management/market-skills',
      method: 'get',
      params,
    });
  },

  // 我的发布列表查询接口
  queryMySkills: (params: MySkillsParams): Promise<ApiEnvelope<MySkillListRecordDto[]>> => {
    return httpRequest.skill<ApiEnvelope<MySkillListRecordDto[]>>({
      url: '/my',
      method: 'get',
      params,
    });
  },

  // 组织级发布-当前用户有发布权限的组织列表
  querySkillOrgPublishOrganizations: (params?: any): any => {
    return httpRequest.skill<any>({
      url: '/org-publish/orgs',
      method: 'get',
      params,
    });
  },

  // 组织级发布提交（FormData 创建发布任务，进入解析/校验 -> 组织审批流程）
  submitSkillOrgPublish: (formData: FormData, params?: any): any => {
    return httpRequest.skill<any>({
      url: '/org-publish',
      method: 'post',
      withCredentials: true,
      data: formData,
      params: params,
      headers: {
        'Content-Type': 'multipart/form-data',
      },
    });
  },

  // 组织级发布任务清单（进度页）
  querySkillOrgPublishTasks: (params?: any): any => {
    return httpRequest.skill<any>({
      url: '/org-publish/tasks',
      method: 'get',
      params,
    });
  },

  // projSkill发布到市场接口
  publishProjSkill: (body: any): any => {
    return httpRequest.skill<any>({
      url: '/publish-to-market',
      method: 'post',
      data: body,
    });
  },

  // skill下载接口
  downloadSkill: (params: any, id: string): any => {
    return httpRequest.skill<any>({
      url: `/${id}/download`,
      method: 'post',
      params: params,
    });
  },
  downloadSkillStream: (id: string, params: any): Promise<AxiosResponse> =>
    httpRequest.skill<AxiosResponse>({
      url: `/${id}/download/stream`,
      method: 'get',
      params,
      responseType: 'blob',
    }),
  // 单个skill下载量统计接口
  downloadSkillStats: (id: string, params: any): any => {
    return httpRequest.skill<any>({
      url: `/${id}/download-stats`,
      method: 'get',
      params,
    });
  },

  // skill详情查询接口
  querySkillDetail: (id: string): any => {
    return httpRequest.skill<any>({
      url: `/${id}`,
      method: 'get',
    });
  },

  // 获取skill详情文件内容
  querySkillFile: (skillId: string, params: any): any => {
    return httpRequest.skill<any>({
      url: `/${skillId}/fileContent`,
      method: 'get',
      params,
    });
  },

  /** `GET /api/skills/{id}/versions` 版本列表 */
  querySkillVersions: (id: string): any => {
    return httpRequest.skill<any>({
      url: `/${id}/versions`,
      method: 'get',
    });
  },

  /** `DELETE /api/skills/{id}/all` 删除 Skill 及全部版本；params 含操作者工号 userId */
  deleteSkillAll: (id: string, params: any): any => {
    return httpRequest.skill<any>({
      url: `/${id}/all`,
      method: 'delete',
      params,
    });
  },

  /** `DELETE /api/skills/{id}` 下架指定版本；params 含 version、userId */
  unpublishSkillVersion: (id: string, params: any): any => {
    return httpRequest.skill<any>({
      url: `/${id}`,
      method: 'delete',
      params,
    });
  },

  // skill版本上传接口
  uploadSkillVersion: (formData: FormData, id: string): any => {
    return httpRequest.skill<any>({
      url: `/${id}/versions`,
      method: 'post',
      data: formData,
      headers: {
        'Content-Type': 'multipart/form-data',
      },
    });
  },

  // skill发起同步至Agent Center组织接口
  syncSkillToAgentCenter: (body: any, id: string): any => {
    return httpRequest.skill<any>({
      url: `/${id}/sync-applications`,
      method: 'post',
      data: body,
    });
  },

  // skill发起更新同步接口
  syncUpdateSkillToAgentCenter: (body: any, id: string): any => {
    return httpRequest.skill<any>({
      url: `/${id}/sync-update-applications`,
      method: 'post',
      data: body,
    });
  },

  // skill审核同步申请接口
  reviewSyncApplication: (body: any, id: string): any => {
    return httpRequest.api<any>({
      url: `/sync-applications/${id}/review`,
      method: 'post',
      data: body,
    });
  },

  // 审核中心查询接口
  querySyncApplicationList: (params: any): any => {
    return httpRequest.api<any>({
      url: '/sync-applications',
      method: 'get',
      params,
    });
  },

  // 组织查询接口（通用，/api/organizations）
  queryOrganizationList: (params?: any): any => {
    return httpRequest.api<any>({
      url: '/organizations',
      method: 'get',
      params,
    });
  },

  // 评审中心-组织查询接口（/api/skills/personal-batch/organizations）
  queryReviewOrganizations: (params?: any): any => {
    return httpRequest.skill<any>({
      url: '/personal-batch/organizations',
      method: 'get',
      params,
    });
  },

  // 组织创建接口
  createOrganization: (body: any, params?: any): any => {
    return httpRequest.api<any>({
      url: '/organizations',
      method: 'post',
      data: body,
      params,
    });
  },

  // 组织更新接口
  updateOrganization: (body: any, params: any | undefined, id: string): any => {
    return httpRequest.api<any>({
      url: `/organizations/${id}`,
      method: 'put',
      data: body,
      params,
    });
  },

  // 部门树查询接口
  queryDepartmentTree: (): any => {
    return httpRequest.api<any>({
      url: '/departments/tree',
      method: 'get',
    });
  },

  // 左侧目录栏业务维度查询接口；HTTP 模式下如路径调整，只改 endpoints.businessDimensions 即可
  queryBusinessDimensions: (params: any): any => {
    return httpRequest.api<any>({
      url: '/dashboard/categoryStats',
      method: 'get',
      params,
    });
  },

  // 运营管理接口
  queryDashboardOverview: (params: any): any => {
    return httpRequest.api<any>({
      url: '/dashboard/overview',
      method: 'get',
      params,
    });
  },

  /**
   *
   * Skill 规划相关接口
   */

  // skill 规划列表相关接口
  createSkillPlanningSupplement: (
    body: CreateSkillPlanningSupplementBody,
    params: SkillPlanningSupplementMutationParams,
  ): any => {
    return httpRequest.harnessSkill<any>({
      url: '/config/supplement/add',
      method: 'post',
      data: body,
      params,
    });
  },

  querySkillPlanningSupplement: (params: QuerySkillPlanningSupplementParams): any => {
    return httpRequest.harnessSkill<any>({
      url: '/config/supplement/query',
      method: 'get',
      params,
    });
  },

  updateSkillPlanningSupplement: (
    body: UpdateSkillPlanningSupplementBody,
    params: SkillPlanningSupplementMutationParams,
  ): any => {
    return httpRequest.harnessSkill<any>({
      url: '/config/supplement/update',
      method: 'put',
      data: body,
      params,
    });
  },

  deleteSkillPlanningSupplement: (id: string | number, userId: string): any => {
    return httpRequest.harnessSkill<any>({
      url: `/config/supplement/delete/${encodeURIComponent(String(id))}`,
      method: 'delete',
      params: { userId },
    });
  },

  batchDeleteSkillPlanningSupplement: (
    body: BatchDeleteSkillPlanningSupplementBody,
    userId: string,
  ): any => {
    return httpRequest.harnessSkill<any>({
      url: '/config/supplement/batch_delete',
      method: 'delete',
      data: body,
      params: { userId },
    });
  },

  importSkillPlanningSupplement: (
    formData: FormData,
    params: SkillTransferParams,
  ): Promise<unknown> => {
    return httpRequest.harnessSkill<unknown>({
      url: '/config/supplement/import',
      method: 'post',
      data: formData,
      headers: {
        'Content-Type': 'multipart/form-data',
      },
      params,
    });
  },

  exportSkillPlanningSupplement: (params: SkillTransferParams): Promise<AxiosResponse> => {
    return httpRequest.harnessSkill<AxiosResponse>({
      url: '/config/supplement/export',
      method: 'get',
      params,
      responseType: 'blob',
    });
  },

  /** 资产页的统一筛选列表。 */
  queryHarnessAssetComponents: (
    body: QueryHarnessAssetComponentsBody,
  ): Promise<HarnessAssetComponentsResponse> => {
    return httpRequest.api<HarnessAssetComponentsResponse>({
      url: '/v1/harness/plans/components/query',
      method: 'post',
      data: body,
    });
  },

  queryHarnessAssetComponentDetail: (
    params: QueryHarnessAssetComponentDetailParams,
  ): Promise<ApiEnvelope<HarnessAssetComponentDetailDto>> => {
    return httpRequest.api<ApiEnvelope<HarnessAssetComponentDetailDto>>({
      url: '/v1/harness/plans/components/detail',
      method: 'get',
      params,
    });
  },

  queryExtensionVersionHistory: (
    params: QueryExtensionVersionHistoryParams,
  ): Promise<ApiEnvelope<ExtensionVersionHistoryDto>> => {
    return httpRequest.harnessApi<ApiEnvelope<ExtensionVersionHistoryDto>>({
      url: '/extensions/version-history',
      method: 'get',
      params,
    });
  },

  // skill 原子能力相关接口

  createSkillMasterManagement: (
    body: CreateSkillMasterManagementBody,
    params: CreateSkillMasterManagementParams,
  ): any => {
    return httpRequest.harnessSkill<any>({
      url: '/management/add',
      method: 'post',
      data: body,
      params,
    });
  },

  querySkillMasterManagement: (body: QuerySkillMasterManagementBody): any => {
    return httpRequest.harnessSkill<any>({
      url: '/management/query',
      method: 'get',
      params: body,
    });
  },

  batchDeleteSkillMasterManagement: (ids: Array<string | number>, userId: string): any => {
    return httpRequest.harnessSkill<any>({
      url: '/management/batch_delete',
      method: 'delete',
      data: ids,
      params: { userId },
    });
  },

  updateSkillMasterManagement: (
    body: UpdateSkillMasterManagementBody,
    params: UpdateSkillMasterManagementParams,
  ): any => {
    return httpRequest.harnessSkill<any>({
      url: '/management/update',
      method: 'put',
      data: body,
      params,
    });
  },

  deleteSkillMasterManagement: (id: string | number, userId: string): any => {
    return httpRequest.harnessSkill<any>({
      url: `/management/delete/${encodeURIComponent(String(id))}`,
      method: 'delete',
      params: { userId },
    });
  },

  importSkillMasterManagement: (
    formData: FormData,
    params: SkillTransferParams,
  ): Promise<unknown> => {
    return httpRequest.harnessSkill<unknown>({
      url: '/management/import',
      method: 'post',
      data: formData,
      headers: {
        'Content-Type': 'multipart/form-data',
      },
      params,
    });
  },

  exportSkillMasterManagement: (params: SkillTransferParams): Promise<AxiosResponse> => {
    return httpRequest.harnessSkill<AxiosResponse>({
      url: '/management/export',
      method: 'get',
      params,
      responseType: 'blob',
    });
  },

  // Agent 规划相关接口
  createAgentPlanningSupplement: (
    body: CreateAgentPlanningSupplementBody,
    params: SkillPlanningSupplementMutationParams,
  ): any => {
    return httpRequest.harnessAgent<any>({
      url: '/config/supplement/add',
      method: 'post',
      data: body,
      params,
    });
  },

  queryAgentPlanningSupplement: (params: QuerySkillPlanningSupplementParams): any => {
    return httpRequest.harnessAgent<any>({
      url: '/config/supplement/query',
      method: 'get',
      params,
    });
  },

  updateAgentPlanningSupplement: (
    body: UpdateAgentPlanningSupplementBody,
    params: SkillPlanningSupplementMutationParams,
  ): any => {
    return httpRequest.harnessAgent<any>({
      url: '/config/supplement/update',
      method: 'put',
      data: body,
      params,
    });
  },

  deleteAgentPlanningSupplement: (id: string | number, userId: string): any => {
    return httpRequest.harnessAgent<any>({
      url: `/config/supplement/delete/${encodeURIComponent(String(id))}`,
      method: 'delete',
      params: { userId },
    });
  },

  batchDeleteAgentPlanningSupplement: (
    body: BatchDeleteSkillPlanningSupplementBody,
    userId: string,
  ): any => {
    return httpRequest.harnessAgent<any>({
      url: '/config/supplement/batch_delete',
      method: 'delete',
      data: body,
      params: { userId },
    });
  },

  importAgentPlanningSupplement: (
    formData: FormData,
    params: SkillTransferParams,
  ): Promise<unknown> => {
    return httpRequest.harnessAgent<unknown>({
      url: '/config/supplement/import',
      method: 'post',
      data: formData,
      headers: {
        'Content-Type': 'multipart/form-data',
      },
      params,
    });
  },

  exportAgentPlanningSupplement: (params: SkillTransferParams): Promise<AxiosResponse> => {
    return httpRequest.harnessAgent<AxiosResponse>({
      url: '/config/supplement/export',
      method: 'get',
      params,
      responseType: 'blob',
    });
  },

  // Agent 原子能力相关接口
  createAgentMasterManagement: (
    body: CreateAgentMasterManagementBody,
    params: CreateSkillMasterManagementParams,
  ): any => {
    return httpRequest.harnessAgent<any>({
      url: '/management/add',
      method: 'post',
      data: body,
      params,
    });
  },

  queryAgentMasterManagement: (body: QuerySkillMasterManagementBody): any => {
    return httpRequest.harnessAgent<any>({
      url: '/management/query',
      method: 'get',
      params: body,
    });
  },

  batchDeleteAgentMasterManagement: (ids: Array<string | number>, userId: string): any => {
    return httpRequest.harnessAgent<any>({
      url: '/management/batch_delete',
      method: 'delete',
      data: ids,
      params: { userId },
    });
  },

  updateAgentMasterManagement: (
    body: UpdateAgentMasterManagementBody,
    params: UpdateSkillMasterManagementParams,
  ): any => {
    return httpRequest.harnessAgent<any>({
      url: '/management/update',
      method: 'put',
      data: body,
      params,
    });
  },

  deleteAgentMasterManagement: (id: string | number, userId: string): any => {
    return httpRequest.harnessAgent<any>({
      url: `/management/delete/${encodeURIComponent(String(id))}`,
      method: 'delete',
      params: { userId },
    });
  },

  importAgentMasterManagement: (
    formData: FormData,
    params: SkillTransferParams,
  ): Promise<unknown> => {
    return httpRequest.harnessAgent<unknown>({
      url: '/management/import',
      method: 'post',
      data: formData,
      headers: {
        'Content-Type': 'multipart/form-data',
      },
      params,
    });
  },

  exportAgentMasterManagement: (params: SkillTransferParams): Promise<AxiosResponse> => {
    return httpRequest.harnessAgent<AxiosResponse>({
      url: '/management/export',
      method: 'get',
      params,
      responseType: 'blob',
    });
  },

  // Command 规划相关接口
  createCommandPlanningSupplement: (
    body: CreateCommandPlanningSupplementBody,
    params: SkillPlanningSupplementMutationParams,
  ): any => {
    return httpRequest.harnessCommand<any>({
      url: '/config/supplement/add',
      method: 'post',
      data: body,
      params,
    });
  },

  queryCommandPlanningSupplement: (params: QuerySkillPlanningSupplementParams): any => {
    return httpRequest.harnessCommand<any>({
      url: '/config/supplement/query',
      method: 'get',
      params,
    });
  },

  updateCommandPlanningSupplement: (
    body: UpdateCommandPlanningSupplementBody,
    params: SkillPlanningSupplementMutationParams,
  ): any => {
    return httpRequest.harnessCommand<any>({
      url: '/config/supplement/update',
      method: 'put',
      data: body,
      params,
    });
  },

  deleteCommandPlanningSupplement: (id: string | number, userId: string): any => {
    return httpRequest.harnessCommand<any>({
      url: `/config/supplement/delete/${encodeURIComponent(String(id))}`,
      method: 'delete',
      params: { userId },
    });
  },

  batchDeleteCommandPlanningSupplement: (
    body: BatchDeleteSkillPlanningSupplementBody,
    userId: string,
  ): any => {
    return httpRequest.harnessCommand<any>({
      url: '/config/supplement/batch_delete',
      method: 'delete',
      data: body,
      params: { userId },
    });
  },

  importCommandPlanningSupplement: (
    formData: FormData,
    params: SkillTransferParams,
  ): Promise<unknown> => {
    return httpRequest.harnessCommand<unknown>({
      url: '/config/supplement/import',
      method: 'post',
      data: formData,
      headers: {
        'Content-Type': 'multipart/form-data',
      },
      params,
    });
  },

  exportCommandPlanningSupplement: (params: SkillTransferParams): Promise<AxiosResponse> => {
    return httpRequest.harnessCommand<AxiosResponse>({
      url: '/config/supplement/export',
      method: 'get',
      params,
      responseType: 'blob',
    });
  },

  // Command 原子能力相关接口
  createCommandMasterManagement: (
    body: CreateCommandMasterManagementBody,
    params: CreateSkillMasterManagementParams,
  ): any => {
    return httpRequest.harnessCommand<any>({
      url: '/management/add',
      method: 'post',
      data: body,
      params,
    });
  },

  queryCommandMasterManagement: (body: QuerySkillMasterManagementBody): any => {
    return httpRequest.harnessCommand<any>({
      url: '/management/query',
      method: 'get',
      params: body,
    });
  },

  batchDeleteCommandMasterManagement: (ids: Array<string | number>, userId: string): any => {
    return httpRequest.harnessCommand<any>({
      url: '/management/batch_delete',
      method: 'delete',
      data: ids,
      params: { userId },
    });
  },

  updateCommandMasterManagement: (
    body: UpdateCommandMasterManagementBody,
    params: UpdateSkillMasterManagementParams,
  ): any => {
    return httpRequest.harnessCommand<any>({
      url: '/management/update',
      method: 'put',
      data: body,
      params,
    });
  },

  deleteCommandMasterManagement: (id: string | number, userId: string): any => {
    return httpRequest.harnessCommand<any>({
      url: `/management/delete/${encodeURIComponent(String(id))}`,
      method: 'delete',
      params: { userId },
    });
  },

  importCommandMasterManagement: (
    formData: FormData,
    params: SkillTransferParams,
  ): Promise<unknown> => {
    return httpRequest.harnessCommand<unknown>({
      url: '/management/import',
      method: 'post',
      data: formData,
      headers: {
        'Content-Type': 'multipart/form-data',
      },
      params,
    });
  },

  exportCommandMasterManagement: (params: SkillTransferParams): Promise<AxiosResponse> => {
    return httpRequest.harnessCommand<AxiosResponse>({
      url: '/management/export',
      method: 'get',
      params,
      responseType: 'blob',
    });
  },

  // Extension 相关接口
  uploadExtensionBypass: (data: FormData): Promise<unknown> =>
    httpRequest.harnessApi({ url: '/extensions/bypass', method: 'POST', data }),
  clearExtensionBypass: (params: ExtensionBypassIdentity): Promise<unknown> =>
    httpRequest.harnessApi({ url: '/extensions/bypass/clear', method: 'POST', params }),
  updateExtensionLayout: (params: ExtensionLayoutInput): Promise<unknown> =>
    httpRequest.harnessApi({ url: '/extensions/layout', method: 'POST', params }),
  queryExtensionStructureTree: ({
    userId,
    ...data
  }: ExtensionLayoutInput & { components: ExtensionStructureComponent[] }): Promise<unknown> =>
    httpRequest.harnessApi({
      url: '/extensions/structure/tree',
      method: 'POST',
      params: { userId },
      headers: { 'Content-Type': 'application/json' },
      data,
    }),
  getExtensionBypassDownload: (params: ExtensionBypassDownloadInput): Promise<AxiosResponse> =>
    httpRequest.harnessApi<AxiosResponse>({
      url: '/extensions/bypass/download',
      method: 'GET',
      params,
      responseType: 'blob',
    }),
  inheritExtensionBypass: (
    params: { userId: string },
    data: Omit<ExtensionBypassInheritInput, 'userId'>,
  ): Promise<unknown> =>
    httpRequest.harnessApi({ url: '/extensions/bypass/inherit', method: 'POST', params, data }),
  searchExtensions: (params: {
    userId: string;
    keyword: string;
    pageNum: number;
    pageSize: number;
  }): Promise<unknown> =>
    httpRequest.harnessApi({ url: '/extensions/search', method: 'GET', params }),
  // 查询用户可发布组织列表
  queryUserPublishableOrgs: (params: { userId: string; dimType: string; dimCode: string }): any => {
    return httpRequest.harnessApi<any>({
      url: '/extensions/orgs',
      method: 'get',
      params,
    });
  },
  // 查询场景及绑定规划件
  querySceneAndBindingPlanningItems: (params: { userId: string }, body: any): any => {
    return httpRequest.harnessApi<any>({
      url: '/scenes/bindings',
      method: 'post',
      data: body,
      params,
    });
  },
  // Extension 保存
  saveExtension: (params: any, body: any): any => {
    return httpRequest.harnessApi<any>({
      url: '/extensions',
      method: 'POST',
      data: { ...body, inheritBypass: body.inheritBypass ?? true },
      params,
    });
  },
  // 基于上一成功版本的组件差异生成发布说明
  generateExtensionReleaseNote: (params: {
    userId: string;
    extensionName: string;
  }): Promise<unknown> =>
    httpRequest.harnessApi({
      url: '/extensions/release-note/generate',
      method: 'GET',
      params,
    }),
  // 查询发布历史清单
  queryPublishedHistoryList: (body: any): any => {
    return httpRequest.harnessApi<any>({
      url: '/extensions/history',
      method: 'post',
      data: body,
    });
  },
  // 规划件目录树
  queryPlanningItemTree: (params: any): any => {
    return httpRequest.harnessApi<any>({
      url: '/packages/tree',
      method: 'get',
      params,
    });
  },
  // 规划件文件内容
  queryPlanningItemContent: (params: any): Promise<unknown> => {
    return httpRequest.harnessApi<unknown>({
      url: '/packages/file',
      method: 'get',
      params,
    });
  },

  // Extension 重试发布
  retryPublishExtension: (id: string, params: any): any => {
    return httpRequest.harnessApi<any>({
      url: `/extensions/${id}/retry`,
      method: 'post',
      params,
    });
  },

  // Agent / Skill / Command 独立发布
  publishHarnessAssets: (params: { userId: string; userName: string }, body: any): any => {
    return httpRequest.harnessApi<any>({
      url: '/assets/publish',
      method: 'post',
      data: body,
      params,
    });
  },

  queryHarnessBatchPublishPending: (params: HarnessBatchPublishQuery): Promise<unknown> =>
    httpRequest.api({
      url: '/v1/harness/assets/publish/batch/pending-list',
      method: 'get',
      params,
      withCredentials: true,
    }),

  publishHarnessAssetBatch: (body: HarnessBatchPublishInput): Promise<unknown> =>
    httpRequest.api({
      url: '/v1/harness/assets/publish/batch',
      method: 'post',
      data: body,
      withCredentials: true,
    }),

  // Agent / Skill / Command 发布历史（支持 batchId 筛选）
  queryHarnessAssetPublishHistory: (body: any): any => {
    return httpRequest.harnessApi<any>({
      url: '/assets/publish/history',
      method: 'post',
      data: body,
      withCredentials: true,
    });
  },

  // Agent / Skill / Command 独立发布失败重试
  retryHarnessAssetPublish: (taskId: string, params: { userId: string }): any => {
    return httpRequest.harnessApi<any>({
      url: `/assets/publish/${encodeURIComponent(taskId)}/retry`,
      method: 'post',
      params,
      withCredentials: true,
    });
  },

  // harness 查询接口

  // 查询当前用户的部门管理权限（有哪些部门可以管理）
  queryHarnessDeptPermissions: (params: { userId: string }): any => {
    return withDepartmentLinkResponseLog(
      'queryHarnessDeptPermissions',
      '/api/harness/permission/user-depts',
      params,
      () =>
        httpRequest.harnessApi<any>({
          url: '/permission/user-depts',
          method: 'get',
          params, // { userId }
        }),
    );
  },

  // harness 权限人员列表查询
  queryHarnessPermissionUsers: (params: QueryHarnessPermissionUsersParams): any => {
    return httpRequest.harnessApi<any>({
      url: '/permission/query',
      method: 'get',
      params,
    });
  },

  // harness 权限人员更新
  updateHarnessPermissionUsers: (body: UpdateHarnessPermissionUsersRequest): any => {
    return httpRequest.harnessApi<any>({
      url: '/permission/update',
      method: 'put',
      data: body,
    });
  },

  // 产品
  // 查询某个部门的产品列表
  queryHarnessDeptProducts: (params: QueryHarnessDeptProductsParams): any => {
    return withDepartmentLinkResponseLog(
      'queryHarnessDeptProducts',
      '/api/harness/smapi-product-by-dept',
      params,
      () =>
        httpRequest.harnessApi<any>({
          url: '/smapi-product-by-dept',
          method: 'get',
          params,
        }),
    );
  },

  // 获取场景列表
  getSceneOptionGroups: (params: SceneOptionGroupsParams): Promise<SceneOptionGroupsResponse> => {
    return httpRequest.harnessApi<SceneOptionGroupsResponse>({
      url: '/scene-activity/scene',
      method: 'get',
      params, // { userId, dimType, dimCode, dimName }
    });
  },

  // 全量刷新场景配置
  refreshSceneOptionGroups: (
    body: RefreshSceneOptionGroupsBody,
    params: SceneOptionGroupsParams,
  ): Promise<unknown> => {
    return httpRequest.harnessApi<unknown>({
      url: '/scene-activity/scene',
      method: 'post',
      params,
      data: body,
    });
  },

  // 获取活动列表
  getActivityOptionGroups: (
    params: SceneOptionGroupsParams,
  ): Promise<ActivityOptionGroupsResponse> => {
    return httpRequest.harnessApi<ActivityOptionGroupsResponse>({
      url: '/scene-activity/activity',
      method: 'get',
      params, // { userId, dimType, dimCode, dimName }
    });
  },

  // 全量刷新活动配置
  refreshActivityOptionGroups: (
    body: RefreshActivityOptionGroupsBody,
    params: SceneOptionGroupsParams,
  ): Promise<unknown> => {
    return httpRequest.harnessApi<unknown>({
      url: '/scene-activity/activity',
      method: 'post',
      params,
      data: body,
    });
  },

  // 查询场景可选标签列表（后端契约待对齐，暂定 GET /scene-activity/scene/tags）
  querySceneTags: (): any => {
    return httpRequest.harnessApi<any>({
      url: '/scene-tag/tags',
      method: 'get',
    });
  },

  // 保存一级场景标签绑定（后端契约待对齐，暂定 POST /scene-activity/scene/tags）
  saveSceneTags: (body: any, params: any): any => {
    return httpRequest.harnessApi<any>({
      url: '/scene-tag/bindings/refresh',
      method: 'post',
      data: body,
      params,
    });
  },

  // 查询当前用户的 Command 规划待办
  queryMyCommandPlanningTasks: (params: { userId: string }): any => {
    return httpRequest.harnessApi<any>({
      url: '/task/command/my',
      method: 'get',
      params,
    });
  },

  // 查询当前用户的 Agent 规划待办
  queryMyAgentPlanningTasks: (params: { userId: string }): any => {
    return httpRequest.harnessApi<any>({
      url: '/task/agent/my',
      method: 'get',
      params,
    });
  },

  // 查询当前用户的Skill规划待办
  queryMySkillPlanningTasks: (params: { userId: string }): any => {
    return httpRequest.harnessApi<any>({
      url: '/task/skill/my',
      method: 'get',
      params,
    });
  },

  // 查询Skill规划操作日志
  querySkillPlanningOperationLogs: (params: any): any => {
    return httpRequest.skill<any>({
      url: '/config/operation_log',
      method: 'get',
      params,
    });
  },

  // 内部定时任务：刷新规划表进度
  refreshSkillPlanningTaskProgress: (): any => {
    return httpRequest.skill<any>({
      url: '/config/task/refresh-progress',
      method: 'get',
    });
  },

  /*
   * skill评审相关接口
   */

  // 判断是否为专家
  isReviewer: (params: { userId?: string }): Promise<ApiEnvelope<ExpertCheckDto>> => {
    return httpRequest.skill<ApiEnvelope<ExpertCheckDto>>({
      url: '/review/expert/check',
      method: 'get',
      params,
    });
  },

  // 获取评审的Skill列表
  getSkillReviewList: (params: any): any => {
    return httpRequest.skill<any>({
      url: '/review/list',
      method: 'get',
      params,
    });
  },

  // 获取评审详情
  getSkillReviewDetail: (skillId: string, params: any): any => {
    return httpRequest.skill<any>({
      url: `/review/${skillId}/detail`,
      method: 'get',
      params,
    });
  },

  /**
   * Skill 清单详情中的统一评估接口。
   * 查询参数仅包含 skillName 和 version。
   */
  getSkillEvaluationDetail: (
    params: SkillEvaluationDetailParams,
  ): Promise<SkillEvaluationDetailResponseDto> => {
    return httpRequest.api<SkillEvaluationDetailResponseDto>({
      url: '/v1/harness/plans/skill/eval',
      method: 'get',
      params,
    });
  },

  // 获取专家评审维度
  getExpertReviewDimension: (): any => {
    return httpRequest.skill<any>({
      url: `/review/dimensions`,
      method: 'get',
    });
  },

  // 触发AI评审
  refreshAIReview: (): any => {
    return httpRequest.skill<any>({
      url: `/review/ai-score/refresh`,
      method: 'get',
    });
  },

  // 获取AI评审维度
  getAIReviewDimension: (): any => {
    return httpRequest.skill<any>({
      url: `/review/ai-dimensions`,
      method: 'get',
    });
  },

  // 获取勋章列表
  getReviewBadges: (): any => {
    return httpRequest.skill<any>({
      url: `/review/badges`,
      method: 'get',
    });
  },

  // 提交专家评审结果
  submitExpertReview: (skillId: string, body: any): any => {
    return httpRequest.skill<any>({
      url: `/review/${skillId}/submit`,
      method: 'post',
      data: body,
    });
  },

  // 评审历史记录
  getReviewHistory: (skillId: string): any => {
    return httpRequest.skill<any>({
      url: `/review/${skillId}/history`,
      method: 'get',
    });
  },

  // 质量评审列表查询接口
  queryQualityReviewList: (params: any): any => {
    return httpRequest.api<any>({
      url: '/skill-quality-reviews',
      method: 'get',
      params,
    });
  },

  // 质量评审保存接口
  saveQualityReview: (body: any): any => {
    return httpRequest.api<any>({
      url: '/skill-quality-reviews/save',
      method: 'post',
      data: body,
    });
  },

  // 质量评审归档接口
  archiveQualityReview: (body: any): any => {
    return httpRequest.api<any>({
      url: '/skill-quality-reviews/archive',
      method: 'post',
      data: body,
    });
  },

  // ==================== Agent 调测相关接口 ====================

  // agent详情查询
  getAgentDetail: (userId: string, agentId: string): any => {
    return httpRequest.direct<any>({
      baseURL: corecode,
      url: `/aiapp-v2/v1/ai_app_api/agent_portal/agent/detail?appId=${agentId}&userId=${userId}`,
      method: 'get',
    });
  },
  // agent用户config接口
  getAgentConfig: (agentId: string, userId: string): any => {
    return httpRequest.direct<any>({
      baseURL: ai,
      url: `/aiapp-v2/v1/ai_agent/agent_config/${agentId}/${userId}`,
      method: 'get',
    });
  },
  // streamchat
  apiRun: (data: any): any => {
    return httpRequest.direct<any>({
      baseURL: ai,
      url: `/aiapp-v2/v1/ai_app_api/run/stream_chat`,
      method: 'post',
      data: data,
    });
  },
  // agent插入历史记录接口
  setHistoryInfo: (data: any): any => {
    return httpRequest.direct<any>({
      baseURL: ai,
      url: `/aiapp-v2/v1/ai_api_history/insert_record`,
      method: 'post',
      data: data,
    });
  },

  // 热榜数量接口
  getHotSkillNums: (): any => {
    return httpRequest.skill<any>({
      url: '/stat',
      method: 'get',
    });
  },

  /*
   * 自进化草稿（skill drafts）相关接口，统一前缀 /api/skill-drafts
   */

  // 草稿列表查询接口（前端展示用）
  querySkillDraftList: (params: any): any => {
    return httpRequest.skillDraft<any>({
      url: '',
      method: 'get',
      params,
    });
  },

  // 草稿详情查询接口
  querySkillDraftDetail: (id: string): any => {
    return httpRequest.skillDraft<any>({
      url: `/${id}`,
      method: 'get',
    });
  },

  // 草稿审批通过接口；params 含审批人工号 userId
  approveSkillDraft: (id: string, params: any): any => {
    return httpRequest.skillDraft<any>({
      url: `/${id}/approve`,
      method: 'post',
      params,
    });
  },

  // 草稿审批驳回接口；params 含审批人工号 userId、可选驳回原因 reason
  rejectSkillDraft: (id: string, params: any): any => {
    return httpRequest.skillDraft<any>({
      url: `/${id}/reject`,
      method: 'post',
      params,
    });
  },

  // 草稿下载接口；params 含操作人工号 userId
  downloadSkillDraft: (id: string, params: any): Promise<AxiosResponse> => {
    return httpRequest.skillDraft<AxiosResponse>({
      url: `/${id}/download`,
      method: 'post',
      params,
      responseType: 'blob',
    });
  },

  /*
   * 部门 Skill 评审相关接口，统一前缀 /api/skills/personal-batch
   * 对接后端 SkillBatchPublishController
   */

  // 1. 可视部门树（用于部门评审可选性控制）
  queryVisibleDepts: (params?: { userId?: string }): any => {
    return httpRequest.api<any>({
      url: '/api/skills/personal-batch/visible-depts',
      method: 'get',
      params,
    });
  },

  // 2. 部门评审 Skill 列表 -> 后端 GET /publishable
  queryDeptReviewSkills: (params: any): any => {
    return httpRequest.api<any>({
      url: '/api/skills/personal-batch/publishable',
      method: 'get',
      params,
    });
  },

  // 3. 某 Skill 的意见列表 -> 后端 GET /opinions/{skillId}
  queryDeptSkillComments: (skillId: string, params: any): any => {
    return httpRequest.api<any>({
      url: `/api/skills/personal-batch/opinions/${skillId}`,
      method: 'get',
      params,
    });
  },

  // 4. 提交评审意见 -> 后端 POST /opinions
  submitDeptSkillComment: (skillId: string, body: any): any => {
    return httpRequest.api<any>({
      url: '/api/skills/personal-batch/opinions',
      method: 'post',
      data: { skillId, ...body },
    });
  },

  // 4.1 关闭（闭环）意见 -> 后端 POST /opinions/{opinionId}/close
  closeDeptSkillComment: (opinionId: string, userId: string): any => {
    return httpRequest.api<any>({
      url: `/api/skills/personal-batch/opinions/${opinionId}/close`,
      method: 'post',
      data: { userId },
    });
  },

  // 4.2 添加回复（提出人或 Owner ) -> 后端 POST /opinions/{opinionId}/replies
  addDeptSkillReply: (
    opinionId: string,
    userId: string,
    userName: string,
    content: string,
  ): any => {
    return httpRequest.api<any>({
      url: `/api/skills/personal-batch/opinions/${opinionId}/replies`,
      method: 'post',
      data: { userId, userName, content },
    });
  },

  // 4.3 删除检视意见（仅提出人） -> 后端 DELETE /opinions/{opinionId}?userId={userId}
  deleteDeptSkillComment: (opinionId: string, userId: string): any => {
    return httpRequest.api<any>({
      url: `/api/skills/personal-batch/opinions/${opinionId}`,
      method: 'delete',
      params: { userId },
    });
  },

  // 4.4 删除回复（仅回复人） -> 后端 DELETE /opinions/{opinionId}/replies/{replyId}?userId={userId}
  deleteDeptSkillReply: (opinionId: string, replyId: string, userId: string): any => {
    return httpRequest.api<any>({
      url: `/api/skills/personal-batch/opinions/${opinionId}/replies/${replyId}`,
      method: 'delete',
      params: { userId },
    });
  },

  // 5. 创建发布任务 -> 后端 POST /submit-preview
  createDeptPublishTask: (body: any): any => {
    return httpRequest.api<any>({
      url: '/api/skills/personal-batch/submit-preview',
      method: 'post',
      data: body,
    });
  },

  // 6. 发布任务列表 -> 后端 GET /tasks
  queryDeptPublishTasks: (params: any): any => {
    return httpRequest.api<any>({
      url: '/api/skills/personal-batch/tasks',
      method: 'get',
      params,
    });
  },

  // 7. 发布任务详情 -> 后端 GET /tasks/{taskId}
  queryDeptPublishTaskDetail: (taskId: string, params: any): any => {
    return httpRequest.api<any>({
      url: `/api/skills/personal-batch/tasks/${taskId}`,
      method: 'get',
      params,
    });
  },

  // 8. Owner一键发布 -> 后端 POST /tasks/{taskId}/publish
  publishDeptTask: (taskId: string, body: any): any => {
    return httpRequest.api<any>({
      url: `/api/skills/personal-batch/tasks/${taskId}/publish`,
      method: 'post',
      data: body,
      withCredentials: true,
    });
  },

  // 9. 重试失败项 -> 后端 POST /tasks/{taskId}/retry
  retryDeptTaskFailedItems: (taskId: string, body: any): any => {
    return httpRequest.api<any>({
      url: `/api/skills/personal-batch/tasks/${taskId}/retry`,
      method: 'post',
      data: body,
    });
  },
};
