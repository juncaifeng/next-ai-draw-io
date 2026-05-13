#!/usr/bin/env node
/**
 * MCP Server for Diagram Tool Platform
 *
 * Provides standardized diagram management tools for AI agents.
 * Supports project organization, multi-diagram files, and group isolation.
 */

import { DOMParser } from "linkedom"
;(globalThis as any).DOMParser = DOMParser

class XMLSerializerPolyfill {
    serializeToString(node: any): string {
        if (node.outerHTML !== undefined) {
            return node.outerHTML
        }
        if (node.documentElement) {
            return node.documentElement.outerHTML
        }
        return ""
    }
}
;(globalThis as any).XMLSerializer = XMLSerializerPolyfill

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js"
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js"
import open from "open"
import { z } from "zod"
import {
    applyDiagramOperations,
    type DiagramOperation,
} from "./diagram-operations.js"
import { addHistory } from "./history.js"
import {
    getState,
    requestSync,
    setState,
    shutdown,
    startHttpServer,
    waitForSync,
} from "./http-server.js"
import { log } from "./logger.js"
import { validateAndFixXml } from "./xml-validation.js"
import {
    getDiagram,
    updateDiagram,
    setActiveDiagram,
    getEmptyDiagramXml,
} from "./storage.js"

const config = {
    port: parseInt(process.env.PORT || "6002", 10),
}

interface Session {
    id: string
    projectId?: string
    diagramId?: string
    lastGetDiagramTime: number
}

let currentSession: Session | null = null

const server = new McpServer({
    name: "diagram-tool-platform",
    version: "0.3.0",
})

server.prompt(
    "diagram-workflow",
    "Guidelines for managing diagrams with projects",
    () => ({
        messages: [
            {
                role: "user",
                content: {
                    type: "text",
                    text: `# Diagram Tool Platform Workflow

## Organization Hierarchy
1. Groups → organize projects by category
2. Projects → contain multiple related diagrams
3. Diagrams → individual draw.io files

## Creating a New Diagram
1. Create or select a project: list_projects / create_project
2. Create a diagram: create_diagram (projectId, name)
3. Open in browser: open_diagram (projectId, diagramId)

## Editing a Diagram
1. Open: open_diagram (projectId, diagramId)
2. Get content: get_diagram_xml (syncs with browser)
3. Edit: update_diagram_xml (add/update/delete cells)

## Grouping Projects
1. Create group: create_group
2. Add project to group: update_project (groupId)

## Best Practices
- Always open a diagram before editing to sync state
- Use descriptive names for projects and diagrams
- Group related diagrams in the same project`,
                },
            },
        ],
    }),
)

server.registerTool(
    "start_session",
    {
        description:
            "Start a new session and open the browser for real-time preview. " +
            "This initializes the platform and opens a browser window with draw.io.",
        inputSchema: z.object({}),
    },
    async () => {
        try {
            const port = await startHttpServer(config.port)
            const sessionId = `session-${Date.now().toString(36)}-${Math.random().toString(36).substring(2, 8)}`
            currentSession = {
                id: sessionId,
                lastGetDiagramTime: 0,
            }

            const browserUrl = `http://localhost:${port}?mcp=${sessionId}`
            await open(browserUrl)

            log.info(`Session started ${sessionId}, browser at ${browserUrl}`)

            return {
                content: [
                    {
                        type: "text",
                        text: `Session started!\n\nSession ID: ${sessionId}\nBrowser URL: ${browserUrl}\n\nUse list_projects to see existing projects, or create a new one.`,
                    },
                ],
            }
        } catch (error) {
            const message = error instanceof Error ? error.message : String(error)
            log.error("start_session failed:", message)
            return {
                content: [{ type: "text", text: `Error: ${message}` }],
                isError: true,
            }
        }
    },
)

