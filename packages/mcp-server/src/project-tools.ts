/**
 * Project management MCP tools
 * Provides CRUD operations for projects, diagrams, and groups
 */

import {
    createProject,
    updateProject,
    deleteProject,
    listProjects,
    getProject,
} from "./storage.js"
import { log } from "./logger.js"
import { successResult, errorResult } from "./responses.js"

export const createProjectTool = {
    name: "create_project",
    description: `Create a new project to organize diagrams.

Use this to create a new project that can contain multiple diagrams.
Projects help organize diagrams by topic, client, or workflow.

Example use cases:
- "Create a project for the new API documentation"
- "Create a project called 'Architecture' for system diagrams"`,
    inputSchema: {
        name: {
            type: "string",
            description: "Name of the project",
        },
        description: {
            type: "string",
            description: "Optional description",
        },
        groupId: {
            type: "string",
            description: "Optional group ID to place this project in",
        },
    },
}

export async function handleCreateProject(args: { name: string; description?: string; groupId?: string }) {
    try {
        const project = await createProject({
            name: args.name,
            description: args.description,
            groupId: args.groupId,
        })

        return successResult(
            `Project created successfully!\n\nID: ${project.id}\nName: ${project.name}\n${project.description ? `Description: ${project.description}\n` : ""}Group: ${project.groupId || "None"}\nDiagrams: 0\n\nYou can now create diagrams in this project using create_diagram.`,
        )
    } catch (error) {
        const message = error instanceof Error ? error.message : String(error)
        log.error("create_project failed:", message)
        return errorResult(`Error: ${message}`)
    }
}

export const listProjectsTool = {
    name: "list_projects",
    description: `List all projects in the workspace.

Returns a summary of all projects with their IDs, names, and diagram counts.
Use this to find available projects before creating diagrams or to get project IDs.`,
    inputSchema: {},
}

export async function handleListProjects() {
    try {
        const projects = await listProjects()

        if (projects.length === 0) {
            return successResult("No projects found. Create your first project using create_project.")
        }

        const lines: string[] = [`Found ${projects.length} project(s):\n`]
        for (const p of projects) {
            lines.push(`- ${p.name} (ID: ${p.id})`)
            if (p.description) lines.push(`  Description: ${p.description}`)
            lines.push(`  Diagrams: ${p.diagrams.length}`)
            if (p.groupId) lines.push(`  Group: ${p.groupId}`)
            lines.push("")
        }

        return successResult(lines.join("\n"))
    } catch (error) {
        const message = error instanceof Error ? error.message : String(error)
        log.error("list_projects failed:", message)
        return errorResult(`Error: ${message}`)
    }
}

export const getProjectTool = {
    name: "get_project",
    description: `Get details of a specific project.

Returns full project information including all diagrams.
Use the project ID returned from list_projects.`,
    inputSchema: {
        projectId: {
            type: "string",
            description: "The ID of the project to retrieve",
        },
    },
}

export async function handleGetProject(args: { projectId: string }) {
    try {
        const project = await getProject(args.projectId)

        if (!project) {
            return errorResult(`Project not found: ${args.projectId}`)
        }

        const lines: string[] = [
            `Project: ${project.name}`,
            `ID: ${project.id}`,
            project.description ? `Description: ${project.description}` : "",
            project.groupId ? `Group: ${project.groupId}` : "",
            `Created: ${new Date(project.createdAt).toISOString()}`,
            `Updated: ${new Date(project.updatedAt).toISOString()}`,
            "",
            `Diagrams (${project.diagrams.length}):`,
        ]

        if (project.diagrams.length === 0) {
            lines.push("  (no diagrams)")
        } else {
            for (const d of project.diagrams) {
                lines.push(`  - ${d.name} (ID: ${d.id})`)
                lines.push(`    Updated: ${new Date(d.updatedAt).toISOString()}`)
                lines.push(`    Version: ${d.version}`)
                lines.push("")
            }
        }

        return successResult(lines.filter(Boolean).join("\n"))
    } catch (error) {
        const message = error instanceof Error ? error.message : String(error)
        log.error("get_project failed:", message)
        return errorResult(`Error: ${message}`)
    }
}

export const updateProjectTool = {
    name: "update_project",
    description: `Update an existing project's details.

Only provide the fields you want to change. All fields are optional.`,
    inputSchema: {
        projectId: {
            type: "string",
            description: "The ID of the project to update",
        },
        name: {
            type: "string",
            description: "New name",
        },
        description: {
            type: "string",
            description: "New description",
        },
        groupId: {
            type: "string",
            description: "New group ID (use empty string to remove from group)",
        },
    },
}

export async function handleUpdateProject(args: {
    projectId: string
    name?: string
    description?: string
    groupId?: string
}) {
    try {
        const project = await updateProject({
            projectId: args.projectId,
            name: args.name,
            description: args.description,
            groupId: args.groupId === "" ? undefined : args.groupId,
        })

        if (!project) {
            return errorResult(`Project not found: ${args.projectId}`)
        }

        return successResult(
            `Project updated successfully!\n\nID: ${project.id}\nName: ${project.name}\n${project.description ? `Description: ${project.description}\n` : ""}Group: ${project.groupId || "None"}`,
        )
    } catch (error) {
        const message = error instanceof Error ? error.message : String(error)
        log.error("update_project failed:", message)
        return errorResult(`Error: ${message}`)
    }
}

export const deleteProjectTool = {
    name: "delete_project",
    description: `Delete a project and all its diagrams.

⚠️ WARNING: This will permanently delete the project and ALL diagrams within it.
This action cannot be undone.

Use delete_project when:
- The project is no longer needed
- You want to clean up old projects

Use list_projects first to confirm the project ID.`,
    inputSchema: {
        projectId: {
            type: "string",
            description: "The ID of the project to delete",
        },
    },
}

export async function handleDeleteProject(args: { projectId: string }) {
    try {
        const success = await deleteProject(args.projectId)

        if (!success) {
            return errorResult(`Project not found: ${args.projectId}`)
        }

        return successResult(`Project deleted successfully: ${args.projectId}`)
    } catch (error) {
        const message = error instanceof Error ? error.message : String(error)
        log.error("delete_project failed:", message)
        return errorResult(`Error: ${message}`)
    }
}
