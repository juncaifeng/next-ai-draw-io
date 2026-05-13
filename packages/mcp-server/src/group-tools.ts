/**
 * Group management MCP tools
 * Provides CRUD operations for project groups (organizational units)
 */

import {
    createGroup,
    updateGroup,
    deleteGroup,
    listGroups,
    getGroup,
    getProjectsByGroup,
} from "./storage.js"
import { log } from "./logger.js"
import { successResult, errorResult } from "./responses.js"

export const createGroupTool = {
    name: "create_group",
    description: `Create a new group to organize projects.

Groups help organize projects into categories like:
- By client or customer
- By department or team
- By project phase or status
- By any logical grouping you prefer

Projects can optionally belong to a group for better organization.`,
    inputSchema: {
        name: {
            type: "string",
            description: "Name of the group",
        },
        description: {
            type: "string",
            description: "Optional description",
        },
        color: {
            type: "string",
            description: "Optional color hex code (e.g., #3B82F6)",
        },
    },
}

export async function handleCreateGroup(args: { name: string; description?: string; color?: string }) {
    try {
        const group = await createGroup({
            name: args.name,
            description: args.description,
            color: args.color,
        })

        return successResult(
            `Group created successfully!\n\nID: ${group.id}\nName: ${group.name}\n${group.description ? `Description: ${group.description}\n` : ""}${group.color ? `Color: ${group.color}\n` : ""}Order: ${group.order}`,
        )
    } catch (error) {
        const message = error instanceof Error ? error.message : String(error)
        log.error("create_group failed:", message)
        return errorResult(`Error: ${message}`)
    }
}

export const listGroupsTool = {
    name: "list_groups",
    description: `List all groups in the workspace.

Returns all groups with their IDs, names, and project counts.
Use this to find group IDs for organizing projects.`,
    inputSchema: {},
}

export async function handleListGroups() {
    try {
        const groups = await listGroups()

        if (groups.length === 0) {
            return successResult("No groups found. Create your first group using create_group.")
        }

        const lines: string[] = [`Found ${groups.length} group(s):\n`]
        for (const g of groups) {
            lines.push(`- ${g.name} (ID: ${g.id})`)
            if (g.description) lines.push(`  Description: ${g.description}`)
            if (g.color) lines.push(`  Color: ${g.color}`)
            lines.push(`  Order: ${g.order}`)
            lines.push("")
        }

        return successResult(lines.join("\n"))
    } catch (error) {
        const message = error instanceof Error ? error.message : String(error)
        log.error("list_groups failed:", message)
        return errorResult(`Error: ${message}`)
    }
}

export const getGroupTool = {
    name: "get_group",
    description: `Get details of a specific group including its projects.

Returns full group information and all projects in the group.`,
    inputSchema: {
        groupId: {
            type: "string",
            description: "The ID of the group to retrieve",
        },
    },
}

export async function handleGetGroup(args: { groupId: string }) {
    try {
        const group = await getGroup(args.groupId)

        if (!group) {
            return errorResult(`Group not found: ${args.groupId}`)
        }

        const projects = await getProjectsByGroup(args.groupId)

        const lines: string[] = [
            `Group: ${group.name}`,
            `ID: ${group.id}`,
            group.description ? `Description: ${group.description}` : "",
            group.color ? `Color: ${group.color}` : "",
            `Order: ${group.order}`,
            "",
            `Projects (${projects.length}):`,
        ]

        if (projects.length === 0) {
            lines.push("  (no projects in this group)")
        } else {
            for (const p of projects) {
                lines.push(`  - ${p.name} (ID: ${p.id}) - ${p.diagrams.length} diagrams`)
            }
        }

        return successResult(lines.filter(Boolean).join("\n"))
    } catch (error) {
        const message = error instanceof Error ? error.message : String(error)
        log.error("get_group failed:", message)
        return errorResult(`Error: ${message}`)
    }
}

export const updateGroupTool = {
    name: "update_group",
    description: `Update an existing group's details.

Only provide the fields you want to change.
Use order to control the display order of groups.`,
    inputSchema: {
        groupId: {
            type: "string",
            description: "The ID of the group to update",
        },
        name: {
            type: "string",
            description: "New name",
        },
        description: {
            type: "string",
            description: "New description",
        },
        color: {
            type: "string",
            description: "New color hex code",
        },
        order: {
            type: "number",
            description: "New display order",
        },
    },
}

export async function handleUpdateGroup(args: {
    groupId: string
    name?: string
    description?: string
    color?: string
    order?: number
}) {
    try {
        const group = await updateGroup({
            groupId: args.groupId,
            name: args.name,
            description: args.description,
            color: args.color,
            order: args.order,
        })

        if (!group) {
            return errorResult(`Group not found: ${args.groupId}`)
        }

        return successResult(
            `Group updated successfully!\n\nID: ${group.id}\nName: ${group.name}\n${group.description ? `Description: ${group.description}\n` : ""}${group.color ? `Color: ${group.color}\n` : ""}Order: ${group.order}`,
        )
    } catch (error) {
        const message = error instanceof Error ? error.message : String(error)
        log.error("update_group failed:", message)
        return errorResult(`Error: ${message}`)
    }
}

export const deleteGroupTool = {
    name: "delete_group",
    description: `Delete a group.

⚠️ WARNING: Projects in this group will be moved to "ungrouped" status (their groupId will be removed).

Use list_groups first to confirm the group ID.`,
    inputSchema: {
        groupId: {
            type: "string",
            description: "The ID of the group to delete",
        },
    },
}

export async function handleDeleteGroup(args: { groupId: string }) {
    try {
        const success = await deleteGroup(args.groupId)

        if (!success) {
            return errorResult(`Group not found: ${args.groupId}`)
        }

        return successResult(
            `Group deleted successfully: ${args.groupId}\n\nNote: Projects that were in this group are now ungrouped.`,
        )
    } catch (error) {
        const message = error instanceof Error ? error.message : String(error)
        log.error("delete_group failed:", message)
        return errorResult(`Error: ${message}`)
    }
}
