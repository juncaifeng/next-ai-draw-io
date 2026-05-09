# Next AI Draw.io — Code Wiki

> **项目名称**: next-ai-draw-io  
> **版本**: 0.4.15  
> **许可证**: Apache-2.0  
> **技术栈**: Next.js 16 + React 19 + TypeScript + Tailwind CSS 4 + Vercel AI SDK 6

---

## 目录

1. [项目概述](#1-项目概述)
2. [整体架构](#2-整体架构)
3. [目录结构](#3-目录结构)
4. [核心模块职责](#4-核心模块职责)
   - 4.1 [前端页面层 (app/)](#41-前端页面层-app)
   - 4.2 [API 路由层 (app/api/)](#42-api-路由层-appapi)
   - 4.3 [组件层 (components/)](#43-组件层-components)
   - 4.4 [上下文与状态 (contexts/)](#44-上下文与状态-contexts)
   - 4.5 [自定义 Hooks (hooks/)](#45-自定义-hooks-hooks)
   - 4.6 [核心库 (lib/)](#46-核心库-lib)
   - 4.7 [MCP Server (packages/mcp-server/)](#47-mcp-server-packagesmcp-server)
   - 4.8 [Electron 桌面端 (electron/)](#48-electron-桌面端-electron)
   - 4.9 [国际化 (lib/i18n/)](#49-国际化-libi18n)
5. [关键类与函数说明](#5-关键类与函数说明)
6. [数据流与交互流程](#6-数据流与交互流程)
7. [依赖关系图](#7-依赖关系图)
8. [AI Provider 体系](#8-ai-provider-体系)
9. [项目运行方式](#9-项目运行方式)
10. [部署方式](#10-部署方式)
11. [测试体系](#11-测试体系)

---

## 1. 项目概述

**Next AI Draw.io** 是一个基于 AI 驱动的图表创建工具，用户通过自然语言对话即可创建、修改和增强 draw.io 图表。项目集成了 20+ AI 提供商（OpenAI、Anthropic、Google、AWS Bedrock 等），支持多语言、桌面端、MCP 协议，并提供 VLM 视觉验证机制确保图表质量。

**核心能力**:
- LLM 驱动的图表生成与编辑（通过 draw.io XML）
- 图片/PDF 上传并自动转换为图表
- AI 推理过程展示（支持 o1/o3、Gemini、Claude 等推理模型）
- 图表历史版本管理
- 交互式聊天界面
- 云架构图专用支持（AWS、GCP、Azure）
- 动画连接器
- MCP Server 支持（Claude Desktop、Cursor 等）
- Electron 桌面应用

---

## 2. 整体架构

```
┌─────────────────────────────────────────────────────────────────┐
│                        客户端 (Browser)                         │
│  ┌──────────────────────┐  ┌──────────────────────────────────┐ │
│  │   Draw.io Editor     │  │        Chat Panel               │ │
│  │   (react-drawio)     │  │  ┌────────────────────────────┐ │ │
│  │                      │  │  │  ChatInput / ChatMessages  │ │ │
│  │  - 图表渲染          │  │  │  ModelSelector             │ │ │
│  │  - XML 加载/导出     │  │  │  SettingsDialog            │ │ │
│  │  - 自动保存          │  │  │  ToolCallCard              │ │ │
│  │                      │  │  │  ValidationCard            │ │ │
│  └──────────────────────┘  │  └────────────────────────────┘ │ │
│           │                └──────────────┬───────────────────┘ │
│           │                               │                     │
│  ┌────────┴───────────────────────────────┴──────────────────┐ │
│  │              DiagramContext (React Context)                │ │
│  │   chartXML / loadDiagram / handleExport / diagramHistory  │ │
│  └──────────────────────────┬───────────────────────────────┘ │
│                             │ useChat (Vercel AI SDK)          │
│                             ▼                                   │
└─────────────────────────────────────────────────────────────────┘
                              │ HTTP POST
                              ▼
┌─────────────────────────────────────────────────────────────────┐
│                     服务端 (Next.js API Routes)                  │
│  ┌────────────────────────────────────────────────────────────┐ │
│  │  /api/chat  (核心聊天路由)                                  │ │
│  │  1. 访问码验证 → 2. 配额检查 → 3. 文件验证 → 4. 缓存检查  │ │
│  │  5. AI Provider 初始化 → 6. System Prompt 组装             │ │
│  │  7. streamText() 流式调用 → 8. Tool 定义与执行             │ │
│  │     - display_diagram (客户端工具)                          │ │
│  │     - edit_diagram (客户端工具)                             │ │
│  │     - append_diagram (客户端工具)                           │ │
│  │     - get_shape_library (服务端工具)                        │ │
│  └────────────────────────────────────────────────────────────┘ │
│  ┌──────────────────┐  ┌──────────────────┐                    │
│  │ /api/config      │  │ /api/validate-*  │                    │
│  │ /api/parse-url   │  │ /api/log-*       │                    │
│  │ /api/server-models│ │ /api/verify-*    │                    │
│  └──────────────────┘  └──────────────────┘                    │
│                                                                 │
│  ┌────────────────────────────────────────────────────────────┐ │
│  │              AI Provider 层 (ai-providers.ts)              │ │
│  │  20+ Provider: OpenAI / Anthropic / Google / Bedrock /    │ │
│  │  Azure / Ollama / DeepSeek / OpenRouter / SiliconFlow ... │ │
│  └────────────────────────────────────────────────────────────┘ │
└─────────────────────────────────────────────────────────────────┘
                              │
              ┌───────────────┼───────────────┐
              ▼               ▼               ▼
        ┌──────────┐   ┌──────────┐   ┌──────────────┐
        │ AI APIs  │   │ DynamoDB │   │   Langfuse   │
        │ (各LLM)  │   │ (配额)   │   │  (可观测性)  │
        └──────────┘   └──────────┘   └──────────────┘
```

---

## 3. 目录结构

```
next-ai-draw-io/
├── app/                          # Next.js App Router 页面与 API
│   ├── [lang]/                   # 国际化动态路由
│   │   ├── layout.tsx            # 根布局 (字体/SEO/Provider)
│   │   ├── page.tsx              # 主页 (Draw.io + ChatPanel)
│   │   └── about/                # 关于页面 (多语言)
│   ├── api/                      # API 路由
│   │   ├── chat/route.ts         # 核心: AI 聊天流式接口
│   │   ├── config/route.ts       # 前端配置获取
│   │   ├── validate-diagram/     # 图表验证
│   │   ├── validate-model/       # 模型验证
│   │   ├── server-models/        # 服务端模型列表
│   │   ├── parse-url/            # URL 内容解析
│   │   ├── log-feedback/         # 反馈日志
│   │   ├── log-save/             # 保存日志 (Langfuse)
│   │   └── verify-access-code/   # 访问码验证
│   ├── globals.css               # 全局样式
│   ├── manifest.ts               # PWA manifest
│   ├── robots.ts                 # SEO robots
│   └── sitemap.ts                # SEO sitemap
├── components/                   # React 组件
│   ├── chat/                     # 聊天相关组件
│   │   ├── ChatLobby.tsx         # 聊天大厅
│   │   ├── TemplatePanel.tsx     # 模板面板
│   │   ├── TemplateCreateDialog.tsx
│   │   ├── TemplateEditDialog.tsx
│   │   ├── ToolCallCard.tsx      # 工具调用卡片
│   │   ├── ValidationCard.tsx    # VLM 验证卡片
│   │   └── types.ts              # 聊天类型定义
│   ├── ai-elements/              # AI 相关 UI 元素
│   │   ├── model-selector.tsx    # 模型选择器
│   │   ├── reasoning.tsx         # 推理过程展示
│   │   └── shimmer.tsx           # 加载动画
│   ├── ui/                       # 通用 UI 组件 (shadcn/ui)
│   ├── chat-panel.tsx            # 聊天面板主组件
│   ├── chat-input.tsx            # 聊天输入框
│   ├── chat-message-display.tsx  # 消息展示
│   ├── chat-example-panel.tsx    # 示例面板
│   ├── code-block.tsx            # 代码块渲染
│   ├── settings-dialog.tsx       # 设置对话框
│   ├── model-config-dialog.tsx   # 模型配置对话框
│   ├── history-dialog.tsx        # 历史记录对话框
│   ├── save-dialog.tsx           # 保存对话框
│   └── ...                       # 其他组件
├── contexts/
│   └── diagram-context.tsx       # 图表上下文 (全局状态)
├── hooks/                        # 自定义 Hooks
│   ├── use-diagram-tool-handlers.ts  # 图表工具处理
│   ├── use-dictionary.ts         # 国际化字典
│   ├── use-model-config.ts       # 模型配置管理
│   ├── use-session-manager.ts    # 会话管理
│   └── use-validate-diagram.ts   # VLM 图表验证
├── lib/                          # 核心库
│   ├── ai-providers.ts           # AI Provider 工厂
│   ├── system-prompts.ts         # 系统 Prompt 管理
│   ├── chat-helpers.ts           # 聊天辅助函数
│   ├── diagram-validator.ts      # 图表验证器
│   ├── validation-schema.ts      # 验证 Schema (Zod)
│   ├── validation-prompts.ts     # 验证 Prompt
│   ├── session-storage.ts        # IndexedDB 会话存储
│   ├── storage.ts                # localStorage 键管理
│   ├── cached-responses.ts       # 缓存响应
│   ├── server-model-config.ts    # 服务端模型配置
│   ├── dynamo-quota-manager.ts   # DynamoDB 配额管理
│   ├── langfuse.ts               # Langfuse 可观测性
│   ├── ssrf-protection.ts        # SSRF 防护
│   ├── pdf-utils.ts              # PDF 处理工具
│   ├── url-utils.ts              # URL 解析工具
│   ├── template-storage.ts       # 模板存储
│   ├── user-id.ts                # 用户 ID 生成
│   ├── base-path.ts              # 基础路径工具
│   ├── use-file-processor.tsx    # 文件处理 Hook
│   ├── use-quota-manager.tsx     # 配额管理 Hook
│   ├── utils.ts                  # 通用工具函数
│   └── i18n/                     # 国际化
│       ├── config.ts             # i18n 配置
│       ├── dictionaries.ts       # 字典加载
│       ├── utils.ts              # i18n 工具
│       └── dictionaries/         # 翻译文件 (en/zh/ja/zh-Hant)
├── packages/
│   ├── mcp-server/               # MCP Server 独立包
│   │   └── src/
│   │       ├── index.ts          # MCP 入口 (工具注册)
│   │       ├── http-server.ts    # 嵌入式 HTTP 服务器
│   │       ├── diagram-operations.ts  # 图表操作
│   │       ├── xml-validation.ts # XML 验证
│   │       ├── history.ts        # 操作历史
│   │       └── logger.ts         # 日志
│   └── claude-plugin/            # Claude 插件配置
├── electron/                     # Electron 桌面端
│   ├── main/                     # 主进程
│   │   ├── index.ts              # 入口
│   │   ├── window-manager.ts     # 窗口管理
│   │   ├── next-server.ts        # Next.js 服务器
│   │   ├── ipc-handlers.ts       # IPC 通信
│   │   ├── config-manager.ts     # 配置管理
│   │   ├── env-loader.ts         # 环境变量加载
│   │   ├── port-manager.ts       # 端口管理
│   │   ├── proxy-manager.ts      # 代理管理
│   │   ├── settings-window.ts    # 设置窗口
│   │   ├── app-menu.ts           # 应用菜单
│   │   └── menu-i18n.ts          # 菜单国际化
│   ├── preload/                  # 预加载脚本
│   ├── settings/                 # 设置页面
│   └── electron-builder.yml      # 打包配置
├── edge-functions/               # Edge Functions (Cloudflare)
│   └── api/edgeai/chat/completions.ts
├── docs/                         # 文档
│   ├── shape-libraries/          # draw.io 形状库文档 (30+)
│   ├── cn/                       # 中文文档
│   ├── en/                       # 英文文档
│   └── ja/                       # 日文文档
├── tests/                        # 测试
│   ├── e2e/                      # E2E 测试 (Playwright)
│   └── unit/                     # 单元测试 (Vitest)
├── public/                       # 静态资源
├── scripts/                      # 构建脚本
├── resources/                    # Electron 资源
├── next.config.ts                # Next.js 配置
├── tsconfig.json                 # TypeScript 配置
├── package.json                  # 项目依赖
├── Dockerfile                    # Docker 构建
├── docker-compose.yml            # Docker Compose
├── vitest.config.mts             # Vitest 配置
├── playwright.config.ts          # Playwright 配置
├── biome.json                    # Biome Lint 配置
├── wrangler.jsonc                # Cloudflare Workers 配置
├── vercel.json                   # Vercel 部署配置
└── open-next.config.ts           # OpenNext Cloudflare 配置
```

---

## 4. 核心模块职责

### 4.1 前端页面层 (app/)

#### `[lang]/layout.tsx` — 根布局
- 加载字体 (Plus Jakarta Sans + JetBrains Mono)
- 国际化路由参数处理 (`generateStaticParams`)
- SEO 元数据生成 (`generateMetadata`)，支持 en/zh/ja/zh-Hant
- 注入 JSON-LD 结构化数据
- 包裹 `DictionaryProvider` 和 `DiagramProvider` 上下文
- 条件加载 Google Analytics

#### `[lang]/page.tsx` — 主页面
- 使用 `react-drawio` 组件渲染 Draw.io 编辑器
- 使用 `react-resizable-panels` 实现左右分栏布局
- 管理主题切换 (dark/light)、Draw.io UI 模式 (min/sketch)
- 检测 Electron 环境，自动切换离线 Draw.io 资源
- 检测 IndexedDB 可用性，控制持久化行为
- 响应式布局 (移动端上下分栏，桌面端左右分栏)
- 键盘快捷键 (Ctrl+B 切换面板)

### 4.2 API 路由层 (app/api/)

#### `chat/route.ts` — 核心 AI 聊天接口 ⭐
这是整个项目最核心的文件，处理流程如下：

1. **访问码验证**: 检查 `ACCESS_CODE_LIST` 环境变量
2. **配额检查**: 通过 DynamoDB 检查请求/Token/TPM 限制
3. **文件验证**: 检查上传文件数量 (≤5) 和大小 (≤2MB)
4. **缓存检查**: 首条消息 + 空图表时查找缓存响应
5. **Provider 解析**: 从请求头读取客户端覆盖配置，或使用服务端环境变量
6. **System Prompt 组装**: 根据模型类型选择默认/扩展 Prompt，支持自定义指令和最小样式模式
7. **消息处理**: 转换 UIMessage → ModelMessage，替换历史 XML 为占位符，过滤无效工具调用
8. **Prompt Caching**: 为 Bedrock Claude 模型添加缓存断点
9. **流式调用**: 使用 Vercel AI SDK `streamText()` 进行流式生成
10. **Tool 定义**: 注册 4 个工具 (display_diagram / edit_diagram / append_diagram / get_shape_library)
11. **JSON 修复**: `experimental_repairToolCall` 使用 `jsonrepair` 修复截断的 JSON
12. **错误处理**: 分类处理 APICallError / LoadAPIKeyError / 通用错误，防止泄露敏感信息
13. **可观测性**: Langfuse 追踪 + Token 用量记录

#### 其他 API 路由

| 路由 | 职责 |
|------|------|
| `/api/config` | 返回前端配置 (配额限制等) |
| `/api/validate-diagram` | VLM 图表视觉验证 |
| `/api/validate-model` | 验证模型是否可用 |
| `/api/server-models` | 返回服务端配置的模型列表 |
| `/api/parse-url` | 解析 URL 内容 (文章提取) |
| `/api/log-feedback` | 记录用户反馈到 Langfuse |
| `/api/log-save` | 记录保存事件到 Langfuse |
| `/api/verify-access-code` | 验证访问码 |

### 4.3 组件层 (components/)

#### `chat-panel.tsx` — 聊天面板主组件 ⭐
- 管理完整的聊天交互生命周期
- 集成 `useChat` (Vercel AI SDK) 进行消息收发
- 管理文件上传 (图片/PDF/文本)
- 管理 URL 输入解析
- 会话持久化 (IndexedDB)
- XML 快照管理 (每条消息保存图表状态)
- 自动重试机制 (工具错误/截断续传)
- VLM 验证状态管理
- 缓存响应匹配
- 消息编辑/重新生成

#### `chat/` 子目录
| 组件 | 职责 |
|------|------|
| `ChatLobby.tsx` | 聊天大厅/欢迎界面 |
| `TemplatePanel.tsx` | 模板选择面板 |
| `TemplateCreateDialog.tsx` | 创建模板对话框 |
| `TemplateEditDialog.tsx` | 编辑模板对话框 |
| `ToolCallCard.tsx` | 工具调用结果展示 (XML 预览) |
| `ValidationCard.tsx` | VLM 验证进度/结果展示 |
| `types.ts` | 图表操作类型定义 (`DiagramOperation`) |

#### `ai-elements/` 子目录
| 组件 | 职责 |
|------|------|
| `model-selector.tsx` | AI 模型下拉选择器 |
| `reasoning.tsx` | AI 推理/思考过程展示 |
| `shimmer.tsx` | 加载骨架屏动画 |

#### `ui/` 子目录
基于 shadcn/ui 的通用 UI 组件库：alert-dialog, button, collapsible, command, dialog, input, label, popover, resizable, scroll-area, select, switch, textarea, tooltip

### 4.4 上下文与状态 (contexts/)

#### `diagram-context.tsx` — DiagramProvider ⭐
全局图表状态管理，提供以下能力：

| 方法/属性 | 说明 |
|-----------|------|
| `chartXML` | 当前图表 XML 状态 |
| `latestSvg` | 最新 SVG 快照 |
| `diagramHistory` | 图表历史版本 (≤20 条) |
| `loadDiagram(xml)` | 加载图表 (含 XML 验证与自动修复) |
| `handleExport()` | 导出图表为 SVG (保存历史) |
| `handleExportWithoutHistory()` | 导出图表 (不保存历史) |
| `saveDiagramToFile()` | 保存图表为文件 (.drawio/.svg/.png) |
| `getThumbnailSvg()` | 获取缩略图 SVG |
| `captureValidationPng()` | 捕获 PNG 用于 VLM 验证 |
| `clearDiagram()` | 清空图表 |
| `isDrawioReady` | Draw.io 是否加载完成 |
| `drawioRef` | Draw.io 组件引用 |

### 4.5 自定义 Hooks (hooks/)

| Hook | 文件 | 职责 |
|------|------|------|
| `useDiagramToolHandlers` | `use-diagram-tool-handlers.ts` | 处理 AI 工具调用 (display/edit/append_diagram)，含 VLM 验证重试逻辑 |
| `useDictionary` | `use-dictionary.ts` | 获取当前语言的国际化字典 |
| `useModelConfig` | `use-model-config.ts` | 管理 AI 模型配置 (Provider/API Key/模型选择) |
| `useSessionManager` | `use-session-manager.ts` | 管理聊天会话 (IndexedDB CRUD/切换/删除) |
| `useValidateDiagram` | `use-validate-diagram.ts` | VLM 图表视觉验证 |

### 4.6 核心库 (lib/)

#### `ai-providers.ts` — AI Provider 工厂 ⭐
- 支持 20+ AI Provider 的统一接口
- `getAIModel(overrides)`: 根据 Provider 名称创建对应的 AI SDK 模型实例
- `buildProviderOptions()`: 构建 Provider 特定选项 (推理配置/思考预算等)
- `resolveBaseURL()`: 安全解析 Base URL (防止 SSRF)
- `resolveApiKey()`: 解析 API Key (支持多 Key 负载均衡)
- `supportsPromptCaching()`: 检查模型是否支持 Prompt 缓存
- `supportsImageInput()`: 检查模型是否支持图片输入
- `detectProvider()`: 自动检测已配置的 Provider

#### `system-prompts.ts` — 系统 Prompt 管理
- `DEFAULT_SYSTEM_PROMPT`: 默认系统提示词 (~1900 tokens)
- `EXTENDED_SYSTEM_PROMPT`: 扩展系统提示词 (~4400 tokens，用于 Opus 4.5/Haiku 4.5)
- `MINIMAL_STYLE_INSTRUCTION`: 最小样式模式指令
- `getSystemPrompt(modelId, minimalStyle)`: 根据模型和样式偏好返回合适的 Prompt

#### `chat-helpers.ts` — 聊天辅助函数
- `validateFileParts()`: 验证上传文件 (数量 ≤5，大小 ≤2MB)
- `isMinimalDiagram()`: 判断图表是否为空模板
- `replaceHistoricalToolInputs()`: 将历史工具调用中的 XML 替换为占位符以节省 Token

#### `session-storage.ts` — IndexedDB 会话存储
- 基于 `idb` 库的 IndexedDB 封装
- 数据库名: `next-ai-drawio`，版本: 2
- 最大会话数: 50
- 支持从 localStorage 迁移到 IndexedDB
- 存储: 消息、XML 快照、图表 XML、缩略图、图表历史

#### `diagram-validator.ts` — 图表验证器
- `formatValidationFeedback()`: 格式化 VLM 验证反馈
- 按严重性分组 (critical/warning)
- 生成修复建议

#### `dynamo-quota-manager.ts` — DynamoDB 配额管理
- 请求配额 / Token 配额 / TPM (每分钟 Token) 限制
- 仅在设置 `DYNAMODB_QUOTA_TABLE` 环境变量时启用
- 支持自定义日请求/Token/TPM 限制

#### `langfuse.ts` — Langfuse 可观测性
- 追踪 AI 调用链 (Trace/Span)
- 记录输入/输出/Token 用量
- 条件启用 (需配置 `LANGFUSE_PUBLIC_KEY` / `LANGFUSE_SECRET_KEY`)

#### `ssrf-protection.ts` — SSRF 防护
- 验证 URL 是否指向私有/内部网络
- 防止服务端请求伪造攻击

#### `pdf-utils.ts` — PDF 处理
- 使用 `unpdf` 提取 PDF 文本
- 支持文本文件读取
- 最大提取字符数: 150,000

#### `server-model-config.ts` — 服务端模型配置
- 从 `AI_MODELS_CONFIG` 环境变量或 `ai-models.json` 文件加载
- 支持多模型、多 API Key 负载均衡
- `findServerModelById()`: 按 ID 查找服务端模型

### 4.7 MCP Server (packages/mcp-server/)

独立的 npm 包 `@next-ai-drawio/mcp-server`，允许 AI Agent (Claude Desktop、Cursor 等) 通过 MCP 协议创建和编辑图表。

**注册的工具**:
| 工具 | 说明 |
|------|------|
| `start_session` | 启动会话，打开浏览器预览 |
| `create_new_diagram` | 从 XML 创建新图表 (全量替换) |
| `edit_diagram` | 基于 ID 的增量编辑 (add/update/delete) |
| `get_diagram` | 获取当前图表 XML (含浏览器最新状态) |
| `export_diagram` | 导出图表为文件 (.drawio/.png/.svg) |

**架构特点**:
- 使用嵌入式 HTTP 服务器实现浏览器实时同步
- 通过 `linkedom` 提供 DOM polyfill 用于 XML 操作
- 强制工作流: `edit_diagram` 前必须先调用 `get_diagram`
- 操作历史记录与回滚支持

### 4.8 Electron 桌面端 (electron/)

| 模块 | 文件 | 职责 |
|------|------|------|
| 入口 | `main/index.ts` | 应用启动、单实例锁、环境变量加载 |
| 窗口管理 | `main/window-manager.ts` | BrowserWindow 创建与管理 |
| Next.js 服务 | `main/next-server.ts` | 生产模式下启动 Next.js standalone 服务器 |
| IPC 通信 | `main/ipc-handlers.ts` | 主进程与渲染进程通信 |
| 配置管理 | `main/config-manager.ts` | 预设环境变量管理 |
| 环境变量 | `main/env-loader.ts` | .env 文件加载 |
| 端口管理 | `main/port-manager.ts` | 自动寻找可用端口 |
| 代理管理 | `main/proxy-manager.ts` | HTTP 代理配置 |
| 设置窗口 | `main/settings-window.ts` | 独立设置窗口 |
| 应用菜单 | `main/app-menu.ts` | 原生菜单栏 |
| 预加载 | `preload/index.ts` | 安全的 IPC 暴露 |
| 设置页面 | `settings/` | 独立 HTML/CSS/JS 设置界面 |

### 4.9 国际化 (lib/i18n/)

- 支持语言: en / zh / ja / zh-Hant
- 基于 Next.js `[lang]` 动态路由
- 使用 `negotiator` + `@formatjs/intl-localematcher` 进行语言检测
- 字典文件: `dictionaries/{en,zh,ja,zh-Hant}.json`
- `DictionaryProvider` 通过 React Context 分发翻译

---

## 5. 关键类与函数说明

### 5.1 类型定义

#### `ProviderName` (lib/types/model-config.ts)
```typescript
type ProviderName =
  | "openai" | "anthropic" | "google" | "vertexai" | "azure"
  | "bedrock" | "ollama" | "openrouter" | "deepseek" | "siliconflow"
  | "sglang" | "gateway" | "edgeone" | "doubao" | "modelscope"
  | "glm" | "qwen" | "qiniu" | "kimi" | "minimax" | "novita"
```

#### `MultiModelConfig` (lib/types/model-config.ts)
多模型配置结构，包含 providers 数组和 selectedModelId。

#### `DiagramOperation` (components/chat/types.ts)
```typescript
type DiagramOperation = {
  operation: "update" | "add" | "delete"
  cell_id: string
  new_xml?: string
}
```

#### `ChatSession` (lib/session-storage.ts)
会话数据结构，包含 id、title、messages、xmlSnapshots、diagramXml、thumbnailDataUrl、diagramHistory。

#### `ValidationResult` (lib/validation-schema.ts)
VLM 验证结果，包含 valid、issues (severity/type/description)、suggestions。

### 5.2 核心函数

#### `getAIModel(overrides?: ClientOverrides): ModelConfig`
- **位置**: [ai-providers.ts](lib/ai-providers.ts)
- **功能**: AI Provider 工厂函数，根据 Provider 名称创建对应的 AI SDK 模型实例
- **流程**: SSRF 检查 → Provider 解析 → 凭证验证 → 模型实例化 → Provider 选项构建
- **返回**: `{ model, providerOptions, headers, modelId, provider }`

#### `getSystemPrompt(modelId?, minimalStyle?): string`
- **位置**: [system-prompts.ts](lib/system-prompts.ts)
- **功能**: 根据模型 ID 和样式偏好返回系统 Prompt
- **逻辑**: Opus 4.5/Haiku 4.5 使用扩展 Prompt，其他使用默认 Prompt；minimalStyle 模式前置最小样式指令

#### `handleChatRequest(req: Request): Promise<Response>`
- **位置**: [app/api/chat/route.ts](app/api/chat/route.ts)
- **功能**: 核心聊天请求处理器
- **流程**: 访问码验证 → 配额检查 → 文件验证 → 缓存检查 → Provider 初始化 → System Prompt 组装 → 消息处理 → streamText() → 工具定义 → 响应

#### `useDiagramToolHandlers()` → `handleToolCall()`
- **位置**: [hooks/use-diagram-tool-handlers.ts](hooks/use-diagram-tool-handlers.ts)
- **功能**: 处理 AI 工具调用
- **display_diagram**: XML 完整性检查 → 包装 → 加载 → VLM 验证 (可选)
- **edit_diagram**: 获取当前 XML → 应用操作 → 验证 → 加载
- **append_diagram**: 累积部分 XML → 完整性检查 → 包装 → 加载

#### `applyDiagramOperations(xml, operations)`
- **位置**: [lib/utils.ts](lib/utils.ts)
- **功能**: 对图表 XML 应用增量操作 (add/update/delete)
- **特点**: 使用 DOM 解析，支持级联删除 (子元素和关联边自动删除)

#### `validateAndFixXml(xml)`
- **位置**: [lib/utils.ts](lib/utils.ts)
- **功能**: 验证并自动修复 draw.io XML
- **修复能力**: 去重属性、修复实体编码、移除无效元素、处理嵌套 mxCell

---

## 6. 数据流与交互流程

### 6.1 用户发送消息流程

```
用户输入 → ChatInput.onSubmit()
  ├── 1. 检查缓存匹配 (首条消息+空图表)
  ├── 2. 获取当前图表 XML (onFetchChart)
  ├── 3. 处理文件 (PDF/图片/文本/URL)
  ├── 4. 保存 XML 快照 (xmlSnapshotsRef)
  └── 5. sendChatMessage() → useChat.sendMessage()
        ├── 构建请求头 (Provider/API Key/模型/样式)
        └── POST /api/chat { messages, xml, previousXml, sessionId }
```

### 6.2 服务端处理流程

```
POST /api/chat
  ├── 1. 访问码验证 (ACCESS_CODE_LIST)
  ├── 2. 配额检查 (DynamoDB, 可选)
  ├── 3. 文件验证 (数量/大小)
  ├── 4. 缓存检查 (首条消息+空图表)
  ├── 5. 解析客户端 Provider 覆盖
  ├── 6. getAIModel() → 创建模型实例
  ├── 7. getSystemPrompt() → 组装系统提示词
  ├── 8. 消息转换 (UIMessage → ModelMessage)
  ├── 9. streamText() → 流式生成
  │     ├── display_diagram (客户端工具)
  │     ├── edit_diagram (客户端工具)
  │     ├── append_diagram (客户端工具)
  │     └── get_shape_library (服务端工具)
  └── 10. 返回流式响应
```

### 6.3 工具调用处理流程

```
AI 生成工具调用 → useChat.onToolCall
  └── handleToolCall()
        ├── display_diagram:
        │     ├── 检查 XML 完整性 (isMxCellXmlComplete)
        │     ├── 截断 → 存储部分 XML → 返回错误 (触发 append_diagram)
        │     ├── 完整 → wrapWithMxFile() → loadDiagram()
        │     └── VLM 验证 (可选): captureValidationPng() → validateDiagram()
        ├── edit_diagram:
        │     ├── 获取原始 XML
        │     ├── applyDiagramOperations()
        │     └── loadDiagram() → handleExport()
        └── append_diagram:
              ├── 累积到 partialXmlRef
              ├── 检查完整性
              ├── 完整 → wrapWithMxFile() → loadDiagram()
              └── 不完整 → 返回错误 (继续追加)
```

### 6.4 会话持久化流程

```
消息变化 → useEffect (debounced 1s)
  ├── buildSessionData() (含缩略图)
  └── saveCurrentSession() → IndexedDB
        ├── 新会话 → createEmptySession() → saveSession()
        └── 已有会话 → 更新 → saveSession()

页面隐藏 → visibilitychange 事件
  └── buildSessionData() (不含缩略图) → saveCurrentSession()
```

---

## 7. 依赖关系图

### 7.1 核心依赖关系

```
page.tsx
  ├── DiagramProvider (contexts/diagram-context.tsx)
  │     ├── react-drawio
  │     └── lib/utils (validateAndFixXml, extractDiagramXML)
  ├── ChatPanel (components/chat-panel.tsx)
  │     ├── useChat (@ai-sdk/react)
  │     ├── useDiagram (contexts/diagram-context.tsx)
  │     ├── useDiagramToolHandlers (hooks/use-diagram-tool-handlers.ts)
  │     │     └── lib/utils (isMxCellXmlComplete, wrapWithMxFile)
  │     ├── useSessionManager (hooks/use-session-manager.ts)
  │     │     └── lib/session-storage (IndexedDB)
  │     ├── useModelConfig (hooks/use-model-config.ts)
  │     ├── useValidateDiagram (hooks/use-validate-diagram.ts)
  │     ├── useFileProcessor (lib/use-file-processor.tsx)
  │     │     └── lib/pdf-utils
  │     ├── useQuotaManager (lib/use-quota-manager.tsx)
  │     └── ChatMessageDisplay → ToolCallCard / ValidationCard
  └── DictionaryProvider (hooks/use-dictionary.ts)
        └── lib/i18n/dictionaries
```

### 7.2 API 路由依赖

```
/api/chat/route.ts
  ├── lib/ai-providers (getAIModel)
  │     ├── @ai-sdk/amazon-bedrock
  │     ├── @ai-sdk/anthropic
  │     ├── @ai-sdk/openai
  │     ├── @ai-sdk/google
  │     ├── @ai-sdk/azure
  │     ├── @ai-sdk/deepseek
  │     ├── @ai-sdk/gateway
  │     ├── @openrouter/ai-sdk-provider
  │     ├── ollama-ai-provider-v2
  │     └── @aws-sdk/credential-providers
  ├── lib/system-prompts (getSystemPrompt)
  ├── lib/chat-helpers (validateFileParts, isMinimalDiagram)
  ├── lib/cached-responses (findCachedResponse)
  ├── lib/dynamo-quota-manager (checkAndIncrementRequest)
  ├── lib/server-model-config (findServerModelById)
  ├── lib/langfuse (getTelemetryConfig)
  ├── lib/user-id (getUserIdFromRequest)
  ├── ai (streamText, createUIMessageStream)
  ├── jsonrepair (修复截断 JSON)
  └── zod (工具参数 Schema)
```

### 7.3 外部服务依赖

| 服务 | 用途 | 必需 |
|------|------|------|
| AI Provider API | LLM 推理 | ✅ |
| Draw.io Embed | 图表渲染 | ✅ (CDN) |
| DynamoDB | 配额管理 | ❌ (可选) |
| Langfuse | 可观测性 | ❌ (可选) |
| IndexedDB | 会话持久化 | ✅ (浏览器) |

---

## 8. AI Provider 体系

### 8.1 支持的 Provider

| Provider | SDK | 默认 Base URL | 认证方式 |
|----------|-----|---------------|----------|
| AWS Bedrock | `@ai-sdk/amazon-bedrock` | - | IAM Role / Access Key |
| OpenAI | `@ai-sdk/openai` | `api.openai.com/v1` | API Key |
| Anthropic | `@ai-sdk/anthropic` | `api.anthropic.com/v1` | API Key |
| Google | `@ai-sdk/google` | `generativelanguage.googleapis.com` | API Key |
| Vertex AI | `@ai-sdk/google-vertex` | - | API Key (Express Mode) |
| Azure | `@ai-sdk/azure` | `{resource}.openai.azure.com` | API Key |
| Ollama | `ollama-ai-provider-v2` | `ollama.com/api` | 可选 |
| OpenRouter | `@openrouter/ai-sdk-provider` | `openrouter.ai/api/v1` | API Key |
| DeepSeek | `@ai-sdk/deepseek` | `api.deepseek.com/v1` | API Key |
| SiliconFlow | `@ai-sdk/openai` (兼容) | `api.siliconflow.cn/v1` | API Key |
| SGLang | `@ai-sdk/openai` (兼容) | `127.0.0.1:8000/v1` | API Key |
| AI Gateway | `@ai-sdk/gateway` | `ai-gateway.vercel.sh` | API Key / OIDC |
| EdgeOne | `@ai-sdk/openai` (兼容) | `/api/edgeai` | Cookie |
| Doubao | `@ai-sdk/openai` / `@ai-sdk/deepseek` | `ark.cn-beijing.volces.com` | API Key |
| ModelScope | `@ai-sdk/openai` (兼容) | `api-inference.modelscope.cn/v1` | API Key |
| GLM | `@ai-sdk/openai` (兼容) | `open.bigmodel.cn/api/paas/v4` | API Key |
| Qwen | `@ai-sdk/openai` (兼容) | `dashscope.aliyuncs.com` | API Key |
| Kimi | `@ai-sdk/openai` (兼容) | `api.moonshot.cn/v1` | API Key |
| Qiniu | `@ai-sdk/openai` (兼容) | `api.qnaigc.com/v1` | API Key |
| MiniMax | `@ai-sdk/anthropic` / `@ai-sdk/openai` | `api.minimaxi.com/anthropic` | API Key |
| Novita | `@ai-sdk/openai` (兼容) | `api.novita.ai/openai` | API Key |

### 8.2 Provider 选择优先级

1. 客户端覆盖 (请求头 `x-ai-provider` + `x-ai-api-key`)
2. 环境变量 `AI_PROVIDER`
3. 自动检测 (扫描已配置的 API Key)

### 8.3 推理/思考配置

| Provider | 配置项 | 环境变量 |
|----------|--------|----------|
| OpenAI | reasoningEffort / reasoningSummary | `OPENAI_REASONING_EFFORT` / `OPENAI_REASONING_SUMMARY` |
| Anthropic | thinking (type + budgetTokens) | `ANTHROPIC_THINKING_TYPE` / `ANTHROPIC_THINKING_BUDGET_TOKENS` |
| Google | thinkingConfig (budget/level) | `GOOGLE_THINKING_BUDGET` / `GOOGLE_THINKING_LEVEL` |
| Vertex AI | thinkingConfig | `GOOGLE_VERTEX_THINKING_BUDGET` / `GOOGLE_VERTEX_THINKING_LEVEL` |
| Azure | reasoningEffort / reasoningSummary | `AZURE_REASONING_EFFORT` / `AZURE_REASONING_SUMMARY` |
| Bedrock | reasoningConfig (budget/effort) | `BEDROCK_REASONING_BUDGET_TOKENS` / `BEDROCK_REASONING_EFFORT` |
| Ollama | think: true | `OLLAMA_ENABLE_THINKING` |

---

## 9. 项目运行方式

### 9.1 开发模式

```bash
# 1. 安装依赖
npm install

# 2. 配置环境变量
cp env.example .env.local
# 编辑 .env.local，至少配置一个 AI Provider

# 3. 启动开发服务器 (Turbopack)
npm run dev
# 访问 http://localhost:6002
```

### 9.2 生产构建

```bash
# 构建 Next.js standalone 产物
npm run build

# 启动生产服务器
npm run start
# 访问 http://localhost:6001
```

### 9.3 Electron 桌面端

```bash
# 开发模式
npm run electron:dev

# 构建 + 打包
npm run dist          # 全平台
npm run dist:mac      # macOS
npm run dist:win      # Windows
npm run dist:linux    # Linux
```

### 9.4 Docker

```bash
# 使用 Docker Compose
docker compose up -d

# 或手动构建
docker build -t next-ai-draw-io .
docker run -p 3000:3000 --env-file .env.local next-ai-draw-io
```

### 9.5 Cloudflare Workers

```bash
npm run preview   # 本地预览
npm run deploy    # 部署到 Cloudflare
```

### 9.6 MCP Server

```bash
# 直接运行
npx @next-ai-drawio/mcp-server@latest

# 或在 Claude Desktop 配置
{
  "mcpServers": {
    "drawio": {
      "command": "npx",
      "args": ["@next-ai-drawio/mcp-server@latest"]
    }
  }
}
```

---

## 10. 部署方式

| 平台 | 配置文件 | 说明 |
|------|----------|------|
| Vercel | `vercel.json` | 一键部署，需在 Dashboard 配置环境变量 |
| Cloudflare Workers | `wrangler.jsonc` + `open-next.config.ts` | 使用 OpenNext 适配器 |
| Docker | `Dockerfile` + `docker-compose.yml` | 多阶段构建，standalone 模式 |
| EdgeOne Pages | `edgeone.json` | 腾讯云 EdgeOne Pages |
| Electron | `electron/electron-builder.yml` | 桌面应用打包分发 |
| 自托管 | - | `npm run build` + `npm run start`，支持子目录部署 |

---

## 11. 测试体系

### 11.1 单元测试 (Vitest)

**配置**: `vitest.config.mts`  
**命令**: `npm test`

| 测试文件 | 覆盖模块 |
|----------|----------|
| `ai-providers.test.ts` | AI Provider 工厂 |
| `cached-responses.test.ts` | 缓存响应 |
| `chat-helpers.test.ts` | 聊天辅助函数 |
| `diagram-validator.test.ts` | 图表验证器 |
| `server-model-config.test.ts` | 服务端模型配置 |
| `template-storage.test.ts` | 模板存储 |
| `utils.test.ts` | 通用工具函数 |

### 11.2 E2E 测试 (Playwright)

**配置**: `playwright.config.ts`  
**命令**: `npm run test:e2e`

| 测试文件 | 覆盖场景 |
|----------|----------|
| `chat.spec.ts` | 聊天交互 |
| `diagram-generation.spec.ts` | 图表生成 |
| `copy-paste.spec.ts` | 复制粘贴 |
| `error-handling.spec.ts` | 错误处理 |
| `file-upload.spec.ts` | 文件上传 |
| `history.spec.ts` | 历史记录 |
| `iframe-interaction.spec.ts` | iframe 交互 |
| `keyboard.spec.ts` | 键盘操作 |
| `language.spec.ts` | 语言切换 |
| `model-config.spec.ts` | 模型配置 |
| `multi-turn.spec.ts` | 多轮对话 |
| `save.spec.ts` | 保存功能 |
| `settings.spec.ts` | 设置功能 |
| `smoke.spec.ts` | 冒烟测试 |
| `theme.spec.ts` | 主题切换 |
| `upload.spec.ts` | 上传功能 |

### 11.3 代码质量

| 工具 | 配置文件 | 命令 |
|------|----------|------|
| Biome (Lint + Format) | `biome.json` | `npm run lint` / `npm run format` |
| ESLint | `.eslintrc.json` | 集成在 CI 中 |
| Husky | `.husky/pre-commit` | Git 提交前自动格式化 |
| lint-staged | `package.json` | 仅检查暂存文件 |
| TypeScript | `tsconfig.json` | 类型检查 |

---

## 附录: 环境变量速查

| 变量 | 必需 | 说明 |
|------|------|------|
| `AI_PROVIDER` | ❌* | AI Provider 名称 (*多 Provider 时必需) |
| `AI_MODEL` | ✅ | 模型 ID |
| `OPENAI_API_KEY` | ❌ | OpenAI API Key |
| `ANTHROPIC_API_KEY` | ❌ | Anthropic API Key |
| `GOOGLE_GENERATIVE_AI_API_KEY` | ❌ | Google AI API Key |
| `AWS_ACCESS_KEY_ID` | ❌ | AWS Bedrock 凭证 |
| `AWS_SECRET_ACCESS_KEY` | ❌ | AWS Bedrock 凭证 |
| `AZURE_API_KEY` | ❌ | Azure OpenAI API Key |
| `DEEPSEEK_API_KEY` | ❌ | DeepSeek API Key |
| `OPENROUTER_API_KEY` | ❌ | OpenRouter API Key |
| `ACCESS_CODE_LIST` | ❌ | 访问码列表 (逗号分隔) |
| `DYNAMODB_QUOTA_TABLE` | ❌ | DynamoDB 配额表名 |
| `LANGFUSE_PUBLIC_KEY` | ❌ | Langfuse 公钥 |
| `LANGFUSE_SECRET_KEY` | ❌ | Langfuse 私钥 |
| `NEXT_PUBLIC_DRAWIO_BASE_URL` | ❌ | Draw.io 嵌入地址 |
| `NEXT_PUBLIC_BASE_PATH` | ❌ | 子目录部署路径 |
| `TEMPERATURE` | ❌ | AI 温度参数 |
| `MAX_OUTPUT_TOKENS` | ❌ | 最大输出 Token 数 |
