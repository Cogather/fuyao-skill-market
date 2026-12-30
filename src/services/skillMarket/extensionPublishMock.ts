import { reactive } from 'vue';
import type { ExtensionAssemblyDetail } from './extensionAssemblyHttp';
import type { ExtensionBypassEntry, ExtensionLayoutMode } from './extensionBypassService';

export type ExtensionCapabilityType = 'skill' | 'command' | 'agent';

export type ExtensionCapabilityFile = {
  name: string;
  content: string;
};

export type ExtensionCapability = {
  id: string;
  name: string;
  version: string;
  publishDate: string;
  ready: boolean;
  files: ExtensionCapabilityFile[];
};

export type ExtensionReleaseItem = {
  type: ExtensionCapabilityType;
  name: string;
  version: string;
};

export type ExtensionRelease = {
  /** 后端发布记录主键；mock 场景可不提供。 */
  id?: string;
  version: string;
  extensionName: string;
  description: string;
  releaseNote?: string;
  channel: 'Beta' | 'Product';
  operator: { no: string; name: string };
  publishedAt: string;
  reportUrl?: string;
  status: '成功' | '失败' | '进行中';
  organization: string;
  items: ExtensionReleaseItem[];
  failReason?: string;
};

export type ExtensionPublishCheck = {
  canPublish: boolean;
  message: string;
};

export type ExtensionPublishChecks = Partial<Record<'beta' | 'product', ExtensionPublishCheck>>;

export type ExtensionScene = ExtensionAssemblyDetail & {
  id: string;
  /** Scene identity used by bypass requests; distinct from extension.name. */
  sceneExtensionCode?: string | null;
  layoutMode?: ExtensionLayoutMode;
  hasBypass?: boolean;
  bypassEntries?: ExtensionBypassEntry[];
  productId: string;
  primary: string;
  name: string;
  publishable: boolean;
  /** 发布详情接口按通道返回的检查结果，与场景就绪状态独立。 */
  publishChecks?: ExtensionPublishChecks;
  extension: { name: string; description: string; version?: string };
  capabilities: Record<ExtensionCapabilityType, ExtensionCapability[]>;
  releases: ExtensionRelease[];
  publishing: ExtensionRelease | null;
};

export type ExtensionProduct = {
  id: string;
  name: string;
  departmentPath: string[];
};

export const MOCK_EXTENSION_ORGANIZATIONS = [
  { id: 'org-fuyao', name: '扶摇组织', deptId: '', deptName: '' },
  { id: 'org-yunshan', name: '云山组织', deptId: '', deptName: '' },
  { id: 'org-haichuan', name: '海川组织', deptId: '', deptName: '' },
];

export const MOCK_EXTENSION_PRODUCTS: ExtensionProduct[] = [
  {
    id: 'offering-harness-pipeline',
    name: 'Harness 流水线平台',
    departmentPath: ['部门1', '平台产品线', '平台工具组', 'DevOps部', '持续交付组'],
  },
  {
    id: 'harness-pipeline',
    name: 'harness-pipeline',
    departmentPath: ['部门1', '平台产品线', '平台工具组', 'DevOps部', '持续交付组'],
  },
  {
    id: 'harness-pipeline-uppercase',
    name: 'Harness-Pipeline-Pro',
    departmentPath: ['部门1', '平台产品线', '平台工具组', 'DevOps部', '持续交付组'],
  },
  {
    id: 'harness-pipeline-chinese',
    name: '流水线管理平台',
    departmentPath: ['部门1', '平台产品线', '平台工具组', 'DevOps部', '持续交付组'],
  },
  {
    id: 'release-manager',
    name: 'release-manager',
    departmentPath: ['部门1', '平台产品线', '平台工具组', 'DevOps部', '发布治理组'],
  },
  {
    id: 'quality-observer',
    name: 'quality-observer',
    departmentPath: ['部门1', '质量产品线', '质量工具组', '评审小组'],
  },
];