server.registerTool(
    "create_project",
    {
        description: `Create a new project to organize diagrams.`,
        inputSchema: z.object({
            name: z.string().describe("Name of the project"),
            description: z.string().optional().describe("Optional description"),
            groupId: z.string().optional().describe("Optional group ID"),
        }),
    },
    async ({ name, description, groupId }) => {
        try {
            const { createProject } = await import("./storage.js")
            const project = await createProject({ name, description, groupId })
            return {
                content: [
                    {
                        type: "text",
                        text: `Project created!\n\nID: ${project.id}\nName: ${project.name}\nDiagrams: 0`,
                    },
                ],
            }
        } catch (error) {
            const message = error instanceof Error ? error.message : String(error)
            return { content: [{ type: "text", text: `Error: ${message}` }], isError: true }
        }
    },
)

server.registerTool(
    "list_projects",
    {
        description: "List all projects in the workspace.",
        inputSchema: z.object({}),
    },
    async () => {
        try {
            const { listProjects } = await import("./storage.js")
            const projects = await listProjects()
            if (projects.length === 0) {
                return { content: [{ type: "text", text: "No projects found." }] }
            }
            const lines = [`Found ${projects.length} project(s):\n`]
            for (const p of projects) {
                lines.push(`- ${p.name} (ID: ${p.id})`)
                lines.push(`  Diagrams: ${p.diagrams.length}`)
            }
            return { content: [{ type: "text", text: lines.join("\n") }] }
        } catch (error) {
            const message = error instanceof Error ? error.message : String(error)
            return { content: [{ type: "text", text: `Error: ${message}` }], isError: true }
        }
    },
)

server.registerTool(
    "get_project",
    {
        description: "Get details of a specific project.",
        inputSchema: z.object({
            projectId: z.string().describe("The ID of the project"),
        }),
    },
    async ({ projectId }) => {
        try {
            const { getProject } = await import("./storage.js")
            const project = await getProject(projectId)
            if (!project) {
                return { content: [{ type: "text", text: `Project not found: ${projectId}` }], isError: true }
            }
            const lines = [
                `Project: ${project.name}`,
                `ID: ${project.id}`,
                `Diagrams: ${project.diagrams.length}`,
            ]
            for (const d of project.diagrams) {
                lines.push(`  - ${d.name} (${d.id})`)
            }
            return { content: [{ type: "text", text: lines.join("\n") }] }
        } catch (error) {
            const message = error instanceof Error ? error.message : String(error)
            return { content: [{ type: "text", text: `Error: ${message}` }], isError: true }
        }
    },
)

server.registerTool(
    "delete_project",
    {
        description: "Delete a project and all its diagrams.",
        inputSchema: z.object({
            projectId: z.string().describe("The ID of the project to delete"),
        }),
    },
    async ({ projectId }) => {
        try {
            const { deleteProject } = await import("./storage.js")
            const success = await deleteProject(projectId)
            if (!success) {
                return { content: [{ type: "text", text: `Project not found: ${projectId}` }], isError: true }
            }
            return { content: [{ type: "text", text: `Project deleted: ${projectId}` }] }
        } catch (error) {
            const message = error instanceof Error ? error.message : String(error)
            return { content: [{ type: "text", text: `Error: ${message}` }], isError: true }
        }
    },
)

server.registerTool(
    "create_diagram",
    {
        description: "Create a new diagram in a project.",
        inputSchema: z.object({
            projectId: z.string().describe("The project ID"),
            name: z.string().describe("Name of the diagram"),
            xml: z.string().optional().describe("Optional initial XML"),
        }),
    },
    async ({ projectId, name, xml }) => {
        try {
            const { createDiagram } = await import("./storage.js")
            const diagram = await createDiagram(projectId, { name, xml })
            if (!diagram) {
                return { content: [{ type: "text", text: `Project not found: ${projectId}` }], isError: true }
            }
            return {
                content: [
                    {
                        type: "text",
                        text: `Diagram created!\n\nID: ${diagram.id}\nName: ${diagram.name}\nProject: ${projectId}`,
                    },
                ],
            }
        } catch (error) {
            const message = error instanceof Error ? error.message : String(error)
            return { content: [{ type: "text", text: `Error: ${message}` }], isError: true }
        }
    },
)

