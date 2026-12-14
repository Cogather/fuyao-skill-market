import { corecode } from '@/services/skillMarket/skillBaseService';

export type ParsedSkillMeta = {
  name: string;
  version: string;
  description: string;
  author?: string;
  category?: string;
  requirements?: string;
  tags: string;
  level: string;
};

type McpHeader = { key: string; value: string };
type McpToolSet = {
  config?: {
    remote?: { headers?: McpHeader[] | Record<string, string> };
  };
};

export const businessDimensionOptions = [
  { dimensionCode: 'COMMON', dimensionName: '公共能力' },
  { dimensionCode: 'DESIGN', dimensionName: '设计' },
  { dimensionCode: 'DEVELOPMENT', dimensionName: '开发' },
  { dimensionCode: 'TEST', dimensionName: '测试' },
  { dimensionCode: 'OPERATIONS', dimensionName: '运维' },
  { dimensionCode: 'MAINTENANCE', dimensionName: '维护' },
  { dimensionCode: 'RESEARCH', dimensionName: '研究' },
  { dimensionCode: 'PROJECT_MANAGEMENT', dimensionName: '项目管理' },
  { dimensionCode: 'DEVELOPMENT', dimensionName: '数据分析' },
  { dimensionCode: 'PROJECT_MANAGEMENT', dimensionName: '经营管理' },
  { dimensionCode: 'COMMON', dimensionName: '客户运营' },
  { dimensionCode: 'OPERATIONS', dimensionName: '供应链协同' },
  { dimensionCode: 'COMMON', dimensionName: '财务管理' },
  { dimensionCode: 'TEST', dimensionName: '安全合规' },
  { dimensionCode: 'COMMON', dimensionName: '人力行政' },
  { dimensionCode: 'RESEARCH', dimensionName: '知识管理' },
  { dimensionCode: 'PROJECT_MANAGEMENT', dimensionName: '交付实施' },
  { dimensionCode: 'DEVELOPMENT', dimensionName: 'AI 应用' },
];

export function editMcpRequestBodyHeaders<T extends McpToolSet>(mcpToolSetList: readonly T[]) {
  return mcpToolSetList.map((toolSet) => {
    const config = toolSet.config;
    const remote = config?.remote;
    if (!Array.isArray(remote?.headers)) return toolSet;

    const headers = Object.fromEntries(
      remote.headers.filter(({ key }) => key.trim()).map(({ key, value }) => [key.trim(), value]),
    );
    return { ...toolSet, config: { ...config, remote: { ...remote, headers } } };
  });
}

function notifySkillDownloadFailure(): void {
  if (typeof document === 'undefined') return;
  const notification = document.createElement('div');
  notification.className = 'toast';
  notification.setAttribute('data-app-toast', '');
  notification.setAttribute('role', 'alert');
  notification.textContent = '下载 Skill 失败';
  document.body.appendChild(notification);
  window.setTimeout(() => notification.remove(), 3_000);
}

export async function downloadSkill(userId: string, appId: string): Promise<Blob | null> {
  try {
    if (!corecode || !userId.trim() || !appId.trim()) throw new Error('缺少 Skill 下载参数');
    const base = corecode.replace(/\/+$/, '');
    const user = encodeURIComponent(userId.trim());
    const app = encodeURIComponent(appId.trim());
    const response = await fetch(`${base}/aiapp-v2/v1/skills/${user}/${app}/workspace/download`, {
      credentials: 'include',
    });
    if (!response.ok) throw new Error('下载失败');
    return await response.blob();
  } catch {
    notifySkillDownloadFailure();
    return null;
  }
}

function storagePathSegment(value: string, fallback: string): string {
  return (
    value
      .trim()
      .replace(/[\\/:*?"<>|\s]+/g, '-')
      .replace(/^-+|-+$/g, '') || fallback
  );
}

export function buildStorageFileDir(meta: ParsedSkillMeta): string {
  return [
    'fuyao',
    'skills',
    storagePathSegment(meta.name, 'uploaded-skill'),
    storagePathSegment(meta.version, '1.0.0'),
  ].join('/');
}
