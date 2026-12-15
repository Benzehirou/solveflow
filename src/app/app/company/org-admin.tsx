"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { Plus, Trash2, Building2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge, Card, CardBody, CardHeader, Field, Input, Select } from "@/components/ui/primitives";
import { Tabs, useAction, useToast } from "@/components/ui/client";
import { createOrganization, updateOrganization, createDepartment, updateDepartment, deleteDepartment, inviteMember, revokeInvitation, changeMemberRole, removeMember } from "@/server/actions/org";
import { ORG_ROLE_LABELS } from "@/lib/auth/permissions";
import { fmtDate } from "@/lib/utils";

const ORG_ROLES = ["org_admin", "department_manager", "project_manager", "member"] as const;
type P = { id: string; name: string; email: string; role: string; department_id: string | null };

export function CreateOrg() {
  const [name, setName] = React.useState("");
  const { exec, pending } = useAction();
  const router = useRouter();
  return (
    <Card><CardBody>
      <form className="flex flex-col gap-3 sm:flex-row sm:items-end" onSubmit={(e) => { e.preventDefault(); exec(() => createOrganization(name), { success: "Organization created", onSuccess: () => router.refresh() }); }}>
        <Field label="Organization name" htmlFor="on" className="flex-1"><Input id="on" required minLength={2} value={name} onChange={(e) => setName(e.target.value)} /></Field>
        <Button type="submit" loading={pending}><Building2 />Create organization</Button>
      </form>
    </CardBody></Card>
  );
}

