// Pure permission model mirrored by the database (public.project_access). The DB is authoritative;
// this module drives UI affordances and server-side pre-checks so users get clear error messages.

export type ProjectAccess = "manage" | "edit" | "view" | null;
export type OrgRole = "org_admin" | "department_manager" | "project_manager" | "member";
export type ProjectRole = "manager" | "member" | "viewer";

export type Capability =
  | "project.view" | "project.edit" | "project.manage" | "project.delete"
  | "stage.request_approval" | "stage.approve" | "decision.approve"
  | "ai.use" | "members.manage" | "report.export" | "comment.create";

const MATRIX: Record<Exclude<ProjectAccess, null>, Capability[]> = {
  view: ["project.view", "comment.create", "report.export"],
  edit: ["project.view", "comment.create", "report.export", "project.edit", "stage.request_approval", "ai.use"],
  manage: ["project.view", "comment.create", "report.export", "project.edit", "stage.request_approval", "ai.use",
           "project.manage", "stage.approve", "decision.approve", "members.manage", "project.delete"],
};

export function can(access: ProjectAccess, capability: Capability): boolean {
  if (!access) return false;
  return MATRIX[access].includes(capability);
}

export type AccessInput = {
  userId: string;
  ownerId: string;
  organizationId: string | null;
  departmentId: string | null;
  projectRole: ProjectRole | null;
  orgRole: OrgRole | null;
  userDepartmentId: string | null;
  managesDepartment: boolean;
  suspended?: boolean;
};

/** Same algorithm as public.project_access() — kept in sync and covered by unit tests. */
export function resolveProjectAccess(i: AccessInput): ProjectAccess {
  if (i.suspended) return null;
  if (i.ownerId === i.userId) return "manage";
  if (i.projectRole === "manager") return "manage";
  if (i.organizationId) {
    if (i.orgRole === "org_admin") return "manage";
    if (i.projectRole === "member") return "edit";
    if (i.projectRole === "viewer") return "view";
    if (i.orgRole === "department_manager" && i.departmentId &&
        (i.userDepartmentId === i.departmentId || i.managesDepartment)) return "view";
    return null;
  }
  if (i.projectRole === "member") return "edit";
  if (i.projectRole === "viewer") return "view";
  return null;
}

export const ORG_ROLE_LABELS: Record<OrgRole, string> = {
  org_admin: "Organization administrator",
  department_manager: "Department manager",
  project_manager: "Project manager",
  member: "Member",
};
export const PROJECT_ROLE_LABELS: Record<ProjectRole, string> = { manager: "Project manager", member: "Project member", viewer: "Viewer" };
