"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ConfirmDialog } from "@/components/admin/Modal";
import { Notice, PageHeader } from "@/components/admin/ui";
import { apiRequest, errorMessage } from "@/lib/client";
import { cx, formatDateTime, initials } from "@/lib/format";
import {
  ROLE_DESCRIPTIONS,
  ROLE_LABELS,
  ROLES,
  type AuditLogDTO,
  type Role,
  type UserDTO,
} from "@/lib/types";

type Tab = "site" | "team" | "audit";

interface SettingsUser extends UserDTO {
  openEnquiries?: number;
}

interface SiteForm {
  address: string;
  phone: string;
  email: string;
  whatsapp: string;
  facebookUrl: string;
  instagramUrl: string;
  mapsUrl: string;
  siteLat: string;
  siteLng: string;
}

const AUDIT_FILTERS = [
  "ALL",
  "Residence",
  "Enquiry",
  "GalleryItem",
  "TourSlide",
  "Poi",
  "PaymentMilestone",
  "FaqItem",
  "AmenityItem",
  "SiteSettings",
  "User",
];

export function SettingsClient({
  actorId,
  initialTab,
  site: siteProp,
  users,
  logs: logsProp,
}: {
  actorId: string;
  initialTab: Tab;
  site: {
    address: string;
    phone: string;
    email: string;
    whatsapp: string;
    facebookUrl: string;
    instagramUrl: string;
    mapsUrl: string;
    siteLat: number;
    siteLng: number;
  };
  users: SettingsUser[];
  logs: AuditLogDTO[];
}) {
  const router = useRouter();
  const [tab, setTab] = useState<Tab>(initialTab);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  function flash(message: string) {
    setError(null);
    setNotice(message);
  }
  function fail(e: unknown) {
    setNotice(null);
    setError(errorMessage(e));
  }
  function switchTab(next: Tab) {
    setTab(next);
    setError(null);
    setNotice(null);
  }

  // -------------------------------------------------------------------------
  // Site identity & contact
  // -------------------------------------------------------------------------
  const [site, setSite] = useState<SiteForm>({
    address: siteProp.address,
    phone: siteProp.phone,
    email: siteProp.email,
    whatsapp: siteProp.whatsapp,
    facebookUrl: siteProp.facebookUrl,
    instagramUrl: siteProp.instagramUrl,
    mapsUrl: siteProp.mapsUrl,
    siteLat: String(siteProp.siteLat),
    siteLng: String(siteProp.siteLng),
  });

  async function saveSite() {
    const lat = Number(site.siteLat);
    const lng = Number(site.siteLng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      setError("Site latitude and longitude must be numbers.");
      return;
    }
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await apiRequest("/api/admin/settings", {
        method: "PATCH",
        body: { ...site, siteLat: lat, siteLng: lng },
      });
      flash("Site identity saved. PUBLIC footer and location map now use these details.");
      router.refresh();
    } catch (e) {
      fail(e);
    } finally {
      setBusy(false);
    }
  }

  // -------------------------------------------------------------------------
  // Team & roles
  // -------------------------------------------------------------------------
  const [invite, setInvite] = useState<{ name: string; email: string; role: Role; password: string }>({
    name: "",
    email: "",
    role: "SALES_MANAGER",
    password: "",
  });
  const [invited, setInvited] = useState<{ email: string; password: string } | null>(null);
  const [inviting, setInviting] = useState(false);
  const [inviteError, setInviteError] = useState<string | null>(null);
  const [busyUserId, setBusyUserId] = useState<string | null>(null);
  const [deactivating, setDeactivating] = useState<SettingsUser | null>(null);
  const [copied, setCopied] = useState(false);

  async function sendInvite() {
    setInviteError(null);
    setInvited(null);
    if (invite.name.trim().length < 2) {
      setInviteError("Enter the team member's name.");
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(invite.email.trim())) {
      setInviteError("Enter a valid email address.");
      return;
    }
    setInviting(true);
    try {
      const data = await apiRequest<{ user: UserDTO; tempPassword: string }>("/api/admin/users", {
        method: "POST",
        body: {
          name: invite.name.trim(),
          email: invite.email.trim(),
          role: invite.role,
          ...(invite.password ? { password: invite.password } : {}),
        },
      });
      setInvited({ email: data.user.email, password: data.tempPassword });
      setInvite({ name: "", email: "", role: invite.role, password: "" });
      setCopied(false);
      router.refresh();
    } catch (e) {
      setInviteError(errorMessage(e));
    } finally {
      setInviting(false);
    }
  }

  async function patchUser(id: string, body: Record<string, unknown>, message: string) {
    setBusyUserId(id);
    setError(null);
    setNotice(null);
    try {
      await apiRequest(`/api/admin/users/${id}`, { method: "PATCH", body });
      setDeactivating(null);
      flash(message);
      router.refresh();
    } catch (e) {
      setDeactivating(null);
      fail(e);
    } finally {
      setBusyUserId(null);
    }
  }

  async function copyPassword() {
    if (!invited) return;
    try {
      await navigator.clipboard.writeText(invited.password);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  // -------------------------------------------------------------------------
  // Audit log
  // -------------------------------------------------------------------------
  const [logs, setLogs] = useState<AuditLogDTO[]>(logsProp);
  const [auditFilter, setAuditFilter] = useState("ALL");
  const [auditLoading, setAuditLoading] = useState(false);
  const [auditError, setAuditError] = useState<string | null>(null);

  async function loadLogs(entityType: string) {
    setAuditFilter(entityType);
    setAuditLoading(true);
    setAuditError(null);
    try {
      const data = await apiRequest<{ logs: AuditLogDTO[] }>(
        `/api/admin/audit?entityType=${encodeURIComponent(entityType)}`
      );
      setLogs(data.logs);
    } catch (e) {
      setAuditError(errorMessage(e));
    } finally {
      setAuditLoading(false);
    }
  }

  return (
    <div>
      <PageHeader
        eyebrow="Administration"
        title="Settings, team & audit"
        description="Canonical contact details, invite-only team accounts with role-based access, and a full write history."
        actions={
          <div className="flex flex-wrap gap-1.5 rounded-full border border-white/12 bg-[#0F1E2E] p-1">
            {(
              [
                ["site", "Site & Contact"],
                ["team", `Team & Roles (${users.length})`],
                ["audit", "Audit Log"],
              ] as [Tab, string][]
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => switchTab(key)}
                className={cx(
                  "rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors",
                  tab === key ? "bg-[#9FD0F2] text-[#0A1622]" : "text-[#8CA3BA] hover:text-white"
                )}
              >
                {label}
              </button>
            ))}
          </div>
        }
      />

      {(error || notice) && (
        <div className="mb-5 space-y-2">
          {error && <Notice>{error}</Notice>}
          {notice && <Notice kind="success">{notice}</Notice>}
        </div>
      )}

      {/* ================================================================== */}
      {/* Site & contact                                                      */}
      {/* ================================================================== */}
      {tab === "site" && (
        <div className="card p-5 sm:p-6">
          <h2 className="display text-xl text-white">Site identity &amp; contact</h2>
          <p className="mt-0.5 text-xs text-[#8CA3BA]">
            Used across the header, footer, enquiry WhatsApp links and the location radar map.
          </p>

          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <div className="label">Canonical address</div>
              <input
                className="input"
                value={site.address}
                onChange={(e) => setSite({ ...site, address: e.target.value })}
                disabled={busy}
              />
            </div>
            <div>
              <div className="label">Telephone</div>
              <input
                className="input"
                value={site.phone}
                onChange={(e) => setSite({ ...site, phone: e.target.value })}
                disabled={busy}
              />
            </div>
            <div>
              <div className="label">Sales email</div>
              <input
                type="email"
                className="input"
                value={site.email}
                onChange={(e) => setSite({ ...site, email: e.target.value })}
                disabled={busy}
              />
            </div>
            <div>
              <div className="label">WhatsApp number (digits only, country code)</div>
              <input
                className="input font-mono"
                placeholder="250790600100"
                value={site.whatsapp}
                onChange={(e) => setSite({ ...site, whatsapp: e.target.value })}
                disabled={busy}
              />
            </div>
            <div>
              <div className="label">Google Maps pin URL</div>
              <input
                className="input"
                value={site.mapsUrl}
                onChange={(e) => setSite({ ...site, mapsUrl: e.target.value })}
                disabled={busy}
              />
            </div>
            <div>
              <div className="label">Facebook URL</div>
              <input
                className="input"
                value={site.facebookUrl}
                onChange={(e) => setSite({ ...site, facebookUrl: e.target.value })}
                disabled={busy}
              />
            </div>
            <div>
              <div className="label">Instagram URL</div>
              <input
                className="input"
                value={site.instagramUrl}
                onChange={(e) => setSite({ ...site, instagramUrl: e.target.value })}
                disabled={busy}
              />
            </div>
            <div>
              <div className="label">Site latitude</div>
              <input
                className="input font-mono text-xs"
                value={site.siteLat}
                onChange={(e) => setSite({ ...site, siteLat: e.target.value })}
                disabled={busy}
              />
            </div>
            <div>
              <div className="label">Site longitude</div>
              <input
                className="input font-mono text-xs"
                value={site.siteLng}
                onChange={(e) => setSite({ ...site, siteLng: e.target.value })}
                disabled={busy}
              />
            </div>
          </div>

          <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
            <p className="max-w-xl text-[11px] leading-relaxed text-[#5C7288]">
              Changing the site coordinates recalculates every POI distance immediately so the location
              list and radar map never drift apart.
            </p>
            <button type="button" className="btn btn-primary btn-sm" onClick={() => void saveSite()} disabled={busy}>
              {busy ? "Saving…" : "Save site settings"}
            </button>
          </div>
        </div>
      )}

      {/* ================================================================== */}
      {/* Team & roles                                                        */}
      {/* ================================================================== */}
      {tab === "team" && (
        <div className="space-y-6">
          <section className="card p-5 sm:p-6">
            <h2 className="display text-xl text-white">Invite a team member</h2>
            <p className="mt-0.5 text-xs text-[#8CA3BA]">
              There is no public sign-up. Invite creates the account and returns a one-time temporary
              password to share securely.
            </p>
            <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <div className="label">Full name</div>
                <input
                  className="input"
                  value={invite.name}
                  onChange={(e) => setInvite({ ...invite, name: e.target.value })}
                  disabled={inviting}
                />
              </div>
              <div>
                <div className="label">Email</div>
                <input
                  type="email"
                  className="input"
                  value={invite.email}
                  onChange={(e) => setInvite({ ...invite, email: e.target.value })}
                  disabled={inviting}
                />
              </div>
              <div>
                <div className="label">Role</div>
                <select
                  className="input"
                  value={invite.role}
                  onChange={(e) => setInvite({ ...invite, role: e.target.value as Role })}
                  disabled={inviting}
                >
                  {ROLES.map((r) => (
                    <option key={r} value={r}>
                      {ROLE_LABELS[r]}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <div className="label">Password (optional)</div>
                <input
                  className="input"
                  placeholder="Leave blank to auto-generate"
                  value={invite.password}
                  onChange={(e) => setInvite({ ...invite, password: e.target.value })}
                  disabled={inviting}
                />
              </div>
            </div>
            <div className="mt-3 text-[11px] leading-relaxed text-[#8CA3BA]">
              {ROLE_DESCRIPTIONS[invite.role]}
            </div>
            {inviteError && (
              <div className="mt-3">
                <Notice>{inviteError}</Notice>
              </div>
            )}
            {invited && (
              <div className="mt-3 rounded-xl border border-[#136F48]/60 bg-[#136F48]/15 px-3.5 py-3 text-xs text-[#9BE3C1]">
                <div className="font-semibold">Account created for {invited.email}.</div>
                <div className="mt-1.5 flex flex-wrap items-center gap-2">
                  <span>Temporary password:</span>
                  <code className="rounded bg-black/30 px-2 py-1 font-mono text-[12px] text-white">
                    {invited.password}
                  </code>
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => void copyPassword()}>
                    {copied ? "Copied ✓" : "Copy"}
                  </button>
                </div>
                <div className="mt-1.5 text-[11px] text-[#8CA3BA]">
                  This password is shown once. Share it over a secure channel.
                </div>
              </div>
            )}
            <div className="mt-4 flex justify-end">
              <button type="button" className="btn btn-primary btn-sm" onClick={() => void sendInvite()} disabled={inviting}>
                {inviting ? "Creating account…" : "Create account & invite"}
              </button>
            </div>
          </section>

          <section className="card overflow-hidden">
            <div className="border-b border-white/10 px-5 py-4">
              <h2 className="display text-xl text-white">Team members</h2>
              <p className="mt-0.5 text-xs text-[#8CA3BA]">
                Deactivating or revoking sessions signs the member out on their next request.
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[860px] text-left text-sm">
                <thead>
                  <tr className="border-b border-white/10 text-[10px] uppercase tracking-[0.14em] text-[#5C7288]">
                    <th className="px-4 py-3 font-semibold">Member</th>
                    <th className="px-4 py-3 font-semibold">Role</th>
                    <th className="px-4 py-3 font-semibold">Status</th>
                    <th className="px-4 py-3 font-semibold">Open leads</th>
                    <th className="px-4 py-3 text-right font-semibold">Session controls</th>
                  </tr>
                </thead>
                <tbody>
                  {users.map((user) => {
                    const isSelf = user.id === actorId;
                    const rowBusy = busyUserId === user.id;
                    return (
                      <tr key={user.id} className="border-b border-white/[0.05] last:border-0">
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-3">
                            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#C9A45C]/15 text-[10px] font-semibold text-[#E7D3A8]">
                              {initials(user.name)}
                            </span>
                            <div className="min-w-0">
                              <div className="flex items-center gap-2 font-medium text-white">
                                <span className="truncate">{user.name}</span>
                                {isSelf && <span className="chip">You</span>}
                              </div>
                              <div className="truncate text-[11px] text-[#8CA3BA]">{user.email}</div>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <select
                            className="input w-[170px]"
                            value={user.role}
                            onChange={(e) =>
                              void patchUser(user.id, { role: e.target.value }, `${user.name} is now ${ROLE_LABELS[e.target.value as Role]}.`)
                            }
                            disabled={isSelf || rowBusy}
                            title={isSelf ? "You cannot change your own role" : ROLE_DESCRIPTIONS[user.role]}
                          >
                            {ROLES.map((r) => (
                              <option key={r} value={r}>
                                {ROLE_LABELS[r]}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={cx(
                              "chip",
                              user.isActive
                                ? "border-[#136F48]/50 bg-[#136F48]/15 text-[#9BE3C1]"
                                : "border-white/10 text-[#8CA3BA]"
                            )}
                          >
                            {user.isActive ? "Active" : "Inactive"}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-[#C9D6E4]">{user.openEnquiries ?? 0}</td>
                        <td className="px-4 py-3">
                          <div className="flex flex-wrap justify-end gap-1.5">
                            {user.isActive ? (
                              <button
                                type="button"
                                className="btn btn-ghost btn-sm text-[#FFB4B4]"
                                onClick={() => setDeactivating(user)}
                                disabled={isSelf || rowBusy}
                              >
                                Deactivate
                              </button>
                            ) : (
                              <button
                                type="button"
                                className="btn btn-ghost btn-sm"
                                onClick={() =>
                                  void patchUser(user.id, { isActive: true }, `${user.name} can sign in again.`)
                                }
                                disabled={rowBusy}
                              >
                                Activate
                              </button>
                            )}
                            <button
                              type="button"
                              className="btn btn-ghost btn-sm"
                              onClick={() =>
                                void patchUser(user.id, { revokeSessions: true }, `Sessions revoked for ${user.name}.`)
                              }
                              disabled={isSelf || !user.isActive || rowBusy}
                              title={isSelf ? "You cannot revoke your own sessions" : undefined}
                            >
                              Revoke sessions
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>

          <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {ROLES.map((role) => (
              <div key={role} className="card-flat p-4">
                <div className="text-xs font-semibold uppercase tracking-[0.12em] text-[#C9A45C]">
                  {ROLE_LABELS[role]}
                </div>
                <p className="mt-1.5 text-[11px] leading-relaxed text-[#8CA3BA]">{ROLE_DESCRIPTIONS[role]}</p>
              </div>
            ))}
          </section>
        </div>
      )}

      {/* ================================================================== */}
      {/* Audit log                                                           */}
      {/* ================================================================== */}
      {tab === "audit" && (
        <div className="space-y-4">
          <div className="card flex flex-wrap items-end gap-3 p-4">
            <div className="w-[220px]">
              <div className="label">Module</div>
              <select
                className="input"
                value={auditFilter}
                onChange={(e) => void loadLogs(e.target.value)}
                disabled={auditLoading}
              >
                {AUDIT_FILTERS.map((f) => (
                  <option key={f} value={f}>
                    {f === "ALL" ? "All modules" : f}
                  </option>
                ))}
              </select>
            </div>
            <div className="pb-1 text-xs text-[#8CA3BA]">
              {auditLoading ? "Loading…" : `Showing ${logs.length} most recent entries`}
            </div>
          </div>
          {auditError && <Notice>{auditError}</Notice>}

          <div className="card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[900px] text-left text-sm">
                <thead>
                  <tr className="border-b border-white/10 text-[10px] uppercase tracking-[0.14em] text-[#5C7288]">
                    <th className="px-4 py-3 font-semibold">Date</th>
                    <th className="px-4 py-3 font-semibold">Actor</th>
                    <th className="px-4 py-3 font-semibold">Module</th>
                    <th className="px-4 py-3 font-semibold">Entity</th>
                    <th className="px-4 py-3 font-semibold">Action</th>
                    <th className="px-4 py-3 font-semibold">Before / after</th>
                  </tr>
                </thead>
                <tbody>
                  {logs.map((log) => (
                    <tr key={log.id} className="border-b border-white/[0.05] align-top last:border-0">
                      <td className="whitespace-nowrap px-4 py-3 text-xs text-[#C9D6E4]">
                        {formatDateTime(log.createdAt)}
                        {log.ipAddress && (
                          <div className="mt-0.5 font-mono text-[10px] text-[#5C7288]">{log.ipAddress}</div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs">
                        <div className="font-medium text-white">
                          {log.actorName ?? log.actorEmail ?? "System"}
                        </div>
                        <div className="mt-0.5 text-[11px] text-[#8CA3BA]">
                          {log.actorEmail ?? "Deleted user"} · {ROLE_LABELS[log.actorRole]}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs text-[#C9D6E4]">{log.entityType}</td>
                      <td className="px-4 py-3 font-mono text-[11px] text-[#8CA3BA]">{log.entityId}</td>
                      <td className="px-4 py-3">
                        <span
                          className={cx(
                            "chip",
                            log.action === "DELETE"
                              ? "border-[#C82829]/50 bg-[#C82829]/15 text-[#FFB4B4]"
                              : log.action === "CREATE" || log.action === "INVITE"
                                ? "border-[#136F48]/50 bg-[#136F48]/15 text-[#9BE3C1]"
                                : ""
                          )}
                        >
                          {log.action}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <details>
                          <summary className="cursor-pointer text-xs font-medium text-[#9FD0F2]">
                            View JSON diff
                          </summary>
                          <div className="mt-2 grid gap-2 lg:grid-cols-2">
                            <div>
                              <div className="label">Before</div>
                              <pre className="max-h-64 overflow-auto rounded-lg border border-white/[0.06] bg-[#0A1622] p-3 font-mono text-[10.5px] leading-relaxed text-[#9FB3C8]">
                                {log.beforeJson ? JSON.stringify(log.beforeJson, null, 2) : "—"}
                              </pre>
                            </div>
                            <div>
                              <div className="label">After</div>
                              <pre className="max-h-64 overflow-auto rounded-lg border border-white/[0.06] bg-[#0A1622] p-3 font-mono text-[10.5px] leading-relaxed text-[#9FB3C8]">
                                {log.afterJson ? JSON.stringify(log.afterJson, null, 2) : "—"}
                              </pre>
                            </div>
                          </div>
                        </details>
                      </td>
                    </tr>
                  ))}
                  {logs.length === 0 && (
                    <tr>
                      <td colSpan={6} className="px-4 py-10 text-center text-sm text-[#8CA3BA]">
                        No audit entries for this module yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={!!deactivating}
        title={deactivating ? `Deactivate ${deactivating.name}?` : "Deactivate member?"}
        message={
          deactivating
            ? `${deactivating.name} will be signed out immediately and cannot sign in again until reactivated. Their audit history and assigned leads are kept.`
            : ""
        }
        confirmLabel="Deactivate & revoke access"
        busy={busyUserId === deactivating?.id}
        onCancel={() => setDeactivating(null)}
        onConfirm={() => {
          if (deactivating) {
            void patchUser(deactivating.id, { isActive: false }, `${deactivating.name} was deactivated and signed out.`);
          }
        }}
      />
    </div>
  );
}
