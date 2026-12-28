import { nanoid } from "nanoid";
import { createFile, createFolder, type SerializedProject } from "./types";

export const PROJECTS_KEY = "codeforge.projects.v1";
export const ACTIVE_PROJECT_KEY = "codeforge.active-project.v1";

export interface CodeProject {
  id: string;
  name: string;
  language: string;
  project: SerializedProject;
  updatedAt: number;
}

export function readProjects(): CodeProject[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(PROJECTS_KEY) ?? "[]");
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(p => p && typeof p.id === "string" && typeof p.name === "string" && p.project?.format === "codeforge-project");
  } catch { return []; }
}

export function storeProjects(projects: CodeProject[], activeId: string): void {
  try {
    localStorage.setItem(PROJECTS_KEY, JSON.stringify(projects));
    localStorage.setItem(ACTIVE_PROJECT_KEY, activeId);
  } catch { /* Browser storage may be unavailable or full. */ }
}

export function createCodeProject(name: string, language: string, extension: string): CodeProject {
  const file = createFile(`main.${extension}`, "");
  const root = createFolder(name, [file]);
  return {
    id: nanoid(12), name, language,
    project: { format: "codeforge-project", version: 1, name, root },
    updatedAt: Date.now(),
  };
}
