"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import type {
  ActivityEntry,
  ChecklistDetail,
  ChecklistFolder,
  ChecklistStep,
  WorkspaceUser,
} from "@/lib/workspace-types";
import {
  WorkspaceShell,
  Modal,
  ActionMenu,
  MutationGate,
  api,
} from "./workspace-ui";
import { RichInstructions } from "./rich-instructions";
import { ChecklistDeleteDialog } from "./checklist-delete-dialog";
import { checklistPath, organizationPath } from "@/lib/organization-paths";
type Draft = { value: string; expectedVersion: number };
export function ChecklistRun({
  initial,
  user,
  folders = [],
}: {
  initial: ChecklistDetail;
  user: WorkspaceUser;
  folders?: ChecklistFolder[];
}) {
  const router = useRouter(),
    [data, setData] = useState(initial),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [confirmDelete, setConfirmDelete] = useState(false),
    [drafts, setDrafts] = useState<Record<string, Draft>>({}),
    [activity, setActivity] = useState<{
      data: ActivityEntry[];
      page: number;
      hasMore: boolean;
    } | null>(null),
    [move, setMove] = useState<{ expectedFolderId: string | null; destinationId: string } | null>(null),
    [page, setPage] = useState(1),
    [gate] = useState(() => new MutationGate());
  async function fetchLatest() {
    const result = await api(
      `/api/checklists/${data.id}${user.role === "admin" ? "?includeDeleted=true" : ""}`,
    );
    setData(result.data);
    return result.data as ChecklistDetail;
  }
  useEffect(() => {
    const handler = (event: BeforeUnloadEvent) => {
      if (Object.keys(drafts).length) {
        event.preventDefault();
        event.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [drafts]);
  async function send(
    current: ChecklistDetail,
    id: string,
    changes: {
      status?: ChecklistStep["status"];
      notes?: string;
    },
  ) {
    const step = current.steps.find((entry) => entry.id === id)!;
    const draft = drafts[id],
      notes = changes.notes ?? draft?.value;
    const result = await api(
      `/api/checklists/${data.id}/steps/${id}`,
      "PATCH",
      {
        ...changes,
        ...(notes !== undefined ? { notes } : {}),
        expectedVersion: draft?.expectedVersion ?? step.version,
      },
    );
    if (notes !== undefined)
      setDrafts((previous) => {
        const next = { ...previous };
        if (next[id]?.value === notes) delete next[id];
        return next;
      });
    setData(result.data);
    return result.data as ChecklistDetail;
  }
  async function flushNotes() {
    let current = data;
    for (const [id, draft] of Object.entries(drafts))
      current = await send(current, id, { notes: draft.value });
    return current;
  }
  async function action(
    work: (current: ChecklistDetail) => Promise<void>,
    flush = false,
  ) {
    if (!gate.enter()) return;
    setBusy(true);
    setError("");
    try {
      const current = flush ? await flushNotes() : data;
      await work(current);
    } catch (failure) {
      setError((failure as Error).message);
    } finally {
      gate.leave();
      setBusy(false);
    }
  }
  async function beforeNavigate() {
    if (!gate.enter()) throw new Error("Wait for the current save to finish.");
    setBusy(true);
    try {
      await flushNotes();
    } finally {
      gate.leave();
      setBusy(false);
    }
  }
  async function history(historyPage = 1) {
    const result = await api(
      `/api/checklists/${data.id}/activity?page=${historyPage}`,
    );
    setActivity(result);
  }
  const visible = data.steps.slice((page - 1) * 50, page * 50);
  const completed = data.completed + data.skipped;
  const folder = folders.find((entry) => entry.id === data.folderId);
  const returnPath = organizationPath(data.organizationId, data.folderId);
  const canMove = user.role !== "viewer" && !data.deletedAt && folders.some((entry) => entry.id !== data.folderId);
  return (
    <WorkspaceShell
      user={user}
      active="organizations"
      beforeNavigate={beforeNavigate}
    >
      <header className="page-header flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <a href={returnPath} className="text-xs text-brand underline" onClick={(event) => {
            if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
            event.preventDefault();
            void action(async () => router.push(returnPath), true);
          }}>
            {data.organizationName} / {folder?.name ?? (data.folderId ? "Folder" : "Unfiled checklists")}
          </a>
          <h1 className="page-title mt-1">{data.name}</h1>
          <p className="mt-2 text-xs text-muted">
            Frozen at creation · org template v{data.templateVersion} · global
            template v{data.globalTemplateVersion}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            disabled={busy}
            className="rounded-xl border px-3 py-2 text-sm"
            onClick={() =>
              void action(async () => {
                await fetchLatest();
              })
            }
          >
            Refresh
          </button>
          <button
            disabled={busy}
            className="rounded-xl border px-3 py-2 text-sm"
            onClick={() => void action(async () => history())}
          >
            Activity
          </button>
          {canMove && <button type="button" disabled={busy} className="rounded-xl border px-3 py-2 text-sm" onClick={() => {
            setError("");
            setMove({ expectedFolderId: data.folderId, destinationId: "" });
          }}>Move to folder</button>}
          {user.role === "admin" && (
            <ActionMenu
              label="Checklist actions"
              actions={[
                {
                  label: data.deletedAt
                    ? "Restore checklist"
                    : "Delete checklist",
                  danger: !data.deletedAt,
                  disabled: busy,
                  onClick: () => {
                    if (!data.deletedAt) {
                      setError("");
                      setConfirmDelete(true);
                    } else if (window.confirm("Restore this frozen checklist?")) {
                      return action(async (current) => {
                        await api(`/api/checklists/${current.id}/restore`, "POST");
                        await fetchLatest();
                      }, true);
                    }
                  },
                },
              ]}
            />
          )}
        </div>
      </header>
      <div className="space-y-5 p-6">
        <section className="rounded-2xl border bg-white p-5">
          <div className="flex flex-wrap justify-between gap-3 text-sm">
            <span className={`font-bold ${data.deletedAt ? "text-warning" : data.status === "completed" ? "text-good" : "text-brand"}`}>
              {data.deletedAt
                ? "Deleted checklist"
                : data.status === "completed"
                  ? "Finished"
                  : "In progress"}
            </span>
            <span className="tabular-nums">
              {completed} of {data.total} complete
              {data.skipped > 0 && ` · ${data.skipped} not applicable`}
            </span>
          </div>
          <div className="mt-3 h-2 overflow-hidden rounded-full bg-highlight">
            <div
              className={`h-full ${data.status === "completed" ? "bg-good-solid" : "bg-primary"}`}
              style={{
                width: `${data.total ? (completed / data.total) * 100 : 0}%`,
              }}
            />
          </div>
        </section>
        {error && (
          <p
            role="alert"
            className="rounded-xl bg-danger-tint p-4 text-sm text-danger"
          >
            {error} Your unsaved notes remain here. Refresh to review the latest
            state.
          </p>
        )}
        {data.deletedAt && (
          <p className="rounded-xl bg-warning-tint p-4 text-sm text-warning">
            This checklist is read-only until an administrator restores it.
          </p>
        )}
        {visible.map((step) => (
          <article key={step.id} className="rounded-2xl border bg-white p-5">
            <div className="flex items-start gap-3">
              <input
                aria-label={`Complete step ${step.position}: ${step.title}`}
                type="checkbox"
                checked={step.status !== "pending"}
                disabled={busy || !!data.deletedAt}
                className="mt-1 size-5 accent-primary"
                onChange={(event) => {
                  const status = event.target.checked ? "completed" : "pending";
                  void action(async (current) => {
                    await send(current, step.id, { status });
                  });
                }}
              />
              <div className="min-w-0 flex-1">
                <h2 className="font-semibold">
                  {step.position}. {step.title}
                </h2>
                <p className="mt-1 text-xs text-muted">
                  {step.status === "skipped" ? "Not applicable" : step.status}
                  {step.statusChangedAt
                    ? ` · ${data.people[step.statusChangedBy ?? ""] ?? "Team member"} · ${new Date(step.statusChangedAt).toLocaleString()}`
                    : ""}
                </p>
              </div>
              <button
                type="button"
                aria-pressed={step.status === "skipped"}
                disabled={busy || !!data.deletedAt}
                className="rounded-lg border px-3 py-2 text-xs aria-pressed:border-primary aria-pressed:bg-well aria-pressed:text-brand disabled:opacity-40"
                onClick={() => {
                  const status = step.status === "skipped" ? "pending" : "skipped";
                  void action(async (current) => {
                    await send(current, step.id, { status });
                  });
                }}
              >
                Not applicable
              </button>
            </div>
            <div className="ml-8 mt-4">
              <RichInstructions value={step.body} />
            </div>
            {step.status === "skipped" && step.skipReason && (
              <p className="ml-8 mt-4 rounded-lg bg-topbar p-3 text-sm text-foreground">
                Reason: {step.skipReason}
              </p>
            )}
            <div className="ml-8 mt-5">
              <label className="block text-xs text-muted">
                Step notes
                <textarea
                  aria-label={`Notes for step ${step.position}`}
                  maxLength={2000}
                  rows={2}
                  disabled={busy || !!data.deletedAt}
                  value={drafts[step.id]?.value ?? step.notes}
                  className="mt-2 w-full rounded-xl border p-3 text-sm"
                  onChange={(event) =>
                    setDrafts((current) => ({
                      ...current,
                      [step.id]: {
                        value: event.target.value,
                        expectedVersion:
                          current[step.id]?.expectedVersion ?? step.version,
                      },
                    }))
                  }
                />
              </label>
              <p className="mt-1 text-[10px] text-muted">
                Do not enter passwords or API keys. Maximum 2,000 characters.
              </p>
              {drafts[step.id] && (
                <div className="mt-2 flex flex-wrap gap-3 text-xs">
                  {drafts[step.id].expectedVersion !== step.version ? (
                    <>
                      <span className="text-warning">
                        This step changed while you were editing. Compare your
                        notes with the latest saved notes:{" "}
                        {step.notes || "(empty)"}
                      </span>
                      <button
                        className="underline"
                        onClick={() => {
                          if (
                            window.confirm(
                              "Replace the latest saved notes with your draft on the next save?",
                            )
                          )
                            setDrafts((current) => ({
                              ...current,
                              [step.id]: {
                                ...current[step.id],
                                expectedVersion: step.version,
                              },
                            }));
                        }}
                      >
                        Use my draft
                      </button>
                    </>
                  ) : (
                    <button
                      disabled={busy}
                      className="text-brand underline"
                      onClick={() =>
                        void action(async (current) => {
                          await send(current, step.id, {
                            notes: drafts[step.id].value,
                          });
                        })
                      }
                    >
                      Save notes
                    </button>
                  )}
                  <button
                    disabled={busy}
                    className="underline"
                    onClick={() =>
                      setDrafts((current) => {
                        const next = { ...current };
                        delete next[step.id];
                        return next;
                      })
                    }
                  >
                    Discard draft
                  </button>
                </div>
              )}
            </div>
          </article>
        ))}
        {data.total > 50 && (
          <div className="flex justify-between text-sm">
            <button
              disabled={page <= 1 || busy}
              className="rounded-lg border px-3 py-2"
              onClick={() => void action(async () => setPage(page - 1), true)}
            >
              Previous steps
            </button>
            <span>Steps page {page}</span>
            <button
              disabled={page * 50 >= data.total || busy}
              className="rounded-lg border px-3 py-2"
              onClick={() => void action(async () => setPage(page + 1), true)}
            >
              Next steps
            </button>
          </div>
        )}
        <details className="rounded-xl border bg-white p-4">
          <summary className="cursor-pointer text-sm">
            Frozen variable values
          </summary>
          <pre className="mt-4 max-h-80 overflow-auto whitespace-pre-wrap text-xs">
            {JSON.stringify(data.variableSnapshot, null, 2)}
          </pre>
        </details>
      </div>
      {confirmDelete && (
        <ChecklistDeleteDialog
          count={1}
          busy={busy}
          error={error}
          onClose={() => { if (!busy) setConfirmDelete(false); }}
          onConfirm={() => void action(async (current) => {
            await api(`/api/checklists/${current.id}`, "DELETE");
            setConfirmDelete(false);
            router.push(organizationPath(current.organizationId, current.folderId));
          }, true)}
        />
      )}
      {move && (
        <Modal title="Move checklist" onClose={() => { if (!busy) setMove(null); }}>
          <form className="space-y-4" onSubmit={(event) => {
            event.preventDefault();
            if (!move.destinationId) return;
            void action(async (current) => {
              await api(`/api${checklistPath(current.organizationId, current.id)}/folder`, "PATCH", {
                folderId: move.destinationId, expectedFolderId: move.expectedFolderId,
              });
              setData((latest) => ({ ...latest, folderId: move.destinationId }));
              setMove(null);
            }, true);
          }}>
            <label className="block text-sm">
              Destination folder
              <select required disabled={busy} value={move.destinationId} className="mt-2 w-full rounded-xl border p-3"
                onChange={(event) => setMove({ ...move, destinationId: event.target.value })}>
                <option value="">Choose a folder</option>
                {folders.filter((entry) => entry.id !== move.expectedFolderId).map((entry) => <option key={entry.id} value={entry.id}>{entry.name}</option>)}
              </select>
            </label>
            {error && <p role="alert" className="text-sm text-danger">{error}</p>}
            <button disabled={busy || !move.destinationId} className="rounded-xl bg-primary hover:bg-brand px-4 py-2 text-sm text-white disabled:opacity-40">Move checklist</button>
          </form>
        </Modal>
      )}
      {activity && (
        <Modal title="Checklist activity" onClose={() => setActivity(null)}>
          <div className="space-y-4">
            {activity.data.map((entry) => (
              <article key={entry.id} className="rounded-xl border p-4">
                <p className="text-sm font-semibold">
                  {entry.actor} · {entry.event.replaceAll("_", " ")}
                </p>
                <p className="mt-1 text-xs text-muted">
                  {new Date(entry.createdAt).toLocaleString()}
                  {entry.stepId
                    ? ` · step ${data.steps.find((step) => step.id === entry.stepId)?.position ?? "unavailable"}`
                    : ""}
                </p>
                {Object.keys(entry.changes).length > 0 && (
                  <pre className="mt-3 overflow-auto whitespace-pre-wrap text-xs">
                    {JSON.stringify(entry.changes, null, 2)}
                  </pre>
                )}
              </article>
            ))}
            {!activity.data.length && (
              <p className="text-sm text-muted">No activity recorded.</p>
            )}
            <div className="flex justify-between">
              <button
                disabled={activity.page <= 1 || busy}
                className="rounded-lg border px-3 py-2 text-xs"
                onClick={() =>
                  void action(async () => history(activity.page - 1))
                }
              >
                Previous
              </button>
              <button
                disabled={!activity.hasMore || busy}
                className="rounded-lg border px-3 py-2 text-xs"
                onClick={() =>
                  void action(async () => history(activity.page + 1))
                }
              >
                Next
              </button>
            </div>
          </div>
        </Modal>
      )}
    </WorkspaceShell>
  );
}
