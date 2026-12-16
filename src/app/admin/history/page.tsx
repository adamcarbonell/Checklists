import { redirect } from "next/navigation";
import { AdminWorkspace } from "@/components/admin-shell";
import { hasDatabase } from "@/db/client";
import { currentUser } from "@/lib/access";
import { loadAuditHistory } from "@/lib/audit-history";

const eventLabels: Record<string, string> = {
  "checklist_folder.create": "Folder created",
  "checklist_folder.rename": "Folder renamed",
  "checklist_folder.delete": "Folder deleted",
  "itglue.request.preview": "IT Glue request preview",
};

const entityLabels: Record<string, string> = {
  organization_lookup: "Organization lookup",
  variable_definition: "Variable mapping",
  template_item: "Template step",
  template_group: "Conditional group",
  template_order: "Template order",
  checklist_folder: "Checklist folder",
};

const columns = "md:grid-cols-[minmax(8rem,1fr)_minmax(11rem,1.5fr)_minmax(8rem,1fr)_10rem]";

function readableLabel(value: string) {
  const words = value.replace(/[._]+/g, " ");
  return words.charAt(0).toUpperCase() + words.slice(1);
}

export const dynamic = "force-dynamic";
export default async function HistoryPage() {
  const user = await currentUser();
  if (!user) redirect("/api/auth/signin?callbackUrl=/admin/history");
  if (user.role !== "admin") redirect("/");
  const available = hasDatabase();
  const events = available ? await loadAuditHistory() : [];
  return (
    <AdminWorkspace
      user={user}
      active="history"
      title="Audit history"
      description="Recent changes, the items affected, and who made them"
    >
      <section className="overflow-hidden rounded-2xl border border-line bg-white">
        {events.length ? (
          <>
            <div aria-hidden="true" className={`hidden gap-4 border-b border-line bg-topbar px-5 py-3 text-xs font-bold text-muted md:grid ${columns}`}>
              <span>Action</span>
              <span>Item</span>
              <span>Changed by</span>
              <span>Date and time</span>
            </div>
            <ol aria-label="Recent audit events" className="divide-y divide-line">
              {events.map((event) => {
                const entity = event.entityType
                  ? entityLabels[event.entityType] ?? readableLabel(event.entityType)
                  : "System event";
                return (
                  <li key={event.id} className={`grid gap-2 px-5 py-4 text-sm md:gap-4 ${columns}`}>
                    <div className="break-words font-bold text-brand" title={event.eventType}>
                      {eventLabels[event.eventType] ?? readableLabel(event.eventType)}
                    </div>
                    <div className="min-w-0 break-words">
                      <div className="font-bold">{event.itemName ?? entity}</div>
                      {event.itemName && (
                        <p className="mt-0.5 text-xs text-muted">
                          {entity}{event.itemContext ? ` · ${event.itemContext}` : ""}
                        </p>
                      )}
                    </div>
                    <div className="min-w-0 break-words">
                      <span className="text-xs text-muted md:sr-only">Changed by{" "}</span>
                      {event.changedBy ?? "System or unrecorded"}
                    </div>
                    <time className="text-xs text-muted tabular-nums" dateTime={event.createdAt.toISOString()}>
                      {event.createdAt.toLocaleString()}
                    </time>
                  </li>
                );
              })}
            </ol>
          </>
        ) : (
          <p className="p-6 text-sm text-muted">
            {available ? "No audit events yet." : "The audit history database is unavailable."}
          </p>
        )}
      </section>
    </AdminWorkspace>
  );
}
