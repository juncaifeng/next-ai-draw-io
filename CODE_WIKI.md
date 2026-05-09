# Next AI Draw.io — Code Wiki

> **项目名称**: next-ai-draw-io
> **版本**: 0.4.15
> **许可证**: Apache-2.0
> **技术栈**: Next.js 16 + React 19 + TypeScript + Tailwind CSS 4 + Vercel AI SDK 6

---

## 目录

1. [项目定位 (核心理念)](#1-项目定位-核心理念)
2. [整体架构](#2-整体架构)
3. [目录结构](#3-目录结构)
4. [核心模块职责](#4-核心模块职责)
5. [关键类与函数说明](#5-关键类与函数说明)
6. [数据流与交互流程](#6-数据流与交互流程)
7. [依赖关系图](#7-依赖关系图)
8. [Agent 工具接口体系](#8-agent-工具接口体系)
9. [项目运行方式](#9-项目运行方式)
10. [部署方式](#10-部署方式)
11. [测试体系](#11-测试体系)

---

## 1. 项目定位 (核心理念)

### 1.1 当前定位的问题

> ❌ **错误的定位**: 「AI 驱动的图表创建工具」—— 强调 LLM 的能力，将 Agent 视为附属功能。

这个定位导致：
- System Prompt 过于复杂（~1900-4400 tokens），成为 Prompt 工程实验场
- MCP Server 被降级为「附加功能」
- 项目核心价值绑定在 Prompt 效果上，Prompt 退步 = 产品退步
- 工具接口缺乏标准化，Agent 难以可靠调用

### 1.2 正确的定位

> ✅ **正确的定位**: 「面向 Agent 的图表工具平台」—— 提供标准化的图表管理工具，让任何 Agent 都能可靠地创建、编辑、查询和导出图表。

这个定位的核心转变：

| 维度 | 错误定位 | 正确定位 |
|------|----------|----------|
| **核心价值** | Prompt 效果 | 工具可靠性 |
| **Agent 角色** | 附属功能 | 第一公民 (First-class Citizen) |
| **System Prompt** | ~2000 tokens 指令 | 最小必要说明 (~100-200 tokens) |
| **工具接口** | 自然语言友好 | 结构化、确定性 |
| **失败处理** | 重试 Prompt | 明确的错误码和恢复策略 |
| **评估指标** | 「图表好不好看」 | 「工具调用成功率」 |
| **Web UI** | 核心产品 | Agent 之外的消费者之一 |

### 1.3 架构哲学

```
┌─────────────────────────────────────────────────────────────────┐
│                     任意 Agent (Any Agent)                      │
│   Claude / Cursor / CoPilot / 自主 Agent / 工作流引擎 ...      │
└───────────────────────────────┬─────────────────────────────────┘
                                │ MCP Protocol / HTTP / WebSocket
                                ▼
┌─────────────────────────────────────────────────────────────────┐
│                 图表工具平台 (Diagram Tool Platform)              │
│                                                                 │
│   ┌─────────────────────────────────────────────────────────┐   │
│   │           标准化工具接口 (Standardized Tool API)       │   │
│   │   create / read / update / delete / export / history   │   │
│   └─────────────────────────────────────────────────────────┘   │
│                              │                                  │
│   ┌──────────────────────────┴──────────────────────────────┐   │
│   │              会话与状态管理层 (Session & State)          │   │
│   │   XML 存储 / 版本历史 / 并发控制 / 冲突解决              │   │
│   └────────────────────────────────────────────────────────┘   │
│                              │                                  │
│   ┌──────────────────────────┴──────────────────────────────┐   │
│   │              渲染与展示层 (Render & Display)             │   │
│   │   Draw.io 引擎 / SVG 导出 / 缩略图 / 预览               │   │
│   └────────────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────────────┘
                                ▲
                                │ Web UI (其中一个消费者)
                    ┌───────────┴───────────┐
                    │   用户直接操作界面      │
                    │   (非核心，但有价值)   │
                    └───────────────────────┘
```

**核心原则**：
1. **协议优先**: MCP 是第一公民，其他协议 (HTTP API) 作为补充
2. **工具确定性**: 每个工具调用有明确的成功/失败条件和错误码
3. **最小 Prompt**: System Prompt 只告诉 Agent 工具在哪、怎么用，不教它「怎么画图」
4. **状态隔离**: 每个 Agent/Session 有独立的图表上下文
5. **幂等性**: 相同调用产生相同结果（或明确的幂等错误）

---

## 2. 整体架构

```
┌─────────────────────────────────────────────────────────────────┐
│                    Agent 层 (Any Agent)                         │
│  ┌──────────┐  ┌──────────┐  ┌──────────┐  ┌──────────────┐  │
│  │ Claude   │  │ Cursor   │  │ CoPilot  │  │ Custom Agent │  │
│  │ Desktop  │  │ Composer │  │ 集成     │  │ (任意 LLM)   │  │
│  └────┬─────┘  └────┬─────┘  └────┬─────┘  └──────┬───────┘  │
└───────┼─────────────┼─────────────┼───────────────┼───────────┘
        │             │             │               │
        │ MCP         │ MCP         │ MCP           │ HTTP/MCP
        ▼             ▼             ▼               ▼
┌─────────────────────────────────────────────────────────────────┐
│                      MCP Server 层                              │
│  ┌────────────────────────────────────────────────────────────┐ │
│  │  MCP Protocol (StdioServerTransport)                     │ │
│  │  • start_session   → 启动会话，打开浏览器预览              │ │
│  │  • create_diagram  → 创建/全量替换图表                     │ │
│  │  • edit_diagram    → 增量编辑图表 (add/update/delete)    │ │
│  │  • get_diagram     → 查询当前图表 XML                      │ │
│  │  • export_diagram  → 导出为文件 (.drawio/.png/.svg)       │ │
│  │  • get_shape_library → 获取形状库文档                       │ │
│  └────────────────────────────────────────────────────────────┘ │
│                              │                                   │
│                    HTTP (可选，浏览器同步)                       │
│                              ▼                                   │
│  ┌────────────────────────────────────────────────────────────┐ │
│  │               嵌入式 HTTP 服务器 (Node.js)                   │ │
│  │  • 浏览器状态同步 (WebSocket/轮询)                          │ │
│  │  • 文件导出服务 (PNG/SVG base64 编码)                       │ │
│  │  • 独立运行模式 (不依赖 Next.js)                           │ │
│  └────────────────────────────────────────────────────────────┘ │
└─────────────────────────────────────────────────────────────────┘
                                │
                                ▼
┌─────────────────────────────────────────────────────────────────┐
│                      图表核心层 (lib/)                           │
│  ┌──────────────────┐  ┌──────────────────┐  ┌──────────────┐  │
│  │  XML 操作模块     │  │  会话管理模块     │  │ 验证/修复模块 │  │
│  │  • diagram-ops    │  │  • session-store │  │ • validate   │  │
│  │  • XML schema     │  │  • IndexedDB      │  │ • repair     │  │
│  └──────────────────┘  └──────────────────┘  └──────────────┘  │
└─────────────────────────────────────────────────────────────────┘
                                │
                                ▼
┌─────────────────────────────────────────────────────────────────┐
│                      渲染层 (Draw.io)                           │
│  ┌──────────────────┐  ┌──────────────────┐  ┌──────────────┐  │
│  │ react-drawio     │  │ 离线 Draw.io     │  │ SVG 导出    │  │
│  │ (Web 版本)       │  │ (Electron 内嵌)  │  │ 缩略图生成  │  │
│  └──────────────────┘  └──────────────────┘  └──────────────┘  │
└─────────────────────────────────────────────────────────────────┘
                                ▲
                                │ Web UI (消费者之一)
                    ┌───────────┴───────────┐
                    │                       │
                    │  Next.js App Router   │
                    │  (多语言/主题/配置)    │
                    └───────────────────────┘
```

---

## 3. 目录结构

```
next-ai-draw-io/
├── app/                          # Next.js App Router (Web UI 消费者)
│   ├── [lang]/                   # 国际化动态路由
│   │   ├── layout.tsx            # 根布局 (字体/SEO/Provider)
│   │   └── page.tsx              # 主页 (Draw.io + ChatPanel)
│   ├── api/                      # API 路由 (辅助功能)
│   │   ├── chat/route.ts         # ⚠️ Web UI 专用聊天接口
│   │   ├── config/route.ts       # 前端配置获取
│   │   ├── validate-diagram/     # VLM 验证 (Web UI 用)
│   │   ├── server-models/        # 服务端模型列表
│   │   ├── parse-url/            # URL 内容解析
│   │   ├── log-*/               # Langfuse 日志
│   │   └── verify-*/             # 访问码验证
│   └── globals.css
├── components/                   # React 组件 (Web UI 消费者)
│   ├── chat-panel.tsx            # 聊天面板
│   ├── chat/                     # 聊天子组件
│   └── ui/                       # 通用 UI (shadcn/ui)
├── contexts/
│   └── diagram-context.tsx        # 图表上下文 (前端状态)
├── hooks/                        # 自定义 Hooks
│   ├── use-diagram-tool-handlers.ts  # 工具处理 (前端用)
│   ├── use-session-manager.ts     # 会话管理
│   └── ...
├── lib/                          # ⭐ 图表核心层
│   ├── ai-providers.ts           # ⚠️ Web UI 专用 (MCP 不需要)
│   ├── system-prompts.ts          # ⚠️ Web UI 专用 (MCP 不需要)
│   ├── diagram-validator.ts       # XML 验证
│   ├── validation-schema.ts      # 验证 Schema
│   ├── session-storage.ts         # IndexedDB 会话存储
│   ├── utils.ts                   # 图表操作工具 (applyDiagramOperations)
│   └── ...
├── packages/
│   ├── mcp-server/               # ⭐⭐⭐ 核心：MCP Server
│   │   └── src/
│   │       ├── index.ts          # MCP 入口 (工具注册)
│   │       ├── http-server.ts    # 嵌入式 HTTP 服务器
│   │       ├── diagram-operations.ts  # 图表操作
│   │       ├── xml-validation.ts # XML 验证
│   │       ├── history.ts        # 操作历史
│   │       └── logger.ts         # 日志
│   └── claude-plugin/            # Claude Desktop 配置
├── electron/                     # Electron 桌面端
│   ├── main/                    # 主进程
│   ├── preload/                 # 预加载脚本
│   └── settings/                # 设置页面
├── edge-functions/              # Edge Functions (Cloudflare)
├── docs/                        # 文档
│   └── shape-libraries/        # draw.io 形状库文档
├── tests/                       # 测试
│   ├── e2e/                    # E2E 测试 (Playwright)
│   └── unit/                   # 单元测试 (Vitest)
├── public/                     # 静态资源
├── scripts/                    # 构建脚本
├── next.config.ts
├── package.json
├── Dockerfile
└── CODE_WIKI.md               # 本文档
```

---

## 4. 核心模块职责

### 4.1 MCP Server (packages/mcp-server/) — ⭐ 核心

这是项目的**真正核心**，为 Agent 提供标准化的图表工具接口。

#### `index.ts` — MCP 工具注册

| 工具名称 | 类型 | 说明 |
|----------|------|------|
| `start_session` | 无参数 | 启动会话，启动嵌入式 HTTP 服务器，打开浏览器预览 |
| `create_diagram` | 必需: `xml` | 创建新图表（全量替换），接受完整 mxGraphModel XML |
| `edit_diagram` | 必需: `operations[]` | 增量编辑，基于 ID 的 add/update/delete 操作 |
| `get_diagram` | 无参数 | 获取当前图表 XML（含浏览器最新状态） |
| `export_diagram` | 必需: `path`, 可选: `format` | 导出为文件 (.drawio/.png/.svg) |
| `get_shape_library` | 必需: `library` | 获取形状库文档 (aws4/azure2/gcp2 等) |

#### `diagram-operations.ts` — 图表操作引擎

```typescript
// 核心函数：applyDiagramOperations(xml, operations)
type DiagramOperation = {
  operation: "update" | "add" | "delete"
  cell_id: string
  new_xml?: string  // update/add 时必需
}

// 返回结果
type ApplyResult = {
  result: string    // 操作后的 XML
  errors: Array<{
    type: string
    cellId: string
    message: string
  }>
}
```

**设计原则**：
- **原子性**: 每个操作要么完全成功，要么报告具体错误
- **确定性**: 相同输入产生相同输出
- **可组合**: 批量操作一次提交
- **自动级联**: delete 操作自动删除子元素和关联边

#### `http-server.ts` — 嵌入式 HTTP 服务器

- 不依赖 Next.js，独立运行
- 提供浏览器同步接口（状态推送/拉取）
- 提供文件导出服务（base64 编码 PNG/SVG）
- 支持多会话管理

#### `xml-validation.ts` — XML 验证与修复

- 验证 mxGraphModel 结构完整性
- 自动修复常见问题：
  - 属性重复
  - 无效实体编码
  - 嵌套 mxCell 扁平化
  - ID 冲突检测

#### `history.ts` — 操作历史

- 每个操作前保存当前状态快照
- 支持回滚到任意历史版本
- 限制历史深度防止内存膨胀

### 4.2 图表核心层 (lib/)

#### `utils.ts` — 图表操作工具

| 函数 | 说明 |
|------|------|
| `applyDiagramOperations(xml, ops)` | 应用图表操作 |
| `validateAndFixXml(xml)` | 验证并修复 XML |
| `isMxCellXmlComplete(xml)` | 检查 XML 是否完整（截断检测） |
| `extractCompleteMxCells(xml)` | 提取完整 mxCell 元素 |
| `wrapWithMxFile(xml)` | 包装 mxCell 为完整 mxfile |
| `extractDiagramXML(svg)` | 从 SVG 提取图表 XML |
| `isRealDiagram(xml)` | 判断是否为真实图表（非空模板） |

#### `session-storage.ts` — 会话存储

- IndexedDB 持久化
- 数据库: `next-ai-drawio`，版本: 2
- 最大会话数: 50
- 支持迁移 (localStorage → IndexedDB)

### 4.3 Web UI 消费者 (app/ & components/)

> ⚠️ **重要**: Web UI 是平台的一个消费者，不是平台本身。

| 模块 | 说明 | 与 MCP 的关系 |
|------|------|---------------|
| `app/api/chat/route.ts` | 聊天接口 | Web UI 专用，MCP 不需要 |
| `lib/ai-providers.ts` | AI Provider | Web UI 专用，MCP 不需要 |
| `lib/system-prompts.ts` | System Prompt | Web UI 专用，MCP 不需要 |
| `components/chat-panel.tsx` | 聊天 UI | Web UI 专用 |
| `components/chat/` | 聊天子组件 | Web UI 专用 |
| `contexts/diagram-context.tsx` | 图表状态 | 与 MCP 共享核心逻辑 |

### 4.4 Electron 桌面端 (electron/)

- 内嵌 Draw.io 离线版本
- 提供离线图表工具能力
- 可作为 MCP Server 的运行环境

---

## 5. 关键类与函数说明

### 5.1 核心类型

#### `DiagramOperation` (MCP Server)

```typescript
interface DiagramOperation {
  operation: "update" | "add" | "delete"
  cell_id: string
  new_xml?: string  // update 和 add 操作必需
}

// 示例：添加一个矩形
{
  operation: "add",
  cell_id: "rect-1",
  new_xml: '<mxCell id="rect-1" value="Hello" style="rounded=1;" vertex="1" parent="1">' +
           '<mxGeometry x="100" y="100" width="120" height="60" as="geometry"/>' +
           '</mxCell>'
}

// 示例：更新标签
{
  operation: "update",
  cell_id: "3",
  new_xml: '<mxCell id="3" value="New Label" style="rounded=1;" vertex="1" parent="1">' +
           '<mxGeometry x="100" y="100" width="120" height="60" as="geometry"/>' +
           '</mxCell>'
}

// 示例：删除（子元素和边自动级联删除）
{ operation: "delete", cell_id: "container-1" }
```

#### `ApplyResult` (lib/utils.ts)

```typescript
interface ApplyResult {
  result: string  // 操作后的完整 XML
  errors: Array<{
    type: "not_found" | "invalid_xml" | "id_conflict" | "operation_failed"
    cellId: string
    message: string
  }>
}
```

### 5.2 MCP 工具接口

#### `start_session` — 启动会话

```typescript
// 输入: 无参数
// 输出: { content: [{ type: "text", text: "Session started..." }] }
// 副作用:
//   1. 启动嵌入式 HTTP 服务器
//   2. 创建会话记录
//   3. 打开浏览器预览窗口
```

#### `create_diagram` — 创建图表

```typescript
// 输入:
{ xml: string }  // 必需：完整 mxGraphModel XML

// XML 格式要求:
/*
<mxGraphModel>
  <root>
    <mxCell id="0"/>
    <mxCell id="1" parent="0"/>
    <mxCell id="2" value="Shape" style="..." vertex="1" parent="1">
      <mxGeometry x="100" y="100" width="120" height="60" as="geometry"/>
    </mxCell>
  </root>
</mxGraphModel>
*/

// 输出: { content: [{ type: "text", text: "Diagram created..." }] }
// 副作用: 全量替换当前图表（破坏性操作）
// 错误:
//   - "No active session" → 需要先调用 start_session
//   - "XML validation failed" → XML 格式错误
```

#### `edit_diagram` — 增量编辑

```typescript
// 输入:
{ operations: DiagramOperation[] }

// ⚠️ 重要: 调用前必须先调用 get_diagram
// 这是为了确保 Agent 拿到最新的图表状态

// 输出: { content: [{ type: "text", text: "Diagram edited..." }] }
// 副作用: 增量更新图表（保留现有元素）
// 错误:
//   - "No active session"
//   - "get_diagram must be called first" → 30s 内未调用 get_diagram
//   - "Operation failed" → 具体操作失败
```

#### `get_diagram` — 查询图表

```typescript
// 输入: 无参数
// 输出: { content: [{ type: "text", text: "Current diagram XML:\n\n<mxGraphModel>..." }] }
// 副作用: 更新内部缓存为浏览器最新状态
// 错误: "No active session"
// ⚠️ 必须定时调用以保持状态同步
```

#### `export_diagram` — 导出图表

```typescript
// 输入:
{
  path: string,           // 文件路径
  format?: "drawio" | "png" | "svg"  // 可选，默认从扩展名推断
}

// 输出: { content: [{ type: "text", text: "Exported to..." }] }
// 副作用: 创建文件
// 错误:
//   - "No active session"
//   - "Export timed out" → 浏览器未响应
```

---

## 6. 数据流与交互流程

### 6.1 Agent 调用流程（正确模式）

```
Agent: "创建一个用户认证流程图"

1. Agent 调用 start_session
   → MCP: 创建会话，启动 HTTP 服务器，打开浏览器

2. Agent 调用 create_diagram
   → MCP: 验证 XML，存储，通知浏览器更新
   → Browser: 渲染新图表
   → MCP: 返回成功

3. Agent: "添加一个登录按钮"
   → Agent 调用 get_diagram (获取最新状态)
   → MCP: 从浏览器同步最新 XML，返回给 Agent

4. Agent 调用 edit_diagram
   → MCP: 应用操作（add），验证，存储，通知浏览器
   → Browser: 更新图表
   → MCP: 返回成功

5. Agent 调用 export_diagram
   → MCP: 请求浏览器导出，返回文件
```

### 6.2 状态同步机制

```
┌─────────┐                    ┌──────────────┐                    ┌─────────┐
│  Agent  │ ──── MCP ────────▶│ HTTP Server  │◀─── HTTP ────────▶│ Browser │
│         │                    │              │                    │         │
│         │  get_diagram       │  同步状态     │                    │         │
│         │◀───────────────────│◀─────────────│◀──────────────────│         │
│         │                    │              │                    │         │
│         │  edit_diagram      │  推送更新     │                    │         │
│         │───────────────────▶│─────────────▶│                    │         │
│         │                    │              │                    │ 渲染更新 │
└─────────┘                    └──────────────┘                    └─────────┘
```

### 6.3 错误恢复流程

```
Agent 调用 edit_diagram
    │
    ▼
操作失败 (返回具体错误)
    │
    ├── cell_id not found
    │   └── Agent 调用 get_diagram，重新分析，修复 cell_id
    │
    ├── XML validation failed
    │   └── Agent 检查 new_xml 格式，修复后重试
    │
    ├── No active session
    │   └── Agent 调用 start_session，重新开始
    │
    └── Export timeout
        └── 检查浏览器是否打开，重新调用 export
```

---

## 7. 依赖关系图

### 7.1 MCP Server 依赖 (最小化)

```
packages/mcp-server/src/
├── index.ts              # MCP SDK (@modelcontextprotocol/sdk)
├── http-server.ts         # Node.js 内置 http/https
├── diagram-operations.ts  # 核心图表操作
│   └── xml-validation.ts  # XML 验证
├── history.ts             # 操作历史
├── logger.ts             # 日志
└── DOM polyfill (linkedom) # XML 解析 (Node.js 环境)
```

**注意**: MCP Server 不依赖：
- Next.js
- React
- Vercel AI SDK
- 任何 AI Provider
- Tailwind CSS

### 7.2 Web UI 消费者依赖

```
app/ & components/
├── Next.js App Router
├── React 19
├── react-drawio (Draw.io 集成)
├── Vercel AI SDK (@ai-sdk/react)
├── shadcn/ui 组件库
└── Tailwind CSS 4
```

### 7.3 Electron 依赖

```
electron/
├── electron (Chromium/Electron)
├── react-drawio (离线 Draw.io)
└── Next.js (可选，生产模式)
```

---

## 8. Agent 工具接口体系

### 8.1 工具层次

```
┌─────────────────────────────────────────────────────────────┐
│                    Level 1: 会话管理                         │
│  • start_session: 创建会话，启动预览                         │
│  • (隐式) 每个会话独立状态                                   │
└─────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────┐
│                    Level 2: 图表 CRUD                       │
│  • create_diagram: 创建（全量）                             │
│  • get_diagram: 读取（查询当前状态）                         │
│  • edit_diagram: 更新（增量 add/update/delete）             │
│  • export_diagram: 导出（保存到文件）                        │
└─────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────┐
│                    Level 3: 辅助工具                         │
│  • get_shape_library: 形状库参考文档                        │
│  • (隐式) diagram history: 历史版本                          │
└─────────────────────────────────────────────────────────────┘
```

### 8.2 XML Schema 参考

#### 最小有效图表

```xml
<mxGraphModel>
  <root>
    <mxCell id="0"/>
    <mxCell id="1" parent="0"/>
  </root>
</mxGraphModel>
```

#### 带形状的图表

```xml
<mxGraphModel>
  <root>
    <mxCell id="0"/>
    <mxCell id="1" parent="0"/>
    <mxCell id="2" value="矩形" style="rounded=1;fillColor=#dae8fc;strokeColor=#6c8ebf;" vertex="1" parent="1">
      <mxGeometry x="100" y="100" width="120" height="60" as="geometry"/>
    </mxCell>
    <mxCell id="3" value="" style="endArrow=classic;html=1;" edge="1" parent="1" source="2" target="4">
      <mxGeometry relative="1" as="geometry"/>
    </mxCell>
  </root>
</mxGraphModel>
```

#### 关键属性说明

| 属性 | 元素 | 说明 |
|------|------|------|
| `id` | mxCell | 唯一标识符，从 2 开始 (0 和 1 保留) |
| `parent` | mxCell | 父元素 ID，"1" 表示顶层 |
| `vertex` | mxCell | 值为 "1" 表示这是形状 |
| `edge` | mxCell | 值为 "1" 表示这是连接线 |
| `source` | mxCell (edge) | 起始形状 ID |
| `target` | mxCell (edge) | 目标形状 ID |
| `style` | mxCell | 样式定义，分号分隔 |
| `value` | mxCell | 显示文本，HTML 支持 |
| `as="geometry"` | mxGeometry | 几何属性 |
| `x/y/width/height` | mxGeometry | 位置和尺寸 |
| `relative="1"` | mxGeometry | 相对定位（用于边） |

### 8.3 形状库支持

| 库名称 | 内容 | 适用场景 |
|--------|------|----------|
| `aws4` | AWS 2025 图标 | AWS 架构图 |
| `azure2` | Azure 图标 | Azure 架构图 |
| `gcp2` | GCP 图标 | Google Cloud 架构图 |
| `alibaba_cloud` | 阿里云图标 | 阿里云架构图 |
| `kubernetes` | K8s 图标 | K8s 架构图 |
| `flowchart` | 流程图形状 | 通用流程图 |
| `bpmn` | BPMN 符号 | 业务流程图 |
| `basic` | 基础形状 | 通用图表 |

---

## 9. 项目运行方式

### 9.1 MCP Server 独立运行（推荐）

```bash
# 安装
npm install -g @next-ai-drawio/mcp-server

# 或使用 npx
npx @next-ai-drawio/mcp-server@latest

# 配置 Claude Desktop
# ~/.claude/settings.json 或 ~/.config/Claude/claude_desktop_config.json
{
  "mcpServers": {
    "drawio": {
      "command": "npx",
      "args": ["@next-ai-drawio/mcp-server@latest"]
    }
  }
}
```

### 9.2 Web UI 开发

```bash
npm install
cp env.example .env.local
npm run dev  # http://localhost:6002
```

### 9.3 Electron 桌面端

```bash
npm run electron:dev      # 开发
npm run dist               # 打包发布
```

### 9.4 Docker

```bash
docker compose up -d
```

---

## 10. 部署方式

| 平台 | 说明 | 适用场景 |
|------|------|----------|
| **MCP (独立)** | `npx @next-ai-drawio/mcp-server@latest` | Agent 集成的首选方式 |
| Vercel | Next.js 部署 | Web UI 托管 |
| Cloudflare | Edge Functions | 全球加速 |
| Docker | 容器化部署 | 自托管 |
| Electron | 桌面应用 | 离线使用 |
| EdgeOne Pages | 腾讯云 EdgeOne | 亚太加速 |

---

## 11. 测试体系

### 11.1 单元测试 (Vitest)

```bash
npm test
```

覆盖模块：
- `diagram-operations.test.ts` — 图表操作核心逻辑
- `xml-validation.test.ts` — XML 验证与修复
- `utils.test.ts` — 通用工具函数
- `session-storage.test.ts` — 会话存储

### 11.2 E2E 测试 (Playwright)

```bash
npm run test:e2e
```

覆盖场景：
- MCP 工具调用流程
- 浏览器状态同步
- 文件导出
- 会话管理

### 11.3 代码质量

| 工具 | 命令 | 说明 |
|------|------|------|
| Biome | `npm run lint` | Lint + Format |
| TypeScript | 内置 | 类型检查 |
| Husky | 自动 | Git hooks |

---

## 附录: 架构决策记录 (ADR)

### ADR-001: MCP 作为第一公民

**状态**: 已采纳  
**决策**: MCP Server 是项目的核心接口，Web UI 是消费者之一  
**理由**:
- MCP 协议被多个主流 Agent 支持 (Claude Desktop, Cursor, CoPilot)
- HTTP API 难以被非程序员 Agent 使用
- 标准化接口使项目更易于集成和测试
- 分离关注点：Agent 接口 ≠ 用户界面

### ADR-002: XML 操作而非 Prompt 生成

**状态**: 已采纳  
**决策**: 图表操作基于结构化 XML，而非自然语言 Prompt  
**理由**:
- **确定性**: 相同操作产生相同结果
- **可组合**: 操作可记录、回滚、测试
- **跨语言**: 任何能发送 HTTP/MCP 的 Agent 都可使用
- **性能**: 无需 LLM 推理即可操作图表

### ADR-003: 嵌入式 HTTP 服务器

**状态**: 已采纳  
**决策**: MCP Server 内嵌 HTTP 服务器用于浏览器同步  
**理由**:
- Draw.io 需要浏览器渲染
- 文件导出需要浏览器能力 (canvas → PNG)
- 无需部署额外的文件服务器
- 简化部署：一条命令启动全部

### ADR-004: 状态同步机制

**状态**: 已采纳  
**决策**: get_diagram 前置要求 + 30s 超时  
**理由**:
- 防止 Agent 基于过时状态操作导致数据丢失
- 30s 超时强制 Agent 定期同步
- 明确的工作流减少错误

### ADR-005: Web UI 定位

**状态**: 已采纳  
**决策**: Web UI 是平台的一个消费者，不是平台本身  
**理由**:
- 保持 MCP Server 独立性和最小依赖
- Web UI 可以被替换或扩展，不影响核心
- 允许多个 UI 消费者 (Web, Desktop, Mobile)
