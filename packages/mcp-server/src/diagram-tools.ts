/**
 * Diagram file management MCP tools
 * Provides CRUD operations for diagrams within projects
 */

import {
    createDiagram,
    updateDiagram,
    deleteDiagram,
    listDiagrams,
    getDiagram,
    getEmptyDiagramXml,
} from "./storage.js"
import { log } from "./logger.js"
import { successResult, errorResult } from "./responses.js"

export const createDiagramTool = {
    name: "create_diagram",
    description: `Create a new diagram in a project.

The diagram can be created with optional initial XML content.
If no XML is provided, an empty diagram is created.

Use this tool to:
- Start a new diagram in an existing project
- Create diagrams from scratch with initial content

Use update_diagram later to modify the diagram content.`,
    inputSchema: {
        projectId: {
            type: "string",
            description: "The ID of the project to create the diagram in",
        },
        name: {
            type: "string",
            description: "Name of the diagram",
        },
        xml: {
            type: "string",
            description: "Optional initial mxGraphModel XML content",
        },
    },
}

export async function handleCreateDiagram(args: { projectId: string; name: string; xml?: string }) {
    try {
        const diagram = await createDiagram(args.projectId, {
            name: args.name,
            xml: args.xml,
        })

        if (!diagram) {
            return errorResult(`Project not found: ${args.projectId}`)
        }

        return successResult(
            `Diagram created successfully!\n\nID: ${diagram.id}\nName: ${diagram.name}\nProject: ${args.projectId}\nHas content: ${diagram.xml.length > 100 ? "Yes" : "No (empty)"}`,
        )
    } catch (error) {
        const message = error instanceof Error ? error.message : String(error)
        log.error("create_diagram failed:", message)
        return errorResult(`Error: ${message}`)
    }
}

export const listDiagramsTool = {
    name: "list_diagrams",
    description: `List all diagrams in a project.

Returns a summary of all diagrams with their IDs, names, and update times.
Use this to find diagram IDs before editing or opening diagrams.`,
    inputSchema: {
        projectId: {
            type: "string",
            description: "The ID of the project",
        },
    },
}

export async function handleListDiagrams(args: { projectId: string }) {
    try {
        const diagrams = await listDiagrams(args.projectId)

        if (diagrams.length === 0) {
            return successResult("No diagrams found in this project. Create your first diagram using create_diagram.")
        }

        const lines: string[] = [`Found ${diagrams.length} diagram(s):\n`]
        for (const d of diagrams) {
            lines.push(`- ${d.name} (ID: ${d.id})`)
            lines.push(`  Updated: ${new Date(d.updatedAt).toISOString()}`)
            lines.push(`  Version: ${d.version}`)
            lines.push("")
        }

        return successResult(lines.join("\n"))
    } catch (error) {
        const message = error instanceof Error ? error.message : String(error)
        log.error("list_diagrams failed:", message)
        return errorResult(`Error: ${message}`)
    }
}

export const getDiagramTool = {
    name: "get_diagram",
    description: `Get the full XML content of a diagram.

Returns the complete mxGraphModel XML of the specified diagram.
Use this to read diagram content before editing.

This tool also syncs the diagram state with the browser preview if a session is active.`,
    inputSchema: {
        projectId: {
            type: "string",
            description: "The ID of the project",
        },
        diagramId: {
            type: "string",
            description: "The ID of the diagram",
        },
    },
}

export async function handleGetDiagram(args: { projectId: string; diagramId: string }) {
    try {
        const diagram = await getDiagram(args.projectId, args.diagramId)

        if (!diagram) {
            return errorResult(`Diagram not found: ${args.diagramId}`)
        }

        return successResult(
            `Diagram: ${diagram.name}\nID: ${diagram.id}\nProject: ${args.projectId}\nVersion: ${diagram.version}\nUpdated: ${new Date(diagram.updatedAt).toISOString()}\n\nXML Content:\n\n${diagram.xml}`,
        )
    } catch (error) {
        const message = error instanceof Error ? error.message : String(error)
        log.error("get_diagram failed:", message)
        return errorResult(`Error: ${message}`)
    }
}

export const updateDiagramTool = {
    name: "update_diagram",
    description: `Update a diagram's name or XML content.

Only provide the fields you want to change.
If XML is provided, it will replace the diagram's current content.

Use get_diagram first to see the current XML structure.`,
    inputSchema: {
        projectId: {
            type: "string",
            description: "The ID of the project",
        },
        diagramId: {
            type: "string",
            description: "The ID of the diagram",
        },
        name: {
            type: "string",
            description: "New name for the diagram",
        },
        xml: {
            type: "string",
            description: "New XML content (mxGraphModel format)",
        },
    },
}

export async function handleUpdateDiagram(args: {
    projectId: string
    diagramId: string
    name?: string
    xml?: string
}) {
    try {
        const diagram = await updateDiagram(args.projectId, {
            diagramId: args.diagramId,
            name: args.name,
            xml: args.xml,
        })

        if (!diagram) {
            return errorResult(`Diagram not found: ${args.diagramId}`)
        }

        return successResult(
            `Diagram updated successfully!\n\nID: ${diagram.id}\nName: ${diagram.name}\nVersion: ${diagram.version}\nContent length: ${diagram.xml.length} chars`,
        )
    } catch (error) {
        const message = error instanceof Error ? error.message : String(error)
        log.error("update_diagram failed:", message)
        return errorResult(`Error: ${message}`)
    }
}

export const deleteDiagramTool = {
    name: "delete_diagram",
    description: `Delete a diagram from a project.

⚠️ WARNING: This will permanently delete the diagram.
This action cannot be undone.

Use list_diagrams first to confirm the diagram ID.`,
    inputSchema: {
        projectId: {
            type: "string",
            description: "The ID of the project",
        },
        diagramId: {
            type: "string",
            description: "The ID of the diagram to delete",
        },
    },
}

export async function handleDeleteDiagram(args: { projectId: string; diagramId: string }) {
    try {
        const success = await deleteDiagram(args.projectId, args.diagramId)

        if (!success) {
            return errorResult(`Diagram not found: ${args.diagramId}`)
        }

        return successResult(`Diagram deleted successfully: ${args.diagramId}`)
    } catch (error) {
        const message = error instanceof Error ? error.message : String(error)
        log.error("delete_diagram failed:", message)
        return errorResult(`Error: ${message}`)
    }
}

export { getEmptyDiagramXml }
