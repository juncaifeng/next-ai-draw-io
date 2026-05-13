/**
 * Project storage manager - file system based persistence
 * Stores workspace, projects, and diagrams as JSON files
 */

import * as fs from "node:fs/promises"
import * as path from "node:path"
import {
  type Workspace,
  type Project,
  type ProjectGroup,
  type DiagramFile,
  type CreateDiagramInput,
  type UpdateDiagramInput,
  type CreateProjectInput,
  type UpdateProjectInput,
  type CreateGroupInput,
  type UpdateGroupInput,
} from "./types.js"
import { log } from "./logger.js"

const DEFAULT_WORKSPACE_ID = "default"

function generateId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).substring(2, 8)}`
}

function getDataDir(): string {
  return process.env.DATA_DIR || path.join(process.env.HOME || ".", ".next-ai-drawio", "data")
}

async function ensureDataDir(): Promise<string> {
  const dataDir = getDataDir()
  await fs.mkdir(dataDir, { recursive: true })
  return dataDir
}

async function getWorkspacePath(): Promise<string> {
  const dataDir = await ensureDataDir()
  return path.join(dataDir, "workspace.json")
}

async function loadWorkspace(): Promise<Workspace> {
  const filePath = await getWorkspacePath()
  try {
    const content = await fs.readFile(filePath, "utf-8")
    return JSON.parse(content) as Workspace
  } catch {
    log.info("Creating new workspace")
    const workspace: Workspace = {
      id: DEFAULT_WORKSPACE_ID,
      groups: [],
      projects: [],
      createdAt: Date.now(),
      updatedAt: Date.now(),
    }
    await saveWorkspace(workspace)
    return workspace
  }
}

async function saveWorkspace(workspace: Workspace): Promise<void> {
  const filePath = await getWorkspacePath()
  workspace.updatedAt = Date.now()
  await fs.writeFile(filePath, JSON.stringify(workspace, null, 2), "utf-8")
}

export async function getWorkspace(): Promise<Workspace> {
  return loadWorkspace()
}

export async function listProjects(): Promise<Project[]> {
  const workspace = await loadWorkspace()
  return workspace.projects
}

export async function getProject(projectId: string): Promise<Project | null> {
  const workspace = await loadWorkspace()
  return workspace.projects.find((p) => p.id === projectId) || null
}

export async function createProject(input: CreateProjectInput): Promise<Project> {
  const workspace = await loadWorkspace()

  const project: Project = {
    id: generateId("proj"),
    name: input.name,
    description: input.description,
    groupId: input.groupId,
    diagrams: [],
    createdAt: Date.now(),
    updatedAt: Date.now(),
  }

  workspace.projects.push(project)
  await saveWorkspace(workspace)
  log.info(`Project created: ${project.id} - ${project.name}`)

  return project
}

export async function updateProject(input: UpdateProjectInput): Promise<Project | null> {
  const workspace = await loadWorkspace()
  const index = workspace.projects.findIndex((p) => p.id === input.projectId)

  if (index === -1) {
    return null
  }

  const project = workspace.projects[index]
  if (input.name !== undefined) project.name = input.name
  if (input.description !== undefined) project.description = input.description
  if (input.groupId !== undefined) project.groupId = input.groupId
  project.updatedAt = Date.now()

  await saveWorkspace(workspace)
  log.info(`Project updated: ${project.id}`)

  return project
}

export async function deleteProject(projectId: string): Promise<boolean> {
  const workspace = await loadWorkspace()
  const index = workspace.projects.findIndex((p) => p.id === projectId)

  if (index === -1) {
    return false
  }

  workspace.projects.splice(index, 1)
  await saveWorkspace(workspace)
  log.info(`Project deleted: ${projectId}`)

  return true
}

export async function listDiagrams(projectId: string): Promise<DiagramFile[]> {
  const project = await getProject(projectId)
  return project?.diagrams || []
}

export async function getDiagram(projectId: string, diagramId: string): Promise<DiagramFile | null> {
  const project = await getProject(projectId)
  if (!project) return null
  return project.diagrams.find((d) => d.id === diagramId) || null
}

export async function createDiagram(projectId: string, input: CreateDiagramInput): Promise<DiagramFile | null> {
  const workspace = await loadWorkspace()
  const projectIndex = workspace.projects.findIndex((p) => p.id === projectId)

  if (projectIndex === -1) {
    log.error(`Project not found: ${projectId}`)
    return null
  }

  const diagram: DiagramFile = {
    id: generateId("diag"),
    name: input.name,
    xml: input.xml || getEmptyDiagramXml(),
    createdAt: Date.now(),
    updatedAt: Date.now(),
    version: 1,
  }

  workspace.projects[projectIndex].diagrams.push(diagram)
  await saveWorkspace(workspace)
  log.info(`Diagram created: ${diagram.id} - ${diagram.name} in project ${projectId}`)

  return diagram
}

export async function updateDiagram(projectId: string, input: UpdateDiagramInput): Promise<DiagramFile | null> {
  const workspace = await loadWorkspace()
  const projectIndex = workspace.projects.findIndex((p) => p.id === projectId)

  if (projectIndex === -1) {
    return null
  }

  const diagramIndex = workspace.projects[projectIndex].diagrams.findIndex(
    (d) => d.id === input.diagramId,
  )

  if (diagramIndex === -1) {
    return null
  }

  const diagram = workspace.projects[projectIndex].diagrams[diagramIndex]
  if (input.name !== undefined) diagram.name = input.name
  if (input.xml !== undefined) diagram.xml = input.xml
  diagram.updatedAt = Date.now()
  diagram.version++

  await saveWorkspace(workspace)
  log.info(`Diagram updated: ${diagram.id}`)

  return diagram
}

export async function deleteDiagram(projectId: string, diagramId: string): Promise<boolean> {
  const workspace = await loadWorkspace()
  const projectIndex = workspace.projects.findIndex((p) => p.id === projectId)

  if (projectIndex === -1) {
    return false
  }

  const diagramIndex = workspace.projects[projectIndex].diagrams.findIndex(
    (d) => d.id === diagramId,
  )

  if (diagramIndex === -1) {
    return false
  }

  workspace.projects[projectIndex].diagrams.splice(diagramIndex, 1)
  await saveWorkspace(workspace)
  log.info(`Diagram deleted: ${diagramId}`)

  return true
}

export async function listGroups(): Promise<ProjectGroup[]> {
  const workspace = await loadWorkspace()
  return workspace.groups.sort((a, b) => a.order - b.order)
}

export async function getGroup(groupId: string): Promise<ProjectGroup | null> {
  const workspace = await loadWorkspace()
  return workspace.groups.find((g) => g.id === groupId) || null
}

export async function createGroup(input: CreateGroupInput): Promise<ProjectGroup> {
  const workspace = await loadWorkspace()

  const maxOrder = workspace.groups.reduce((max, g) => Math.max(max, g.order), -1)

  const group: ProjectGroup = {
    id: generateId("grp"),
    name: input.name,
    description: input.description,
    color: input.color,
    order: maxOrder + 1,
    createdAt: Date.now(),
    updatedAt: Date.now(),
  }

  workspace.groups.push(group)
  await saveWorkspace(workspace)
  log.info(`Group created: ${group.id} - ${group.name}`)

  return group
}

export async function updateGroup(input: UpdateGroupInput): Promise<ProjectGroup | null> {
  const workspace = await loadWorkspace()
  const index = workspace.groups.findIndex((g) => g.id === input.groupId)

  if (index === -1) {
    return null
  }

  const group = workspace.groups[index]
  if (input.name !== undefined) group.name = input.name
  if (input.description !== undefined) group.description = input.description
  if (input.color !== undefined) group.color = input.color
  if (input.order !== undefined) group.order = input.order
  group.updatedAt = Date.now()

  await saveWorkspace(workspace)
  log.info(`Group updated: ${group.id}`)

  return group
}

export async function deleteGroup(groupId: string): Promise<boolean> {
  const workspace = await loadWorkspace()
  const index = workspace.groups.findIndex((g) => g.id === groupId)

  if (index === -1) {
    return false
  }

  workspace.projects.forEach((p) => {
    if (p.groupId === groupId) {
      p.groupId = undefined
    }
  })

  workspace.groups.splice(index, 1)
  await saveWorkspace(workspace)
  log.info(`Group deleted: ${groupId}`)

  return true
}

export async function getProjectsByGroup(groupId?: string): Promise<Project[]> {
  const workspace = await loadWorkspace()
  return workspace.projects.filter((p) => p.groupId === groupId)
}

export async function getDiagramsByProject(projectId: string): Promise<DiagramFile[]> {
  const project = await getProject(projectId)
  return project?.diagrams || []
}

export function getEmptyDiagramXml(): string {
  return `<mxGraphModel>
  <root>
    <mxCell id="0"/>
    <mxCell id="1" parent="0"/>
  </root>
</mxGraphModel>`
}

export async function setActiveDiagram(projectId: string, diagramId: string): Promise<void> {
  const workspace = await loadWorkspace()
  workspace.activeProjectId = projectId
  workspace.activeDiagramId = diagramId
  await saveWorkspace(workspace)
}

export async function getActiveDiagram(): Promise<{ projectId: string; diagramId: string } | null> {
  const workspace = await loadWorkspace()
  if (workspace.activeProjectId && workspace.activeDiagramId) {
    return {
      projectId: workspace.activeProjectId,
      diagramId: workspace.activeDiagramId,
    }
  }
  return null
}
