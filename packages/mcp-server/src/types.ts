/**
 * Project-level data model for diagram tool platform
 * Hierarchy: Workspace -> Project Group -> Project -> Diagram
 */

export interface DiagramFile {
  id: string
  name: string
  xml: string
  createdAt: number
  updatedAt: number
  thumbnail?: string
  version: number
}

export interface DiagramHistory {
  id: string
  diagramId: string
  xml: string
  svg?: string
  timestamp: number
}

export interface Project {
  id: string
  name: string
  description?: string
  groupId?: string
  diagrams: DiagramFile[]
  createdAt: number
  updatedAt: number
}

export interface ProjectGroup {
  id: string
  name: string
  description?: string
  color?: string
  order: number
  createdAt: number
  updatedAt: number
}

export interface Workspace {
  id: string
  groups: ProjectGroup[]
  projects: Project[]
  activeProjectId?: string
  activeDiagramId?: string
  createdAt: number
  updatedAt: number
}

export interface DiagramOperation {
  operation: "update" | "add" | "delete"
  cell_id: string
  new_xml?: string
}

export interface OperationError {
  type: "update" | "add" | "delete"
  cellId: string
  message: string
}

export interface ApplyOperationsResult {
  result: string
  errors: OperationError[]
}

export interface CreateDiagramInput {
  name: string
  xml?: string
  projectId?: string
  groupId?: string
}

export interface UpdateDiagramInput {
  diagramId: string
  name?: string
  xml?: string
}

export interface CreateProjectInput {
  name: string
  description?: string
  groupId?: string
}

export interface UpdateProjectInput {
  projectId: string
  name?: string
  description?: string
  groupId?: string
}

export interface CreateGroupInput {
  name: string
  description?: string
  color?: string
}

export interface UpdateGroupInput {
  groupId: string
  name?: string
  description?: string
  color?: string
  order?: number
}

export type DiagramExportFormat = "drawio" | "png" | "svg"

export interface ExportDiagramInput {
  diagramId?: string
  path: string
  format?: DiagramExportFormat
}
