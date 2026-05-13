# Diagram Tool Platform — Code Wiki

> **项目名称**: next-ai-draw-io (重构为 Diagram Tool Platform)
> **版本**: 0.4.15 → MCP Server 0.3.0
> **许可证**: Apache-2.0
> **技术栈**: Next.js 16 + React 19 + TypeScript + MCP SDK + Node.js 20

---

## 目录

1. [项目定位](#1-项目定位)
2. [架构概览](#2-架构概览)
3. [核心模块](#3-核心模块)
4. [MCP 工具接口](#4-mcp-工具接口)
5. [数据模型](#5-数据模型)
6. [目录结构](#6-目录结构)
7. [依赖关系](#7-依赖关系)
8. [运行方式](#8-运行方式)
9. [部署方式](#9-部署方式)

---

## 1. 项目定位

### 1.1 核心理念

> **「面向 Agent 的图表工具平台」** — 提供标准化的图表管理工具，让任何 Agent 都能可靠地创建、编辑、查询和导出图表。

### 1.2 设计原则

| 原则 | 说明 |
|------|------|
| **协议优先** | MCP 是第一公民，其他协议作为补充 |
| **工具确定性** | 每个工具调用有明确的成功/失败条件和错误码 |
| **状态隔离** | 每个 Agent/Session 有独立的图表上下文 |
| **幂等性** | 相同调用产生相同结果（或明确的幂等错误） |
| **最小依赖** | MCP Server 不依赖 Web UI、React、AI Provider |

### 1.3 架构转变

```
旧架构:                                    新架构:
┌─────────────────┐                        ┌─────────────────┐
│   Web UI        │                        │   Agent (Any)   │
│  (核心产品)     │                        │  Claude/Cursor  │
└────────┬────────┘                        └────────┬────────┘
         │                                          │
         ▼                                          ▼
┌─────────────────┐                        ┌─────────────────┐
│   Next.js       │                        │   MCP Server    │ ← 核心
│   + AI Provider │                        │   (独立运行)     │
└─────────────────┘                        └────────┬────────┘
                                                     │
         ┌───────────────────────────────────────────┤
         ▼                                           ▼
┌─────────────────┐                        ┌─────────────────┐
│  MCP Server     │                        │   Draw.io       │
│  (附属功能)     │                        │   (渲染引擎)     │
└─────────────────┘                        └─────────────────┘
```

---

## 2. 架构概览

```
┌─────────────────────────────────────────────────────────────────┐
│                         Agent 层                                 │
│  ┌─────────┐  ┌─────────┐  ┌─────────┐  ┌─────────────────┐  │
│  │ Claude  │  │ Cursor  │  │ CoPilot │  │ Custom Agent    │  │
│  │ Desktop │  │ Composer│  │         │  │ (任意 LLM)      │  │
│  └────┬────┘  └────┬────┘  └────┬────┘  └────────┬────────┘  │
└───────┼────────────┼────────────┼────────────────┼─────────────┘
        │            │            │                │
        └────────────┴────────────┴────────────────┘
                          │ MCP Protocol (Stdio)
                          ▼
┌─────────────────────────────────────────────────────────────────┐
│                    MCP Server (packages/mcp-server/)            │
│                                                                 │
│  ┌─────────────────────────────────────────────────────────┐   │
│  │                    工具接口层                             │   │
│  │  start_session / create_project / create_diagram /      │   │
│  │  get_diagram / update_diagram_xml / export_diagram ... │   │
│  └─────────────────────────────────────────────────────────┘   │
│                              │                                  │
│  ┌──────────────────────────┴──────────────────────────────┐   │
│  │                    业务逻辑层                             │   │
│  │  storage.ts (存储) / diagram-operations.ts (XML 操作)   │   │
│  │  xml-validation.ts (验证) / history.ts (历史)           │   │
│  └─────────────────────────────────────────────────────────┘   │
│                              │                                  │
│  ┌──────────────────────────┴──────────────────────────────┐   │
│  │                    HTTP 服务器层                         │   │
│  │  http-server.ts (浏览器同步 / 导出)                     │   │
│  └─────────────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────────────┘
                          │
                          │ HTTP / 打开浏览器
                          ▼
┌─────────────────────────────────────────────────────────────────┐
│                    Draw.io 渲染层                                │
│  ┌─────────────────┐  ┌─────────────────┐  ┌────────────────┐  │
│  │ Web 版本 (CDN)  │  │ Electron 内嵌    │  │ SVG/PNG 导出   │  │
│  └─────────────────┘  └─────────────────┘  └────────────────┘  │
└─────────────────────────────────────────────────────────────────┘
                          ▲
                          │ Web UI (消费者之一)
              ┌───────────┴───────────┐
              │   Next.js App Router   │
              │  (多语言/主题/配置)    │
              └───────────────────────┘
```

---

## 3. 核心模块

### 3.1 MCP Server 模块 (packages/mcp-server/src/)

| 文件 | 职责 |
|------|------|
| `index.ts` | MCP Server 入口，工具注册，生命周期管理 |
| `storage.ts` | 文件系统存储，管理 workspace/projects/diagrams |
| `types.ts` | TypeScript 类型定义 |
| `responses.ts` | MCP 响应格式辅助函数 |
| `diagram-operations.ts` | XML 图表操作 (add/update/delete) |
| `xml-validation.ts` | XML 验证与自动修复 |
| `history.ts` | 操作历史记录与回滚 |
| `http-server.ts` | 嵌入式 HTTP 服务器 (浏览器同步) |
| `logger.ts` | 日志记录 |

### 3.2 数据层级

```
Workspace
  └── ProjectGroup[] (分组)
        └── Project[] (项目)
              └── Diagram[] (图表文件)
                    ├── id, name, xml, version
                    ├── createdAt, updatedAt
                    └── thumbnail (可选)
```

---

## 4. MCP 工具接口

### 4.1 会话管理

| 工具 | 参数 | 说明 |
|------|------|------|
| `start_session` | 无 | 启动会话，打开浏览器预览 |

### 4.2 项目管理

| 工具 | 参数 | 说明 |
|------|------|------|
| `create_project` | name, description?, groupId? | 创建项目 |
| `list_projects` | 无 | 列出所有项目 |
| `get_project` | projectId | 获取项目详情 |
| `delete_project` | projectId | 删除项目 |

### 4.3 文件管理

| 工具 | 参数 | 说明 |
|------|------|------|
| `create_diagram` | projectId, name, xml? | 在项目中创建图表 |
| `list_diagrams` | projectId | 列出项目中所有图表 |
| `get_diagram` | projectId, diagramId | 获取图表详情和 XML |
| `delete_diagram` | projectId, diagramId | 删除图表 |

### 4.4 分组管理

| 工具 | 参数 | 说明 |
|------|------|------|
| `create_group` | name, description?, color? | 创建分组 |
| `list_groups` | 无 | 列出所有分组 |
| `delete_group` | groupId | 删除分组 |

### 4.5 图表操作

| 工具 | 参数 | 说明 |
|------|------|------|
| `open_diagram` | projectId, diagramId | 打开图表到浏览器 |
| `get_diagram_xml` | 无 | 获取当前图表 XML (同步浏览器状态) |
| `update_diagram_xml` | operations[] | 增量更新 (add/update/delete) |
| `replace_diagram_xml` | xml | 全量替换图表内容 |
| `export_diagram_file` | path, format? | 导出为文件 |

### 4.6 辅助工具

| 工具 | 参数 | 说明 |
|------|------|------|
| `get_shape_library` | library? | 获取形状库文档 |

### 4.7 工作流示例

```typescript
// 1. 启动会话
{ tool: "start_session" }

// 2. 创建项目
{ tool: "create_project", name: "API Documentation" }

// 3. 在项目中创建图表
{ tool: "create_diagram", projectId: "proj-xxx", name: "User Flow" }

// 4. 打开图表
{ tool: "open_diagram", projectId: "proj-xxx", diagramId: "diag-yyy" }

// 5. 获取当前 XML
{ tool: "get_diagram_xml" }

// 6. 增量更新
{
  tool: "update_diagram_xml",
  operations: [
    { operation: "add", cell_id: "rect-1", new_xml: "<mxCell .../>" },
    { operation: "add", cell_id: "edge-1", new_xml: "<mxCell .../>" }
  ]
}

// 7. 导出
{ tool: "export_diagram_file", path: "./output.drawio" }
```

---

## 5. 数据模型

### 5.1 类型定义 (types.ts)

```typescript
interface DiagramFile {
  id: string
  name: string
  xml: string
  createdAt: number
  updatedAt: number
  thumbnail?: string
  version: number
}

interface Project {
  id: string
  name: string
  description?: string
  groupId?: string
  diagrams: DiagramFile[]
  createdAt: number
  updatedAt: number
}

interface ProjectGroup {
  id: string
  name: string
  description?: string
  color?: string
  order: number
  createdAt: number
  updatedAt: number
}

interface Workspace {
  id: string
  groups: ProjectGroup[]
  projects: Project[]
  activeProjectId?: string
  activeDiagramId?: string
  createdAt: number
  updatedAt: number
}

interface DiagramOperation {
  operation: "update" | "add" | "delete"
  cell_id: string
  new_xml?: string
}
```

### 5.2 存储位置

- 默认位置: `~/.next-ai-drawio/data/workspace.json`
- 可通过环境变量 `DATA_DIR` 自定义

---

## 6. 目录结构

```
packages/mcp-server/
├── src/
│   ├── index.ts              # MCP Server 入口
│   ├── types.ts              # 类型定义
│   ├── storage.ts            # 文件系统存储
│   ├── responses.ts           # 响应辅助函数
│   ├── diagram-operations.ts  # XML 操作
│   ├── xml-validation.ts     # XML 验证
│   ├── history.ts            # 历史记录
│   ├── http-server.ts        # HTTP 服务器
│   └── logger.ts            # 日志
├── dist/                     # 编译输出
├── package.json
└── tsconfig.json
```

---

## 7. 依赖关系

### 7.1 MCP Server 依赖 (最小化)

```json
{
  "dependencies": {
    "@modelcontextprotocol/sdk": "^1.0.0",
    "linkedom": "^0.18.0",
    "open": "^10.0.0"
  },
  "devDependencies": {
    "@types/node": "^20.0.0",
    "typescript": "^5.0.0",
    "tsx": "^4.0.0"
  }
}
```

### 7.2 不依赖

- ❌ Next.js
- ❌ React
- ❌ Vercel AI SDK
- ❌ Tailwind CSS
- ❌ 任何 AI Provider API

---

## 8. 运行方式

### 8.1 直接运行

```bash
# 编译
cd packages/mcp-server
npm install
npm run build

# 运行
node dist/index.js

# 或使用 tsx (开发模式)
npx tsx src/index.ts
```

### 8.2 通过 npx

```bash
npx @next-ai-drawio/mcp-server@latest
```

### 8.3 Claude Desktop 配置

```json
{
  "mcpServers": {
    "diagram-platform": {
      "command": "npx",
      "args": ["@next-ai-drawio/mcp-server@latest"]
    }
  }
}
```

### 8.4 环境变量

| 变量 | 默认值 | 说明 |
|------|--------|------|
| `PORT` | 6002 | HTTP 服务器端口 |
| `DATA_DIR` | ~/.next-ai-drawio/data | 数据存储目录 |

---

## 9. 部署方式

### 9.1 独立部署

```bash
# 构建 Docker 镜像
docker build -t diagram-tool-platform -f packages/mcp-server/Dockerfile .

# 运行
docker run -p 6002:6002 diagram-tool-platform
```

### 9.2 作为 npm 包发布

```bash
# 发布
cd packages/mcp-server
npm publish
```

### 9.3 与 Next.js 集成

项目仍保留 Web UI 作为消费者之一，可通过以下方式集成：

```typescript
// 在 Next.js API Route 中调用 MCP Server
const result = await fetch('http://localhost:6002/mcp', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ tool: 'create_project', args: { name: 'My Project' } })
})
```

---

## 附录: 架构决策记录 (ADR)

### ADR-001: MCP 作为第一公民
**状态**: 已采纳  
**决策**: MCP Server 是项目的核心接口，Web UI 是消费者之一

### ADR-002: 项目-文件层级结构
**状态**: 已采纳  
**决策**: Workspace → Group → Project → Diagram 的层级结构支持多项目隔离

### ADR-003: 文件系统存储
**状态**: 已采纳  
**决策**: 使用 JSON 文件存储，简化部署，无需数据库

### ADR-004: 最小依赖原则
**状态**: 已采纳  
**决策**: MCP Server 不依赖 Web 技术栈，可独立运行和测试

### ADR-005: XML 操作而非 Prompt 生成
**状态**: 已采纳  
**决策**: 图表操作基于结构化 XML，而非自然语言 Prompt，确保确定性
