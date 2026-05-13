/**
 * Helper functions for MCP tool responses
 */

export interface TextContent {
    type: "text"
    text: string
}

export interface ToolResult {
    content: TextContent[]
    isError?: boolean
}

export function successResult(text: string): ToolResult {
    return {
        content: [{ type: "text", text }],
    }
}

export function errorResult(text: string): ToolResult {
    return {
        content: [{ type: "text", text }],
        isError: true,
    }
}
