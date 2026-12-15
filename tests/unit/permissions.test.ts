import { describe, it, expect } from "vitest";
import { resolveProjectAccess, can, type AccessInput } from "@/lib/auth/permissions";

const base: AccessInput = { userId: "u", ownerId: "o", organizationId: "org", departmentId: "d1", projectRole: null, orgRole: null, userDepartmentId: null, managesDepartment: false };

describe("resolveProjectAccess", () => {
  it("owner manages", () => expect(resolveProjectAccess({ ...base, ownerId: "u" })).toBe("manage"));
  it("project manager manages", () => expect(resolveProjectAccess({ ...base, projectRole: "manager" })).toBe("manage"));
  it("org admin manages org projects", () => expect(resolveProjectAccess({ ...base, orgRole: "org_admin" })).toBe("manage"));
  it("project member edits", () => expect(resolveProjectAccess({ ...base, projectRole: "member", orgRole: "member" })).toBe("edit"));
  it("viewer views", () => expect(resolveProjectAccess({ ...base, projectRole: "viewer" })).toBe("view"));
  it("department manager views own department's projects", () => expect(resolveProjectAccess({ ...base, orgRole: "department_manager", userDepartmentId: "d1" })).toBe("view"));
  it("department manager cannot see other departments", () => expect(resolveProjectAccess({ ...base, orgRole: "department_manager", userDepartmentId: "d2" })).toBeNull());
  it("plain org member without project role has no access", () => expect(resolveProjectAccess({ ...base, orgRole: "member" })).toBeNull());
  it("org admin of another org gets nothing for a personal project", () => expect(resolveProjectAccess({ ...base, organizationId: null, orgRole: "org_admin" })).toBeNull());
  it("suspended users get nothing, even as owner", () => expect(resolveProjectAccess({ ...base, ownerId: "u", suspended: true })).toBeNull());
});

describe("can", () => {
  it("only managers approve stages and decisions", () => {
    expect(can("manage", "stage.approve")).toBe(true);
    expect(can("edit", "stage.approve")).toBe(false);
    expect(can("edit", "decision.approve")).toBe(false);
  });
  it("viewers cannot use AI or edit", () => {
    expect(can("view", "ai.use")).toBe(false);
    expect(can("view", "project.edit")).toBe(false);
  });
  it("no access means nothing", () => expect(can(null, "project.view")).toBe(false));
});