server.registerTool(
    "list_diagrams",
    {
        description: "List all diagrams in a project.",
        inputSchema: z.object({
            projectId: z.string().describe("The project ID"),
        }),
    },
    async ({ projectId }) => {
        try {
            const { listDiagrams } = await import("./storage.js")
            const diagrams = await listDiagrams(projectId)
            if (diagrams.length === 0) {
                return { content: [{ type: "text", text: "No diagrams in this project." }] }
            }
            const lines = [`Found ${diagrams.length} diagram(s):\n`]
            for (const d of diagrams) {
                lines.push(`- ${d.name} (ID: ${d.id})`)
            }
            return { content: [{ type: "text", text: lines.join("\n") }] }
        } catch (error) {
            const message = error instanceof Error ? error.message : String(error)
            return { content: [{ type: "text", text: `Error: ${message}` }], isError: true }
        }
    },
)

server.registerTool(
    "get_diagram",
    {
        description: "Get the full XML content of a diagram.",
        inputSchema: z.object({
            projectId: z.string().describe("The project ID"),
            diagramId: z.string().describe("The diagram ID"),
        }),
    },
    async ({ projectId, diagramId }) => {
        try {
            const diagram = await getDiagram(projectId, diagramId)
            if (!diagram) {
                return { content: [{ type: "text", text: `Diagram not found: ${diagramId}` }], isError: true }
            }
            return {
                content: [
                    {
                        type: "text",
                        text: `Diagram: ${diagram.name}\nID: ${diagram.id}\n\nXML:\n\n${diagram.xml}`,
                    },
                ],
            }
        } catch (error) {
            const message = error instanceof Error ? error.message : String(error)
            return { content: [{ type: "text", text: `Error: ${message}` }], isError: true }
        }
    },
)

server.registerTool(
    "delete_diagram",
    {
        description: "Delete a diagram from a project.",
        inputSchema: z.object({
            projectId: z.string().describe("The project ID"),
            diagramId: z.string().describe("The diagram ID"),
        }),
    },
    async ({ projectId, diagramId }) => {
        try {
            const { deleteDiagram } = await import("./storage.js")
            const success = await deleteDiagram(projectId, diagramId)
            if (!success) {
                return { content: [{ type: "text", text: `Diagram not found: ${diagramId}` }], isError: true }
            }
            return { content: [{ type: "text", text: `Diagram deleted: ${diagramId}` }] }
        } catch (error) {
            const message = error instanceof Error ? error.message : String(error)
            return { content: [{ type: "text", text: `Error: ${message}` }], isError: true }
        }
    },
)

server.registerTool(
    "create_group",
    {
        description: "Create a new group to organize projects.",
        inputSchema: z.object({
            name: z.string().describe("Name of the group"),
            description: z.string().optional().describe("Optional description"),
            color: z.string().optional().describe("Optional color hex"),
        }),
    },
    async ({ name, description, color }) => {
        try {
            const { createGroup } = await import("./storage.js")
            const group = await createGroup({ name, description, color })
            return {
                content: [
                    {
                        type: "text",
                        text: `Group created!\n\nID: ${group.id}\nName: ${group.name}`,
                    },
                ],
            }
        } catch (error) {
            const message = error instanceof Error ? error.message : String(error)
            return { content: [{ type: "text", text: `Error: ${message}` }], isError: true }
        }
    },
)

server.registerTool(
    "list_groups",
    {
        description: "List all groups in the workspace.",
        inputSchema: z.object({}),
    },
    async () => {
        try {
            const { listGroups } = await import("./storage.js")
            const groups = await listGroups()
            if (groups.length === 0) {
                return { content: [{ type: "text", text: "No groups found." }] }
            }
            const lines = [`Found ${groups.length} group(s):\n`]
            for (const g of groups) {
                lines.push(`- ${g.name} (ID: ${g.id})`)
            }
            return { content: [{ type: "text", text: lines.join("\n") }] }
        } catch (error) {
            const message = error instanceof Error ? error.message : String(error)
            return { content: [{ type: "text", text: `Error: ${message}` }], isError: true }
        }
    },
)