export function OrgAdmin({ orgId, isAdmin, userId, org, departments, people, invitations }: {
  orgId: string; isAdmin: boolean; userId: string; org: { name: string; logo_url: string | null; require_stage_approval: boolean };
  departments: { id: string; name: string; manager_id: string | null }[]; people: P[]; invitations: { id: string; email: string; role: string; expires_at: string }[];
}) {
  const [tab, setTab] = React.useState("members");
  const { exec, pending } = useAction();
  const toast = useToast();
  const [inv, setInv] = React.useState({ email: "", role: "member", department: "" });
  const [dept, setDept] = React.useState({ name: "", manager: "" });
  const [settings, setSettings] = React.useState({ name: org.name, logo_url: org.logo_url ?? "", require: org.require_stage_approval });
  const deptName = (id: string | null) => departments.find((d) => d.id === id)?.name ?? "—";
  const tabs = [{ id: "members", label: "Members", count: people.length }, { id: "departments", label: "Departments", count: departments.length },
    ...(isAdmin ? [{ id: "invitations", label: "Invitations", count: invitations.length }, { id: "settings", label: "Settings" }] : [])];

  return (
    <Card>
      <CardHeader title="Organization" description={isAdmin ? "Manage people, departments and organization settings." : "People and departments in your organization."} />
      <CardBody className="space-y-4">
        <Tabs value={tab} onChange={setTab} tabs={tabs} />
        {tab === "members" ? (
          <div className="overflow-x-auto"><table className="w-full min-w-[620px] text-[13px]">
            <thead><tr className="text-left text-[12px] text-ink-3"><th className="pb-2 font-medium">Name</th><th className="pb-2 font-medium">Role</th><th className="pb-2 font-medium">Department</th><th /></tr></thead>
            <tbody className="divide-y divide-line">{people.map((p) => (
              <tr key={p.id}><td className="py-2.5"><span className="font-medium">{p.name}</span><span className="block text-[12px] text-ink-3">{p.email}</span></td>
                <td>{isAdmin ? <Select className="h-8 w-48" value={p.role} onChange={(e) => exec(() => changeMemberRole(orgId, p.id, e.target.value, p.department_id), { success: "Role updated" })} aria-label="Role">{ORG_ROLES.map((r) => <option key={r} value={r}>{ORG_ROLE_LABELS[r]}</option>)}</Select> : <Badge>{ORG_ROLE_LABELS[p.role as keyof typeof ORG_ROLE_LABELS] ?? p.role}</Badge>}</td>
                <td>{isAdmin ? <Select className="h-8 w-44" value={p.department_id ?? ""} onChange={(e) => exec(() => changeMemberRole(orgId, p.id, p.role, e.target.value || null), { success: "Department updated" })} aria-label="Department"><option value="">None</option>{departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</Select> : deptName(p.department_id)}</td>
                <td className="text-right">{isAdmin && p.id !== userId ? <button aria-label={`Remove ${p.name}`} onClick={() => confirm(`Remove ${p.name} from the organization?`) && exec(() => removeMember(orgId, p.id), { success: "Member removed" })}><Trash2 className="size-3.5 text-ink-3" /></button> : null}</td></tr>))}</tbody>
          </table></div>
        ) : null}
        {tab === "departments" ? (
          <div className="space-y-3">
            <ul className="divide-y divide-line">{departments.map((d) => (
              <li key={d.id} className="flex flex-wrap items-center gap-2 py-2 text-[13px]"><span className="flex-1 font-medium">{d.name}</span>
                {isAdmin ? <>
                  <Select className="h-8 w-48" value={d.manager_id ?? ""} onChange={(e) => exec(() => updateDepartment(orgId, d.id, d.name, e.target.value || null), { success: "Manager updated" })} aria-label="Department manager"><option value="">No manager</option>{people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</Select>
                  <button aria-label={`Delete ${d.name}`} onClick={() => confirm(`Delete department ${d.name}?`) && exec(() => deleteDepartment(orgId, d.id), { success: "Department deleted" })}><Trash2 className="size-3.5 text-ink-3" /></button>
                </> : <span className="text-ink-3">{people.find((p) => p.id === d.manager_id)?.name ?? "No manager"}</span>}</li>))}</ul>
            {isAdmin ? <form className="flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); exec(() => createDepartment(orgId, dept.name, dept.manager || null), { success: "Department added", onSuccess: () => setDept({ name: "", manager: "" }) }); }}>
              <Input className="w-56" required placeholder="Department name" value={dept.name} onChange={(e) => setDept({ ...dept, name: e.target.value })} aria-label="Department name" />
              <Select className="w-48" value={dept.manager} onChange={(e) => setDept({ ...dept, manager: e.target.value })} aria-label="Manager"><option value="">No manager</option>{people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</Select>
              <Button type="submit" variant="secondary" loading={pending}><Plus />Add department</Button></form> : null}
          </div>
        ) : null}
        {tab === "invitations" && isAdmin ? (
          <div className="space-y-4">
            <form className="flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); exec(() => inviteMember(orgId, inv.email, inv.role, inv.department || null), {
              onSuccess: (r) => { if (!r) return; setInv({ ...inv, email: "" }); if (r.emailed) toast("success", "Invitation emailed"); else { navigator.clipboard?.writeText(r.link).catch(() => {}); toast("success", "Email is not configured — invitation link copied to clipboard"); } } }); }}>
              <Input type="email" required className="w-64" placeholder="colleague@company.com" value={inv.email} onChange={(e) => setInv({ ...inv, email: e.target.value })} aria-label="Email" />
              <Select className="w-48" value={inv.role} onChange={(e) => setInv({ ...inv, role: e.target.value })} aria-label="Role">{ORG_ROLES.map((r) => <option key={r} value={r}>{ORG_ROLE_LABELS[r]}</option>)}</Select>
              <Select className="w-44" value={inv.department} onChange={(e) => setInv({ ...inv, department: e.target.value })} aria-label="Department"><option value="">No department</option>{departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</Select>
              <Button type="submit" loading={pending}><Plus />Invite</Button>
            </form>
            <ul className="divide-y divide-line">{invitations.length ? invitations.map((i) => (
              <li key={i.id} className="flex items-center gap-3 py-2 text-[13px]"><span className="flex-1">{i.email}</span><Badge>{ORG_ROLE_LABELS[i.role as keyof typeof ORG_ROLE_LABELS] ?? i.role}</Badge>
                <span className="text-[12px] text-ink-3">expires {fmtDate(i.expires_at)}</span>
                <button aria-label="Revoke invitation" onClick={() => exec(() => revokeInvitation(orgId, i.id), { success: "Invitation revoked" })}><Trash2 className="size-3.5 text-ink-3" /></button></li>)) : <li className="py-2 text-[13px] text-ink-3">No pending invitations.</li>}</ul>
          </div>
        ) : null}
        {tab === "settings" && isAdmin ? (
          <form className="grid max-w-xl gap-4" onSubmit={(e) => { e.preventDefault(); exec(() => updateOrganization(orgId, { name: settings.name, logo_url: settings.logo_url, require_stage_approval: settings.require }), { success: "Settings saved" }); }}>
            <Field label="Organization name" htmlFor="sn"><Input id="sn" value={settings.name} onChange={(e) => setSettings({ ...settings, name: e.target.value })} /></Field>
            <Field label="Logo URL (used on reports)" htmlFor="sl"><Input id="sl" type="url" value={settings.logo_url} onChange={(e) => setSettings({ ...settings, logo_url: e.target.value })} placeholder="https://…" /></Field>
            <label className="flex items-start gap-2 text-[13px]"><input type="checkbox" className="mt-0.5" checked={settings.require} onChange={(e) => setSettings({ ...settings, require: e.target.checked })} />
              <span><b className="font-medium">Require manager approval between stages</b><span className="block text-ink-3">When off, project managers can mark their own stages complete.</span></span></label>
            <div><Button type="submit" loading={pending}>Save settings</Button></div>
          </form>
        ) : null}
      </CardBody>
    </Card>
  );
}
