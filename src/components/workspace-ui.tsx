"use client";
import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import {
  Layers3,
  AppWindow,
  Variable,
  Users,
  Clock3,
  Settings2,
  Menu as MenuIcon,
  MoreHorizontal,
  X,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { signOut } from "next-auth/react";
import type {
  WorkspaceUser,
  VariableDefinitionSummary,
} from "@/lib/workspace-types";
import { SaveQueue } from "@/lib/save-queue";
import { menuPosition } from "@/lib/menu-position";
import { Version2Brand } from "./version2-brand";

export const doc = (text: string) => ({
  type: "doc",
  content: [
    { type: "paragraph", content: text ? [{ type: "text", text }] : [] },
  ],
});
export class MutationGate {
  private active = false;
  enter() {
    if (this.active) return false;
    this.active = true;
    return true;
  }
  leave() {
    this.active = false;
  }
}
export const textOf = (
  node: import("@/lib/template-engine").RichNode,
): string =>
  [node.text, ...(node.content ?? []).map(textOf)].filter(Boolean).join(" ");
export async function api(url: string, method = "GET", body?: unknown) {
  const response = await fetch(url, {
    method,
    cache: "no-store",
    ...(body !== undefined
      ? {
          headers: { "content-type": "application/json" },
          body: JSON.stringify(body),
        }
      : {}),
  });
  if (!response.ok) {
    const result = await response.json().catch(() => ({}));
    const messages: Record<string, string> = {
      group_changed_reload: "Someone else changed this group. Your draft is retained; reload the latest version before retrying.",
      group_membership_changed: "This group’s membership changed. Restore moved/added content first; nothing was overwritten.",
      group_order_changed: "This group’s saved position conflicts with current content. Resolve the order before restoring.",
      invalid_condition_field_or_value: "Select an enabled approved scalar field and a literal of the same type.",
      invalid_structure: "This move would create an invalid structure or cycle. Choose a different branch.",
      condition_depth_exceeded: "Conditional groups can be nested at most ten levels deep.",
      if_branch_required: "A group must retain an IF branch.",
      else_already_exists: "Only one ELSE branch is allowed, and it must be last.",
      template_changed_reload:
        "This template changed in another session. Reload the latest version before retrying.",
      step_changed_reload:
        "Someone else changed this step. Refresh its latest state before retrying; your draft has been kept.",
      inherited_step_read_only:
        "Inherited steps can only be edited in their global template.",
      template_has_org_links:
        "This global template is linked by organization templates. Remove those links before deleting it.",
      global_template_unavailable:
        "The linked global template is unavailable. Restore it before continuing.",
      checklist_context_invalid:
        "Checklist creation is blocked. Review the org template’s Variables and Validation panels.",
      empty_checklist:
        "This template resolves to no steps. Add instructions before starting a checklist.",
      checklist_step_limit:
        "The resolved checklist exceeds 1,000 steps. Nothing was created.",
      creation_key_conflict:
        "This creation request was already used for another checklist. Close this dialog and start a new request.",
      creation_busy_retry:
        "Another request is finishing. Retry with the same checklist details.",
      notes_too_long:
        "Notes and skip reasons must be no longer than 2,000 characters.",
      order_changed_reload:
        "The step order changed in another session. Reload before trying again.",
      order_membership_changed:
        "Steps were added or removed after this revision. Restore their membership before restoring this order.",
      invalid_anchor:
        "Choose an active global step as the organization step’s anchor.",
      invalid_restored_anchor:
        "This order revision refers to an unavailable anchor.",
      repeat_variable_must_be_active_list:
        "Repetition requires an active list variable.",
      invalid_request_body: "Check the required fields before saving.",
      request_failed: "The request could not be completed. Try again.",
      forbidden: "Your role does not allow this action.",
      folder_not_found: "That folder no longer exists in this organization.",
      folder_name_taken: "This organization already has a folder with that name.",
      folder_not_empty: "This folder still contains checklists. Archived checklists count too.",
      checklist_not_found: "A selected checklist is no longer available. Refresh and try again.",
      checklist_folder_changed: "The checklist was moved by someone else. Refresh and try again.",
      unauthorized: "Your session expired. Sign in again.",
    };
    throw new Error(
      messages[result.error] ??
        "The request could not be completed. Reload and try again.",
    );
  }
  return response.status === 204 ? null : response.json();
}
export function useSaves() {
  const [state, setState] = useState<"saved" | "saving" | "error">("saved");
  const [queue] = useState(
    () =>
      new SaveQueue(async (url, body) => {
        await api(url, "PATCH", body);
      }, setState),
  );
  useEffect(() => {
    const handler = (event: BeforeUnloadEvent) => {
      if (queue.hasPending()) {
        event.preventDefault();
        event.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", handler);
    return () => {
      queue.dispose();
      window.removeEventListener("beforeunload", handler);
    };
  }, [queue]);
  return { state, queue };
}
export function WorkspaceShell({
  user,
  active,
  counts = {},
  beforeNavigate,
  children,
}: {
  user: WorkspaceUser;
  active: "templates" | "organizations" | "variables" | "users" | "history";
  counts?: Record<string, number>;
  beforeNavigate?: () => Promise<void>;
  children: ReactNode;
}) {
  const [mobile, setMobile] = useState(false);
  const [error, setError] = useState("");
  const navigationId = useId();
  const router = useRouter();
  const links = [
    {
      key: "organizations",
      label: "Organizations",
      href: "/organizations",
      icon: AppWindow,
    },
    {
      key: "templates",
      label: "Global templates",
      href: "/global-templates",
      icon: Layers3,
    },
    ...(user.role === "admin"
      ? [
          {
            key: "variables",
            label: "Variables",
            href: "/admin/variables",
            icon: Variable,
          },
          { key: "users", label: "Users", href: "/admin/users", icon: Users },
          {
            key: "history",
            label: "History",
            href: "/admin/history",
            icon: Clock3,
          },
        ]
      : []),
  ];
  return (
    <div className="min-h-screen bg-background lg:grid lg:grid-cols-[224px_minmax(0,1fr)]">
      <a
        href="#main-content"
        className="sr-only absolute top-3 left-3 z-50 rounded-lg bg-white px-4 py-2 text-brand focus:not-sr-only focus:absolute"
      >
        Skip to main content
      </a>
      <div className="flex min-h-14 items-center justify-between gap-3 border-b bg-topbar px-4 lg:hidden">
        <div className={mobile ? "invisible" : undefined}><Version2Brand /></div>
        <button
          type="button"
          aria-label="Open navigation"
          aria-controls={navigationId}
          aria-expanded={mobile}
          className="grid size-9 place-items-center rounded-lg border bg-white text-brand"
          onClick={() => setMobile(!mobile)}
        >
          <MenuIcon size={20} aria-hidden="true" />
        </button>
      </div>
      <aside
        id={navigationId}
        className={`${mobile ? "fixed inset-y-0 left-0 z-40 flex w-[224px] shadow-xl" : "hidden"} h-dvh flex-col overflow-y-auto bg-sidebar text-white lg:sticky lg:top-0 lg:flex lg:shadow-none`}
      >
        <div className="flex min-h-[76px] shrink-0 items-center justify-between gap-3 px-[18px]">
          <Version2Brand />
          {mobile && (
            <button
              type="button"
              aria-label="Close navigation"
              className="grid size-8 place-items-center rounded-lg text-sidebar-text hover:bg-sidebar-hover hover:text-white lg:hidden"
              onClick={() => setMobile(false)}
            >
              <X size={16} aria-hidden="true" />
            </button>
          )}
        </div>
        <nav aria-label="Workspace" className="flex-1 space-y-1 px-[18px] py-4">
          {links.map(({ key, label, href, icon: Icon }) => (
            <a
              key={key}
              href={href}
              aria-current={key === active ? "page" : undefined}
              onClick={(event) => {
                if (beforeNavigate) {
                  event.preventDefault();
                  void beforeNavigate()
                    .then(() => router.push(href))
                    .catch(() =>
                      setError("Save failed. Retry before leaving."),
                    );
                }
              }}
              className={`focus-ring flex items-center gap-3 rounded-lg px-3 py-2.5 text-xs ${key === active ? "bg-sidebar-active text-white shadow-[inset_3px_0_var(--brand-teal)]" : "text-sidebar-text hover:bg-sidebar-hover hover:text-white"}`}
            >
              <Icon size={17} aria-hidden="true" />
              <span className="flex-1">{label}</span>
              {counts[key] !== undefined && (
                <span className="text-[10px] text-sidebar-text">{counts[key]}</span>
              )}
            </a>
          ))}
        </nav>
        {error && (
          <p role="alert" className="mx-[18px] rounded-lg bg-warning-tint p-3 text-xs text-warning">
            {error}
          </p>
        )}
        <div className="m-[18px] rounded-lg border border-white/15 p-3 text-xs text-sidebar-text">
          Organization sync status is available in Variables and Validation.
        </div>
        <div className="flex items-center gap-3 border-t border-white/10 p-4">
          <div className="grid size-[31px] shrink-0 place-items-center rounded-full bg-sidebar-active text-xs font-bold">
            {(user.name || user.email)
              .split(/[ @]/)
              .map((p) => p[0])
              .slice(0, 2)
              .join("")
              .toUpperCase()}
          </div>
          <div className="min-w-0 flex-1">
            <div className="truncate text-xs font-semibold">
              {user.name || user.email}
            </div>
            <div className="text-[10px] capitalize text-sidebar-text">
              {user.role}
            </div>
          </div>
          <ActionMenu
            label="Account"
            placement="up"
            icon={<Settings2 size={16} />}
            actions={[
              { label: user.email, disabled: true },
              { label: `Role: ${user.role}`, disabled: true },
              {
                label: "Sign out",
                onClick: async () => {
                  await beforeNavigate?.();
                  await signOut({ redirectTo: "/" });
                },
              },
            ]}
          />
        </div>
      </aside>
      <main id="main-content" tabIndex={-1} className="min-w-0">{children}</main>
    </div>
  );
}
export type MenuAction = {
  label: string;
  onClick?: () => void | Promise<void>;
  disabled?: boolean;
  danger?: boolean;
};
export function ActionMenu({
  label,
  actions,
  icon = <MoreHorizontal size={18} />,
  placement = "down",
}: {
  label: string;
  actions: MenuAction[];
  icon?: ReactNode;
  placement?: "up" | "down";
}) {
  const [open, setOpen] = useState(false),
    [error, setError] = useState("");
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const menuId = useId();
  useLayoutEffect(() => {
    if (!open) return;
    const popup = menu.current, button = trigger.current;
    if (!popup || !button) return;
    const reposition = () => {
      const viewport = window.visualViewport;
      const bounds = {
        left: viewport?.offsetLeft ?? 0,
        top: viewport?.offsetTop ?? 0,
        width: viewport?.width ?? (document.documentElement.clientWidth || window.innerWidth),
        height: viewport?.height ?? window.innerHeight,
      };
      popup.style.maxWidth = `${Math.max(0, bounds.width - 16)}px`;
      const position = menuPosition(button.getBoundingClientRect(), {
        width: popup.getBoundingClientRect().width,
        height: popup.scrollHeight,
      }, bounds, placement);
      popup.style.left = `${position.left}px`;
      popup.style.top = `${position.top}px`;
      popup.style.maxHeight = `${position.maxHeight}px`;
      popup.style.visibility = "visible";
    };
    const outside = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node) && !popup.contains(e.target as Node)) setOpen(false);
    };
    // Escape clipping and transformed drag rows, then measure before painting.
    reposition();
    document.addEventListener("pointerdown", outside);
    window.addEventListener("resize", reposition);
    document.addEventListener("scroll", reposition, true);
    window.visualViewport?.addEventListener("resize", reposition);
    window.visualViewport?.addEventListener("scroll", reposition);
    const observer = typeof ResizeObserver !== "undefined" ? new ResizeObserver(reposition) : null;
    observer?.observe(button);
    observer?.observe(popup);
    popup.querySelector<HTMLButtonElement>('[role="menuitem"]:not(:disabled)')?.focus({ preventScroll: true });
    return () => {
      document.removeEventListener("pointerdown", outside);
      window.removeEventListener("resize", reposition);
      document.removeEventListener("scroll", reposition, true);
      window.visualViewport?.removeEventListener("resize", reposition);
      window.visualViewport?.removeEventListener("scroll", reposition);
      observer?.disconnect();
    };
  }, [open, placement]);
  return (
    <div
      ref={root}
      className="relative inline-block"
      onKeyDown={(e) => {
        if (open && (e.key === "Escape" || e.key === "Tab")) {
          setOpen(false);
          trigger.current?.focus();
          if (e.key === "Escape") {
            e.preventDefault();
            e.stopPropagation();
          }
        }
        if (["ArrowDown", "ArrowUp", "Home", "End"].includes(e.key) && open) {
          e.preventDefault();
          const items = Array.from(
            menu.current!.querySelectorAll<HTMLButtonElement>(
              '[role="menuitem"]:not(:disabled)',
            ),
          );
          const i = items.indexOf(document.activeElement as HTMLButtonElement);
          items[
            e.key === "Home"
              ? 0
              : e.key === "End"
                ? items.length - 1
                : (i + (e.key === "ArrowDown" ? 1 : -1) + items.length) %
                  items.length
          ]?.focus();
        }
      }}
    >
      <button
        ref={trigger}
        type="button"
        aria-label={label}
        aria-expanded={open}
        aria-haspopup="menu"
        aria-controls={open ? menuId : undefined}
        onClick={() => setOpen(!open)}
        className="focus-ring rounded-lg p-2 hover:bg-highlight/20"
      >
        {icon}
      </button>
      {open && createPortal(
        <div
          ref={menu}
          id={menuId}
          role="menu"
          aria-label={label}
          style={{ visibility: "hidden" }}
          className="fixed z-50 w-52 overflow-y-auto overscroll-contain rounded-xl border border-line bg-white p-1 text-foreground shadow-xl"
        >
          {actions.map((a) => (
            <button
              key={a.label}
              role="menuitem"
              disabled={a.disabled}
              className={`block w-full rounded-lg px-3 py-2 text-left text-xs hover:bg-topbar disabled:opacity-45 ${a.danger ? "text-danger" : ""}`}
              onClick={() => {
                setOpen(false);
                setError("");
                trigger.current?.focus({ preventScroll: true });
                Promise.resolve(a.onClick?.()).catch((e) =>
                  setError(e.message),
                );
              }}
            >
              {a.label}
            </button>
          ))}
        </div>,
        document.body,
      )}
      {error && (
        <span
          role="alert"
          className="absolute right-0 z-30 w-56 rounded-lg bg-danger-tint p-3 text-xs text-danger"
        >
          {error}
        </span>
      )}
    </div>
  );
}
export function Modal({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      className="workspace-dialog fixed inset-0 m-auto h-fit max-h-[88dvh] w-[min(680px,calc(100%_-_28px))] overflow-y-auto p-0"
    >
      <div className="flex items-center justify-between gap-3 border-b bg-topbar px-5 py-4 sm:px-7 sm:py-6">
        <h2 className="text-[21px] leading-tight font-bold">{title}</h2>
        <button
          type="button"
          aria-label="Close dialog"
          onClick={onClose}
          className="focus-ring grid size-[34px] shrink-0 place-items-center rounded-full text-muted hover:bg-highlight"
        >
          <X size={18} />
        </button>
      </div>
      <div className="p-5 text-xs leading-relaxed sm:p-7">{children}</div>
    </dialog>
  );
}
export function TextPrompt({
  title,
  label,
  initialValue = "",
  submitLabel = "Save",
  required = true,
  maxLength = 200,
  suggestions = [],
  errorMessage = "",
  onClose,
  onSubmit,
}: {
  title: string;
  label: string;
  initialValue?: string;
  submitLabel?: string;
  required?: boolean;
  maxLength?: number;
  suggestions?: string[];
  errorMessage?: string;
  onClose: () => void;
  onSubmit: (value: string) => void | Promise<void>;
}) {
  const [value, setValue] = useState(initialValue);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  return (
    <Modal title={title} onClose={onClose}>
      <form
        className="space-y-4"
        onSubmit={async (event) => {
          event.preventDefault();
          const text = value.trim();
          if (saving || (required && !text)) return;
          setSaving(true);
          setError("");
          try {
            await onSubmit(text);
          } catch {
            setError("Unable to save. Please check the value and retry.");
          } finally {
            setSaving(false);
          }
        }}
      >
        <label className="block text-sm">
          {label}
          <input
            autoFocus
            required={required}
            maxLength={maxLength}
            value={value}
            disabled={saving}
            list={suggestions.length ? "prompt-suggestions" : undefined}
            onChange={(event) => setValue(event.target.value)}
            className="mt-2 w-full rounded-lg border p-3"
          />
        </label>
        {suggestions.length > 0 && (
          <datalist id="prompt-suggestions">
            {suggestions.map((suggestion) => (
              <option key={suggestion} value={suggestion} />
            ))}
          </datalist>
        )}
        {(error || errorMessage) && (
          <p role="alert" className="text-sm text-danger">
            {error || errorMessage}
          </p>
        )}
        <div className="flex justify-end gap-2">
          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            className="rounded-lg border px-4 py-2 text-sm"
          >
            Cancel
          </button>
          <button
            disabled={saving || (required && !value.trim())}
            className="rounded-lg bg-primary hover:bg-brand px-4 py-2 text-sm text-white disabled:opacity-50"
          >
            {saving ? "Saving…" : submitLabel}
          </button>
        </div>
      </form>
    </Modal>
  );
}
export function RepeatControl({
  value,
  definitions,
  disabled,
  onChange,
}: {
  value: string | null;
  definitions: VariableDefinitionSummary[];
  disabled?: boolean;
  onChange: (id: string | null) => void;
}) {
  const available = definitions.filter(
    (d) => d.enabled && d.cardinality === "list",
  );
  const [choosing, setChoosing] = useState(false);
  return (
    <fieldset
      disabled={disabled}
      className="rounded-xl border border-line p-3"
    >
      <label className="flex gap-3 text-xs">
        <input
          type="checkbox"
          checked={!!value || choosing}
          onChange={(e) => {
            if (!e.target.checked) {
              setChoosing(false);
              onChange(null);
            } else setChoosing(true);
          }}
        />
        Repeat for a list variable
      </label>
      {(value || choosing) && (
        <select
          aria-label="Repeat list variable"
          value={value ?? ""}
          onChange={(e) => {
            if (e.target.value) {
              onChange(e.target.value);
              setChoosing(false);
            }
          }}
          className="mt-3 w-full rounded-lg border p-2 text-xs"
        >
          <option value="">Choose a list variable</option>
          {value && !available.some((d) => d.id === value) && (
            <option value={value}>Unavailable list variable</option>
          )}
          {available.map((d) => (
            <option key={d.id} value={d.id}>
              {d.label} ({d.key})
            </option>
          ))}
        </select>
      )}
      {choosing && !value && (
        <p className="mt-2 text-xs text-warning">
          Select a list to enable repetition.
        </p>
      )}
      {!available.length && (
        <p className="mt-2 text-xs text-muted">
          No active list variables configured.
        </p>
      )}
    </fieldset>
  );
}
export function HistoryDialog({
  entities,
  canEdit,
  onClose,
  onRestored,
}: {
  entities: { type: string; id: string }[];
  canEdit: boolean;
  onClose: () => void;
  onRestored: () => Promise<void>;
}) {
  const [rows, setRows] = useState<
      {
        id: string;
        entityType: string;
        action: string;
        createdAt: string;
        snapshot: Record<string, unknown>;
      }[]
    >([]),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  useEffect(() => {
    let alive = true;
    void Promise.all(
      entities.map((e) =>
        api(`/api/revisions?entityType=${e.type}&entityId=${e.id}`),
      ),
    )
      .then((results) => {
        if (alive)
          setRows(
            results
              .flatMap((r) => r.data)
              .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
          );
      })
      .catch(() => setError("History could not be loaded."));
    return () => {
      alive = false;
    };
  }, [entities]);
  return (
    <Modal title="Version history" onClose={onClose}>
      {error && (
        <p role="alert" className="mb-3 text-sm text-danger">
          {error}
        </p>
      )}
      {!rows.length && (
        <p className="text-sm text-muted">No revisions available.</p>
      )}
      <div className="space-y-3">
        {rows.map((row) => (
          <div key={row.id} className="rounded-xl border bg-white p-3">
            <div className="flex justify-between gap-3">
              <div>
                <p className="text-xs font-semibold">
                  {row.entityType.replaceAll("_", " ")} · {row.action}
                </p>
                <time className="text-xs text-muted">
                  {new Date(row.createdAt).toLocaleString()}
                </time>
              </div>
              {canEdit && (
                <button
                  disabled={busy}
                  className="rounded-lg border px-3 text-xs disabled:opacity-50"
                  onClick={async () => {
                    if (
                      !window.confirm(
                        "Restore this revision? The current state will be recorded in history.",
                      )
                    )
                      return;
                    setBusy(true);
                    try {
                      await api(`/api/revisions/${row.id}/restore`, "POST");
                      await onRestored();
                      onClose();
                    } catch (e) {
                      setError((e as Error).message);
                    } finally {
                      setBusy(false);
                    }
                  }}
                >
                  Restore
                </button>
              )}
            </div>
            <p className="mt-2 text-sm">
              {String(
                row.snapshot.title ?? row.snapshot.name ?? "Template order",
              )}
            </p>
          </div>
        ))}
      </div>
    </Modal>
  );
}