server.registerTool(
    "delete_group",
    {
        description: "Delete a group.",
        inputSchema: z.object({
            groupId: z.string().describe("The group ID to delete"),
        }),
    },
    async ({ groupId }) => {
        try {
            const { deleteGroup } = await import("./storage.js")
            const success = await deleteGroup(groupId)
            if (!success) {
                return { content: [{ type: "text", text: `Group not found: ${groupId}` }], isError: true }
            }
            return { content: [{ type: "text", text: `Group deleted: ${groupId}` }] }
        } catch (error) {
            const message = error instanceof Error ? error.message : String(error)
            return { content: [{ type: "text", text: `Error: ${message}` }], isError: true }
        }
    },
)

server.registerTool(
    "open_diagram",
    {
        description: "Open a diagram in the browser for editing.",
        inputSchema: z.object({
            projectId: z.string().describe("The project ID"),
            diagramId: z.string().describe("The diagram ID"),
        }),
    },
    async ({ projectId, diagramId }) => {
        try {
            const diagram = await getDiagram(projectId, diagramId)
            if (!diagram) {
                return { content: [{ type: "text", text: `Diagram not found: ${diagramId}` }], isError: true }
            }

            if (currentSession) {
                currentSession.projectId = projectId
                currentSession.diagramId = diagramId
                currentSession.lastGetDiagramTime = Date.now()
            }

            await setActiveDiagram(projectId, diagramId)
            setState(currentSession?.id || "default", diagram.xml)

            const state = getState(currentSession?.id || "default")
            if (state) {
                state.projectId = projectId
                state.diagramId = diagramId
            }

            log.info(`Opened diagram ${diagram.id} in project ${projectId}`)

            return {
                content: [
                    {
                        type: "text",
                        text: `Diagram opened!\n\nName: ${diagram.name}\nID: ${diagram.id}\nProject: ${projectId}\nContent length: ${diagram.xml.length} chars\n\nThe diagram is now visible in your browser.`,
                    },
                ],
            }
        } catch (error) {
            const message = error instanceof Error ? error.message : String(error)
            return { content: [{ type: "text", text: `Error: ${message}` }], isError: true }
        }
    },
)

server.registerTool(
    "get_diagram_xml",
    {
        description: "Get the current diagram XML content.",
        inputSchema: z.object({}),
    },
    async () => {
        try {
            if (!currentSession?.projectId || !currentSession?.diagramId) {
                return { content: [{ type: "text", text: "No diagram is open. Use open_diagram first." }] }
            }

            const syncRequested = requestSync(currentSession.id)
            if (syncRequested) {
                const synced = await waitForSync(currentSession.id)
                if (!synced) {
                    log.warn("get_diagram_xml: sync timeout")
                }
            }

            currentSession.lastGetDiagramTime = Date.now()

            const browserState = getState(currentSession.id)
            let xml = ""
            if (browserState?.xml) {
                xml = browserState.xml
                await updateDiagram(currentSession.projectId, {
                    diagramId: currentSession.diagramId,
                    xml,
                })
            } else {
                const diagram = await getDiagram(currentSession.projectId, currentSession.diagramId)
                xml = diagram?.xml || getEmptyDiagramXml()
            }

            return { content: [{ type: "text", text: `Current diagram XML:\n\n${xml}` }] }
        } catch (error) {
            const message = error instanceof Error ? error.message : String(error)
            return { content: [{ type: "text", text: `Error: ${message}` }], isError: true }
        }
    },
)