const sceneSeeds: ExtensionScene[] = [
  {
    id: 'scene-harness-pipeline-failure-diagnosis',
    sceneExtensionCode: 'harness-pipeline-failure-diagnosis',
    layoutMode: 'testagent',
    hasBypass: true,
    bypassEntries: [{ path: '.testagent/prompts/recovery-guide.md', size: 672 }],
    productId: 'offering-harness-pipeline',
    primary: '版本发布',
    name: '失败定位',
    publishable: true,
    extension: {
      name: 'Harness 流水线失败诊断 Extension',
      description: '聚合 Harness 流水线执行日志、失败节点与运行上下文，输出定位结论和恢复建议。',
      version: '1.0.0',
    },
    capabilities: {
      skill: [
        {
          id: 'skill-harness-pipeline-failure-diagnosis',
          name: '流水线失败诊断 Skill',
          version: '1.1.0',
          publishDate: '2026-09-01',
          ready: true,
          files: [
            {
              name: 'SKILL.md',
              content:
                '# 流水线失败诊断 Skill\n\n分析 Harness 流水线日志、失败节点和上下游依赖，输出根因与恢复建议。',
            },
          ],
        },
      ],
      command: [
        {
          id: 'command-harness-pipeline-diagnosis',
          name: '发布流水线诊断 Command',
          version: '1.0.0',
          publishDate: '2026-09-03',
          ready: true,
          files: [
            {
              name: '发布流水线诊断 Command.md',
              content:
                '# 发布流水线诊断 Command\n\n采集指定 Harness 执行实例的阶段、步骤、日志和失败上下文。',
            },
          ],
        },
      ],
      agent: [
        {
          id: 'agent-harness-pipeline-anomaly-analysis',
          name: '流水线异常分析 Agent',
          version: '1.0.0',
          publishDate: '2026-09-05',
          ready: true,
          files: [
            {
              name: '流水线异常分析 Agent.md',
              content:
                '# 流水线异常分析 Agent\n\n关联日志、步骤状态和历史失败模式，生成可执行的诊断与恢复方案。',
            },
          ],
        },
      ],
    },
    releases: [
      {
        id: 'release-harness-pipeline-failure-diagnosis-1.0.0',
        version: '1.0.0',
        extensionName: 'Harness 流水线失败诊断 Extension',
        description: '首个正式版本，提供流水线日志采集、失败根因分析和恢复建议。',
        channel: 'Product',
        operator: { no: 'A0123', name: '张三' },
        publishedAt: '2026-09-06 10:30:00',
        reportUrl:
          'https://git.example.com/fuyao/extension/scene-harness-pipeline-failure-diagnosis?ref=1.0.0',
        status: '成功',
        organization: '扶摇组织',
        items: [
          { type: 'skill', name: '流水线失败诊断 Skill', version: '1.1.0' },
          { type: 'command', name: '发布流水线诊断 Command', version: '1.0.0' },
          { type: 'agent', name: '流水线异常分析 Agent', version: '1.0.0' },
        ],
      },
    ],
    publishing: null,
  },
  {
    id: 'scene-harness-pipeline-release-guard',
    productId: 'offering-harness-pipeline',
    primary: '变更评估',
    name: '风险扫描',
    publishable: true,
    extension: {
      name: 'Harness 发布风险守护 Extension',
      description: '在 Harness 发布前扫描代码、配置、依赖和历史事故，生成风险分级与门禁建议。',
      version: '1.1.0',
    },
    capabilities: {
      skill: [
        {
          id: 'skill-harness-release-risk-scan',
          name: '发布风险扫描 Skill',
          version: '1.0.0',
          publishDate: '2026-09-08',
          ready: true,
          files: [
            {
              name: 'SKILL.md',
              content:
                '# 发布风险扫描 Skill\n\n扫描发布变更、依赖服务、变更窗口和历史事故，生成风险检查清单。',
            },
          ],
        },
      ],
      command: [
        {
          id: 'command-harness-pre-release-check',
          name: '发布前检查 Command',
          version: '1.1.0',
          publishDate: '2026-09-09',
          ready: true,
          files: [
            {
              name: '发布前检查 Command.md',
              content:
                '# 发布前检查 Command\n\n执行 Harness 发布门禁，校验变更窗口、依赖健康度和回滚预案。',
            },
          ],
        },
      ],
      agent: [
        {
          id: 'agent-harness-release-risk-assessment',
          name: '发布风险评估 Agent',
          version: '1.0.0',
          publishDate: '2026-09-10',
          ready: true,
          files: [
            {
              name: '发布风险评估 Agent.md',
              content:
                '# 发布风险评估 Agent\n\n综合变更范围、服务依赖与历史事故，输出风险等级和发布准入建议。',
            },
          ],
        },
      ],
    },
    releases: [
      {
        id: 'release-harness-pipeline-release-guard-1.1.0',
        version: '1.1.0',
        extensionName: 'Harness 发布风险守护 Extension',
        description: '正式版本，支持发布风险扫描、依赖健康预检和发布门禁建议。',
        channel: 'Product',
        operator: { no: 'A0456', name: '李四' },
        publishedAt: '2026-09-12 16:20:00',
        reportUrl:
          'https://git.example.com/fuyao/extension/scene-harness-pipeline-release-guard?ref=1.1.0',
        status: '成功',
        organization: '扶摇组织',
        items: [
          { type: 'skill', name: '发布风险扫描 Skill', version: '1.0.0' },
          { type: 'command', name: '发布前检查 Command', version: '1.1.0' },
          { type: 'agent', name: '发布风险评估 Agent', version: '1.0.0' },
        ],
      },
    ],
    publishing: null,
  },
  {
    id: 'scene-uppercase-product-build',
    productId: 'harness-pipeline-uppercase',
    primary: '开发',
    name: '构建诊断',
    publishable: true,
    extension: {
      name: '',
      description: '用于验证大写字母产品名不会自动生成 Extension 前缀。',
    },
    capabilities: {
      skill: [
        {
          id: 'skill-uppercase-product-build',
          name: '构建诊断Skill',
          version: '1.0.0',
          publishDate: '2026-08-15',
          ready: true,
          files: [
            {
              name: 'SKILL.md',
              content: '# 构建诊断Skill\n\n分析构建日志并输出诊断结果。',
            },
          ],
        },
      ],
      command: [
        {
          id: 'command-uppercase-product-build',
          name: '执行构建诊断',
          version: '1.0.0',
          publishDate: '2026-08-15',
          ready: true,
          files: [
            {
              name: '执行构建诊断.md',
              content: '# 执行构建诊断\n\n采集构建信息并执行自动化排查。',
            },
          ],
        },
      ],
      agent: [],
    },
    releases: [],
    publishing: null,
  },
  {
    id: 'scene-chinese-product-log',
    productId: 'harness-pipeline-chinese',
    primary: '问题定位',
    name: '日志分析',
    publishable: true,
    extension: {
      name: '',
      description: '用于验证中文产品名不会自动生成 Extension 前缀。',
    },
    capabilities: {
      skill: [
        {
          id: 'skill-chinese-product-log',
          name: '日志分析Skill',
          version: '1.0.0',
          publishDate: '2026-08-15',
          ready: true,
          files: [
            {
              name: 'SKILL.md',
              content: '# 日志分析Skill\n\n聚合日志并识别异常模式。',
            },
          ],
        },
      ],
      command: [],
      agent: [
        {
          id: 'agent-chinese-product-log',
          name: '日志诊断Agent',
          version: '1.0.0',
          publishDate: '2026-08-15',
          ready: true,
          files: [
            {
              name: '日志诊断Agent.md',
              content: '# 日志诊断Agent\n\n根据日志特征输出根因候选。',
            },
          ],
        },
      ],
    },
    releases: [],
    publishing: null,
  },
  {
    id: 'scene-pipeline-mml',
    productId: 'harness-pipeline',
    primary: '开发',
    name: 'MML开发',
    publishable: true,
    extension: {
      name: 'MML开发 Extension',
      description: 'MML 工程端到端开发流：编译、语法补全、代码评审。',
    },
    capabilities: {
      skill: [
        {
          id: 'skill-mml-completion',
          name: 'MML语法补全',
          version: '0.9.0',
          publishDate: '2026-07-22',
          ready: true,
          files: [
            {
              name: 'SKILL.md',
              content:
                '# MML语法补全\n\n按 MML 上下文补全命令与参数。\n\n## 调用\n```yaml\ncapability: skill-mml-completion\nversion: 0.9.0\n```',
            },
            {
              name: 'scripts/run.sh',
              content:
                '#!/bin/bash\n# MML语法补全执行脚本\nset -euo pipefail\necho "[MML补全] start"',
            },
            {
              name: 'templates/config.json',
              content: '{\n  "name": "MML语法补全",\n  "version": "0.9.0"\n}',
            },
          ],
        },
        {
          id: 'skill-interface-doc',
          name: '接口文档生成',
          version: '1.0.0',
          publishDate: '2026-07-30',
          ready: true,
          files: [
            {
              name: 'SKILL.md',
              content: '# 接口文档生成\n\n解析 MML 配置与注释生成接口文档。',
            },
            {
              name: 'README.md',
              content: '# 接口文档生成 Skill\n\n## 用法\n调用 generate-doc 工具。',
            },
          ],
        },
      ],
      command: [
        {
          id: 'command-mml-build',
          name: 'MML编译',
          version: '1.0.0',
          publishDate: '2026-07-22',
          ready: true,
          files: [
            {
              name: 'MML编译.md',
              content:
                '# MML编译\n\n编译 MML 工程产出配置产物。\n\n## 参数\n- project: 工程路径\n- mode: debug/release',
            },
          ],
        },
      ],
      agent: [
        {
          id: 'agent-code-review',
          name: '代码评审Agent',
          version: '1.0.0',
          publishDate: '2026-07-22',
          ready: true,
          files: [
            {
              name: '代码评审Agent.md',
              content:
                '# 代码评审Agent\n\n基于变更集执行 MML 代码评审。\n\n## 输入\n- diff: 变更内容\n\n## 输出\n- 评审报告',
            },
          ],
        },
      ],
    },
    releases: [
      {
        version: '0.1',
        extensionName: 'MML开发 Extension',
        description: '初版：编译、补全与评审。',
        channel: 'Product',
        operator: { no: 'A0123', name: '李扶摇' },
        publishedAt: '2026-07-22 10:14',
        status: '成功',
        organization: '扶摇组织',
        items: [
          { type: 'command', name: 'MML编译', version: '1.0.0' },
          { type: 'skill', name: 'MML语法补全', version: '0.9.0' },
          { type: 'agent', name: '代码评审Agent', version: '1.0.0' },
        ],
      },
      {
        version: '0.1.5',
        extensionName: 'MML开发 Extension',
        description: '紧急 hotfix：修复编译脚本路径。',
        channel: 'Beta',
        operator: { no: 'A0456', name: '王致远' },
        publishedAt: '2026-07-25 16:20',
        status: '失败',
        organization: '云山组织',
        failReason: '编译脚本路径错误：/build/compile.sh 不存在，导致打包阶段中断。',
        items: [
          { type: 'command', name: 'MML编译', version: '1.0.1' },
          { type: 'skill', name: 'MML语法补全', version: '0.9.0' },
        ],
      },
      {
        version: '0.2',
        extensionName: 'MML开发 Extension',
        description: '增加接口文档生成能力，补全能力升级。',
        channel: 'Product',
        operator: { no: 'A0123', name: '李扶摇' },
        publishedAt: '2026-07-30 09:30',
        status: '成功',
        organization: '扶摇组织',
        items: [
          { type: 'command', name: 'MML编译', version: '1.0.0' },
          { type: 'skill', name: 'MML语法补全', version: '0.9.0' },
          { type: 'skill', name: '接口文档生成', version: '1.0.0' },
          { type: 'agent', name: '代码评审Agent', version: '1.0.0' },
        ],
      },
      {
        version: '0.2.1',
        extensionName: 'MML开发 Extension',
        description: '小修：补全配置模板。',
        channel: 'Beta',
        operator: { no: 'A0123', name: '李扶摇' },
        publishedAt: '2026-08-02 14:00',
        reportUrl: 'https://git.example.com/fuyao/extension/scene-pipeline-mml?ref=0.2.1',
        status: '成功',
        organization: '扶摇组织',
        items: [
          { type: 'command', name: 'MML编译', version: '1.0.0' },
          { type: 'skill', name: 'MML语法补全', version: '0.9.0' },
          { type: 'skill', name: '接口文档生成', version: '1.0.0' },
          { type: 'agent', name: '代码评审Agent', version: '1.0.0' },
        ],
      },
      {
        version: '0.2.2',
        extensionName: 'MML开发 Extension',
        description: '尝试升级评审 Agent 至 1.1.0。',
        channel: 'Beta',
        operator: { no: 'A0456', name: '王致远' },
        publishedAt: '2026-08-05 11:30',
        status: '失败',
        organization: '云山组织',
        failReason: '代码评审Agent v1.1.0 在目标组织未通过准入校验：签名不匹配。',
        items: [
          { type: 'command', name: 'MML编译', version: '1.0.0' },
          { type: 'skill', name: 'MML语法补全', version: '0.9.0' },
          { type: 'skill', name: '接口文档生成', version: '1.0.0' },
          { type: 'agent', name: '代码评审Agent', version: '1.1.0' },
        ],
      },
    ],
    publishing: {
      version: '0.3',
      extensionName: 'MML开发 Extension',
      description: '新增接口文档生成并升级评审 Agent。',
      channel: 'Beta',
      operator: { no: 'A0123', name: '李扶摇' },
      publishedAt: '2026-08-13 14:02',
      status: '进行中',
      organization: '扶摇组织',
      items: [
        { type: 'skill', name: 'MML语法补全', version: '0.9.0' },
        { type: 'skill', name: '接口文档生成', version: '1.0.0' },
        { type: 'command', name: 'MML编译', version: '1.0.0' },
        { type: 'agent', name: '代码评审Agent', version: '1.0.0' },
      ],
    },
  },
  {
    id: 'scene-pipeline-patch',
    productId: 'harness-pipeline',
    primary: '开发',
    name: '补丁开发',
    publishable: false,
    extension: { name: '', description: '' },
    capabilities: {
      skill: [
        {
          id: 'skill-patch-generator',
          name: '补丁生成Skill',
          version: '',
          publishDate: '',
          ready: false,
          files: [],
        },
      ],
      command: [],
      agent: [],
    },
    releases: [],
    publishing: null,
  },
  {
    id: 'scene-pipeline-log',
    productId: 'harness-pipeline',
    primary: '问题定位',
    name: '日志获取',
    publishable: true,
    extension: { name: '日志获取 Extension', description: '一键拉取并采集流水线日志。' },
    capabilities: {
      skill: [
        {
          id: 'skill-log-collector',
          name: '日志采集Skill',
          version: '1.0.0',
          publishDate: '2026-08-03',
          ready: true,
          files: [
            {
              name: 'SKILL.md',
              content: '# 日志采集Skill\n\n按流水线、执行批次与时间窗采集运行日志。',
            },
            {
              name: 'scripts/collect.sh',
              content:
                '#!/bin/bash\n# 日志采集\npipeline="$1"\nwindow="$2"\necho "collect $pipeline in $window"',
            },
          ],
        },
      ],
      command: [
        {
          id: 'command-pull-log',
          name: '拉取日志',
          version: '1.0.0',
          publishDate: '2026-08-03',
          ready: true,
          files: [
            {
              name: '拉取日志.md',
              content: '# 拉取日志\n\n从目标流水线执行节点拉取日志文件。',
            },
          ],
        },
      ],
      agent: [],
    },
    releases: [
      {
        version: '0.1',
        extensionName: '日志获取 Extension',
        description: '初版：日志采集与拉取。',
        channel: 'Product',
        operator: { no: 'A0789', name: '赵思齐' },
        publishedAt: '2026-08-03 14:20',
        status: '成功',
        organization: '扶摇组织',
        items: [
          { type: 'skill', name: '日志采集Skill', version: '1.0.0' },
          { type: 'command', name: '拉取日志', version: '1.0.0' },
        ],
      },
      {
        version: '0.2',
        extensionName: '日志获取 Extension',
        description: '增加批次筛选和日志采集范围控制。',
        channel: 'Product',
        operator: { no: 'A0789', name: '赵思齐' },
        publishedAt: '2026-08-16 10:30',
        status: '成功',
        organization: '扶摇组织',
        items: [
          { type: 'skill', name: '日志采集Skill', version: '1.0.0' },
          { type: 'command', name: '拉取日志', version: '1.0.0' },
        ],
      },
    ],
    publishing: null,
  },
  {
    id: 'scene-pipeline-analysis',
    productId: 'harness-pipeline',
    primary: '问题定位',
    name: '问题分析',
    publishable: true,
    extension: { name: '问题分析 Extension', description: '异常归因与缺陷定位。' },
    capabilities: {
      skill: [
        {
          id: 'skill-anomaly-analysis',
          name: '异常归因Skill',
          version: '1.2.0',
          publishDate: '2026-08-06',
          ready: true,
          files: [
            {
              name: 'SKILL.md',
              content: '# 异常归因Skill\n\n聚合告警、日志与指标定位异常根因。',
            },
            {
              name: 'scripts/analyze.py',
              content:
                '# 异常归因分析\ndef analyze(alerts):\n    # 汇总告警并输出候选根因\n    return []',
            },
          ],
        },
      ],
      command: [],
      agent: [
        {
          id: 'agent-defect-analysis',
          name: '缺陷归因Agent',
          version: '1.0.0',
          publishDate: '2026-08-06',
          ready: true,
          files: [
            {
              name: '缺陷归因Agent.md',
              content: '# 缺陷归因Agent\n\n对测试缺陷自动归因分析并输出定位报告。',
            },
          ],
        },
      ],
    },
    releases: [
      {
        version: '0.1',
        extensionName: '问题分析 Extension',
        description: '初版：异常归因。',
        channel: 'Beta',
        operator: { no: 'A0123', name: '李扶摇' },
        publishedAt: '2026-08-06 11:00',
        status: '成功',
        organization: '扶摇组织',
        items: [
          { type: 'skill', name: '异常归因Skill', version: '1.0.0' },
          { type: 'agent', name: '缺陷归因Agent', version: '1.0.0' },
        ],
      },
      {
        version: '0.2',
        extensionName: '问题分析 Extension',
        description: '归因能力升级至 1.2.0，支持多指标关联。',
        channel: 'Product',
        operator: { no: 'A0123', name: '李扶摇' },
        publishedAt: '2026-08-09 16:30',
        status: '成功',
        organization: '扶摇组织',
        items: [
          { type: 'skill', name: '异常归因Skill', version: '1.2.0' },
          { type: 'agent', name: '缺陷归因Agent', version: '1.0.0' },
        ],
      },
      {
        version: '0.3',
        extensionName: '问题分析 Extension',
        description: '补充多指标关联后的稳定发布版本。',
        channel: 'Product',
        operator: { no: 'A0123', name: '李扶摇' },
        publishedAt: '2026-08-16 15:20',
        status: '成功',
        organization: '扶摇组织',
        items: [
          { type: 'skill', name: '异常归因Skill', version: '1.2.0' },
          { type: 'agent', name: '缺陷归因Agent', version: '1.0.0' },
        ],
      },
    ],
    publishing: null,
  },
  {
    id: 'scene-pipeline-build-diagnosis',
    productId: 'harness-pipeline',
    primary: '开发',
    name: '构建诊断',
    publishable: true,
    extension: {
      name: '构建诊断 Extension',
      description: '聚合构建日志并快速定位编译、依赖与环境问题。',
    },
    capabilities: {
      skill: [
        {
          id: 'skill-build-log-analysis',
          name: '构建日志分析Skill',
          version: '1.0.0',
          publishDate: '2026-08-12',
          ready: true,
          files: [
            {
              name: 'SKILL.md',
              content: '# 构建日志分析Skill\n\n识别编译、依赖和运行环境中的常见构建异常。',
            },
          ],
        },
      ],
      command: [
        {
          id: 'command-diagnose-build',
          name: '诊断构建',
          version: '1.0.0',
          publishDate: '2026-08-12',
          ready: true,
          files: [
            {
              name: '诊断构建.md',
              content: '# 诊断构建\n\n采集构建上下文并生成可执行的排查建议。',
            },
          ],
        },
      ],
      agent: [],
    },
    releases: [],
    publishing: null,
  },
  {
    id: 'scene-pipeline-trace',
    productId: 'harness-pipeline',
    primary: '问题定位',
    name: '链路追踪',
    publishable: true,
    extension: {
      name: '链路追踪 Extension',
      description: '关联调用链、日志与指标，定位跨服务异常。',
    },
    capabilities: {
      skill: [
        {
          id: 'skill-trace-analysis',
          name: '调用链分析Skill',
          version: '1.1.0',
          publishDate: '2026-08-13',
          ready: true,
          files: [
            {
              name: 'SKILL.md',
              content: '# 调用链分析Skill\n\n解析 Trace 数据并识别异常耗时与失败节点。',
            },
          ],
        },
      ],
      command: [],
      agent: [
        {
          id: 'agent-trace-diagnosis',
          name: '链路诊断Agent',
          version: '1.0.0',
          publishDate: '2026-08-13',
          ready: true,
          files: [
            {
              name: '链路诊断Agent.md',
              content: '# 链路诊断Agent\n\n结合服务依赖关系输出根因候选和建议。',
            },
          ],
        },
      ],
    },
    releases: [],
    publishing: null,
  },
  {
    id: 'scene-pipeline-release-risk',
    productId: 'harness-pipeline',
    primary: '发布治理',
    name: '发布风险评估',
    publishable: true,
    extension: {
      name: '发布风险评估 Extension',
      description: '基于变更内容、历史故障与服务依赖评估发布风险。',
    },
    capabilities: {
      skill: [
        {
          id: 'skill-release-risk-identification',
          name: '变更风险识别Skill',
          version: '1.0.0',
          publishDate: '2026-08-14',
          ready: true,
          files: [
            {
              name: 'SKILL.md',
              content: '# 变更风险识别Skill\n\n从代码、配置和依赖变更中识别高风险项。',
            },
          ],
        },
      ],
      command: [
        {
          id: 'command-generate-risk-report',
          name: '生成风险报告',
          version: '1.0.0',
          publishDate: '2026-08-14',
          ready: true,
          files: [
            {
              name: '生成风险报告.md',
              content: '# 生成风险报告\n\n输出风险分级、影响范围和发布建议。',
            },
          ],
        },
      ],
      agent: [
        {
          id: 'agent-release-risk-review',
          name: '发布风险Agent',
          version: '1.0.0',
          publishDate: '2026-08-14',
          ready: true,
          files: [
            {
              name: '发布风险Agent.md',
              content: '# 发布风险Agent\n\n综合评估变更风险并给出准入建议。',
            },
          ],
        },
      ],
    },
    releases: [],
    publishing: null,
  },
  {
    id: 'scene-pipeline-report',
    productId: 'harness-pipeline',
    primary: '问题定位',
    name: '报告输出',
    publishable: false,
    extension: { name: '', description: '' },
    capabilities: {
      skill: [
        {
          id: 'skill-report-generator',
          name: '报告生成Skill',
          version: '',
          publishDate: '',
          ready: false,
          files: [],
        },
      ],
      command: [],
      agent: [],
    },
    releases: [],
    publishing: null,
  },
  {
    id: 'scene-release-mml',
    productId: 'release-manager',
    primary: '开发',
    name: 'MML开发',
    publishable: true,
    extension: { name: 'MML开发 Extension', description: '发布治理侧 MML 编译与补全。' },
    capabilities: {
      skill: [
        {
          id: 'skill-release-mml',
          name: 'MML语法补全',
          version: '0.9.0',
          publishDate: '2026-07-22',
          ready: true,
          files: [
            {
              name: 'SKILL.md',
              content: '# MML语法补全\n\n按发布治理上下文补全命令与参数。',
            },
          ],
        },
      ],
      command: [
        {
          id: 'command-release-mml',
          name: 'MML编译',
          version: '1.0.0',
          publishDate: '2026-07-22',
          ready: true,
          files: [{ name: 'MML编译.md', content: '# MML编译\n\n编译发布治理配置。' }],
        },
      ],
      agent: [],
    },
    releases: [
      {
        version: '0.1',
        extensionName: 'MML开发 Extension',
        description: '初版：编译与补全。',
        channel: 'Product',
        operator: { no: 'A0456', name: '王致远' },
        publishedAt: '2026-07-22 10:14',
        status: '成功',
        organization: '扶摇组织',
        items: [
          { type: 'command', name: 'MML编译', version: '1.0.0' },
          { type: 'skill', name: 'MML语法补全', version: '0.9.0' },
        ],
      },
    ],
    publishing: null,
  },
  {
    id: 'scene-release-analysis',
    productId: 'release-manager',
    primary: '问题定位',
    name: '问题分析',
    publishable: true,
    extension: { name: '问题分析 Extension', description: '变更异常归因与缺陷定位。' },
    capabilities: {
      skill: [
        {
          id: 'skill-release-anomaly',
          name: '异常归因Skill',
          version: '1.0.0',
          publishDate: '2026-08-06',
          ready: true,
          files: [{ name: 'SKILL.md', content: '# 异常归因Skill\n\n定位发布变更异常。' }],
        },
      ],
      command: [],
      agent: [
        {
          id: 'agent-release-defect',
          name: '缺陷归因Agent',
          version: '1.0.0',
          publishDate: '2026-08-06',
          ready: true,
          files: [{ name: '缺陷归因Agent.md', content: '# 缺陷归因Agent\n\n分析发布变更缺陷。' }],
        },
      ],
    },
    releases: [],
    publishing: null,
  },
  {
    id: 'scene-quality-log',
    productId: 'quality-observer',
    primary: '问题定位',
    name: '日志获取',
    publishable: true,
    extension: { name: '日志获取 Extension', description: '质量评审日志采集。' },
    capabilities: {
      skill: [
        {
          id: 'skill-quality-log',
          name: '日志采集Skill',
          version: '1.0.0',
          publishDate: '2026-08-03',
          ready: true,
          files: [{ name: 'SKILL.md', content: '# 日志采集Skill\n\n采集质量评审日志。' }],
        },
      ],
      command: [
        {
          id: 'command-quality-log',
          name: '拉取日志',
          version: '1.0.0',
          publishDate: '2026-08-03',
          ready: true,
          files: [{ name: '拉取日志.md', content: '# 拉取日志\n\n拉取质量评审日志。' }],
        },
      ],
      agent: [],
    },
    releases: [],
    publishing: null,
  },
  {
    id: 'scene-quality-report',
    productId: 'quality-observer',
    primary: '问题定位',
    name: '报告输出',
    publishable: false,
    extension: { name: '', description: '' },
    capabilities: {
      skill: [
        {
          id: 'skill-quality-report',
          name: '报告生成Skill',
          version: '',
          publishDate: '',
          ready: false,
          files: [],
        },
      ],
      command: [],
      agent: [],
    },
    releases: [],
    publishing: null,
  },
];

const scenes: ExtensionScene[] = sceneSeeds.map((scene) => ({
  ...scene,
  sceneExtensionCode: scene.sceneExtensionCode ?? scene.id.replace(/^scene-/, ''),
  layoutMode: scene.layoutMode ?? 'standard',
  hasBypass: scene.hasBypass ?? false,
  bypassEntries: scene.bypassEntries?.map((entry) => ({ ...entry })) ?? [],
}));

export function createMockExtensionScenes(): ExtensionScene[] {
  return structuredClone(scenes);
}

let sharedMockExtensionScenes: ExtensionScene[] | undefined;

/** Asset 聚合页与 Extension 发布页共用同一份运行时 Mock 状态。 */
export function getSharedMockExtensionScenes(): ExtensionScene[] {
  sharedMockExtensionScenes ??= reactive(createMockExtensionScenes()) as ExtensionScene[];
  return sharedMockExtensionScenes;
}