server.registerTool(
    "update_diagram_xml",
    {
        description: "Update the diagram content using cell operations.",
        inputSchema: z.object({
            operations: z.array(
                z.object({
                    operation: z.enum(["update", "add", "delete"]),
                    cell_id: z.string(),
                    new_xml: z.string().optional(),
                }),
            ),
        }),
    },
    async ({ operations }) => {
        try {
            if (!currentSession?.projectId || !currentSession?.diagramId) {
                return { content: [{ type: "text", text: "No diagram is open. Use open_diagram first." }], isError: true }
            }

            const timeSinceGet = Date.now() - currentSession.lastGetDiagramTime
            if (timeSinceGet > 30000) {
                return {
                    content: [{ type: "text", text: "You must call get_diagram_xml first before update_diagram_xml." }],
                    isError: true,
                }
            }

            const browserState = getState(currentSession.id)
            let currentXml = browserState?.xml || ""
            if (!currentXml) {
                const diagram = await getDiagram(currentSession.projectId, currentSession.diagramId)
                currentXml = diagram?.xml || getEmptyDiagramXml()
            }

            if (currentXml) {
                addHistory(currentSession.id, currentXml, browserState?.svg || "")
            }

            const validatedOps = operations.map((op) => {
                if (op.new_xml) {
                    const { valid, fixed, fixes } = validateAndFixXml(op.new_xml)
                    if (fixed) {
                        log.info(`Operation ${op.operation} ${op.cell_id}: XML auto-fixed: ${fixes.join(", ")}`)
                        return { ...op, new_xml: fixed }
                    }
                }
                return op
            })

            const { result, errors } = applyDiagramOperations(
                currentXml,
                validatedOps as DiagramOperation[],
            )

            await updateDiagram(currentSession.projectId, {
                diagramId: currentSession.diagramId,
                xml: result,
            })

            setState(currentSession.id, result)
            addHistory(currentSession.id, result, "")

            log.info(`Diagram updated with ${operations.length} operation(s)`)

            let msg = `Diagram updated successfully!\n\nApplied ${operations.length} operation(s).`
            if (errors.length > 0) {
                msg += `\n\nWarnings:\n${errors.map((e) => `- ${e.type} ${e.cellId}: ${e.message}`).join("\n")}`
            }

            return { content: [{ type: "text", text: msg }] }
        } catch (error) {
            const message = error instanceof Error ? error.message : String(error)
            return { content: [{ type: "text", text: `Error: ${message}` }], isError: true }
        }
    },
)

server.registerTool(
    "replace_diagram_xml",
    {
        description: "Replace the entire diagram content.",
        inputSchema: z.object({
            xml: z.string().describe("Complete mxGraphModel XML content"),
        }),
    },
    async ({ xml }) => {
        try {
            if (!currentSession?.projectId || !currentSession?.diagramId) {
                return { content: [{ type: "text", text: "No diagram is open. Use open_diagram first." }], isError: true }
            }

            let fixedXml = xml
            const { valid, error, fixed, fixes } = validateAndFixXml(fixedXml)
            if (fixed) {
                fixedXml = fixed
                log.info(`XML auto-fixed: ${fixes.join(", ")}`)
            }
            if (!valid && error) {
                return { content: [{ type: "text", text: `XML validation failed: ${error}` }], isError: true }
            }

            const browserState = getState(currentSession.id)
            if (currentSession && browserState?.xml) {
                addHistory(currentSession.id, browserState.xml, browserState.svg || "")
            }

            await updateDiagram(currentSession!.projectId, {
                diagramId: currentSession!.diagramId,
                xml: fixedXml,
            })

            setState(currentSession!.id, fixedXml)
            addHistory(currentSession!.id, fixedXml, "")

            log.info(`Diagram replaced, ${fixedXml.length} chars`)

            return {
                content: [{ type: "text", text: `Diagram replaced successfully!\n\nContent length: ${fixedXml.length} chars` }],
            }
        } catch (error) {
            const message = error instanceof Error ? error.message : String(error)
            return { content: [{ type: "text", text: `Error: ${message}` }], isError: true }
        }
    },
)

server.registerTool(
    "export_diagram_file",
    {
        description: "Export the current diagram to a file.",
        inputSchema: z.object({
            path: z.string().describe("File path to save"),
            format: z.enum(["drawio", "png", "svg"]).optional().describe("Export format"),
        }),
    },
    async ({ path, format }) => {
        try {
            if (!currentSession?.projectId || !currentSession?.diagramId) {
                return { content: [{ type: "text", text: "No diagram is open. Use open_diagram first." }], isError: true }
            }

            const fs = await import("node:fs/promises")
            const nodePath = await import("node:path")

            const diagram = await getDiagram(currentSession.projectId, currentSession.diagramId)
            if (!diagram) {
                return { content: [{ type: "text", text: "Diagram not found" }], isError: true }
            }

            const ext = nodePath.extname(path).toLowerCase()
            const detectedFormat = format || (ext === ".png" ? "png" : ext === ".svg" ? "svg" : "drawio")

            let filePath = path
            if (detectedFormat === "drawio" && !filePath.endsWith(".drawio")) {
                filePath = `${filePath}.drawio`
            }

            const absolutePath = nodePath.resolve(filePath)

            if (detectedFormat === "drawio") {
                await fs.writeFile(absolutePath, diagram.xml, "utf-8")
                const stat = await fs.stat(absolutePath)
                return {
                    content: [{ type: "text", text: `Diagram exported!\n\nFile: ${absolutePath}\nSize: ${stat.size} bytes` }],
                }
            }

            const state = getState(currentSession.id)
            if (!state) {
                return { content: [{ type: "text", text: "Session state not found. Is the browser open?" }], isError: true }
            }

            state.exportFormat = detectedFormat as "png" | "svg"
            state.exportData = undefined

            const timeoutMs = 10000
            const start = Date.now()
            while (Date.now() - start < timeoutMs) {
                if (state.exportData) break
                await new Promise((r) => setTimeout(r, 200))
            }

            const exportData = state.exportData as string | undefined
            state.exportData = undefined
            state.exportFormat = undefined

            if (!exportData) {
                return { content: [{ type: "text", text: "Export timed out. Make sure the browser is open." }], isError: true }
            }

            if (detectedFormat === "png") {
                const base64 = exportData.replace(/^data:image\/png;base64,/, "")
                await fs.writeFile(absolutePath, Buffer.from(base64, "base64"))
            } else {
                let svgContent = exportData
                if (svgContent.startsWith("data:image/svg+xml;base64,")) {
                    const base64 = svgContent.replace(/^data:image\/svg\+xml;base64,/, "")
                    svgContent = Buffer.from(base64, "base64").toString("utf-8")
                }
                await fs.writeFile(absolutePath, svgContent, "utf-8")
            }

            const stat = await fs.stat(absolutePath)
            return {
                content: [{ type: "text", text: `Diagram exported!\n\nFile: ${absolutePath}\nFormat: ${detectedFormat}\nSize: ${stat.size} bytes` }],
            }
        } catch (error) {
            const message = error instanceof Error ? error.message : String(error)
            return { content: [{ type: "text", text: `Error: ${message}` }], isError: true }
        }
    },
)

server.registerTool(
    "get_shape_library",
    {
        description: "Get the shape library documentation for draw.io.",
        inputSchema: z.object({
            library: z.string().optional().describe("Library name (aws4, azure2, gcp2, etc.)"),
        }),
    },
    async ({ library }) => {
        const libs: Record<string, string> = {
            aws4: "AWS 2025 Icon Library",
            azure2: "Azure Icon Library",
            gcp2: "Google Cloud Platform Icon Library",
            flowchart: "Basic flowchart shapes",
            bpmn: "BPMN 2.0 shapes",
        }
        const lib = library?.toLowerCase() || ""
        const content = libs[lib] || `Available: ${Object.keys(libs).join(", ")}`
        return { content: [{ type: "text", text: content }] }
    },
)

let isShuttingDown = false
function gracefulShutdown(reason: string) {
    if (isShuttingDown) return
    isShuttingDown = true
    log.info(`Shutting down: ${reason}`)
    shutdown()
    process.exit(0)
}

process.stdin.on("close", () => gracefulShutdown("stdin closed"))
process.stdin.on("end", () => gracefulShutdown("stdin ended"))
process.on("SIGINT", () => gracefulShutdown("SIGINT"))
process.on("SIGTERM", () => gracefulShutdown("SIGTERM"))
process.stdout.on("error", (err: { code?: string }) => {
    if (err.code === "EPIPE" || err.code === "ERR_STREAM_DESTROYED") {
        gracefulShutdown("stdout error")
    }
})

async function main() {
    log.info("Starting Diagram Tool Platform MCP Server v0.3.0...")
    const transport = new StdioServerTransport()
    await server.connect(transport)
    log.info("MCP server running on stdio")
}

main().catch((error) => {
    log.error("Fatal error:", error)
    process.exit(1)
})
