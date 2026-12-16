"use client";

import { summarizeRenderIssues } from "@/lib/template-engine";
import type { ContextVariable, TemplateContext, WorkspaceStep } from "@/lib/workspace-types";
const issueLabels: Record<string, string> = {
  condition_no_match: "No branch matched, and this group has no ELSE. Add a matching branch or an intentional empty ELSE.",
  condition_data_invalid: "Condition data is missing, stale, malformed, or unapproved. It cannot fall through to ELSE.",
  invalid_condition: "This condition no longer uses an approved scalar field and matching literal type.",
  condition_depth_exceeded: "This group exceeds ten levels of nesting.",
  invalid_structure: "Invalid ownership, branch structure, or a cycle. Repair this group’s location or branches.",
  missing_anchor: "Unplaced content: its inherited anchor or branch is unavailable. Choose a new location.",
};

function variableProblem(variable: ContextVariable) {
  if (!variable.enabled) return "This variable is disabled. An administrator must review its mapping.";
  if (!variable.schemaValid) return "The mapping needs schema validation before its data can be used.";
  if (variable.issues.includes("mapping_changed_requires_sync"))
    return "The mapping changed. Schema validation checks the field definitions, but does not fetch values. Refresh this organization's data to populate the newly approved fields.";
  if (variable.status === "stale") return "Stored values are stale or the last refresh failed. Refresh this organization's data.";
  if (variable.status === "pending") return "No successful refresh is available yet. Refresh this organization's data.";
  return "The stored values failed validation. Review this variable's issues in the Variables tab.";
}

export function TemplateValidationPanel({
  context,
  steps,
  canSync,
  busy,
  onSync,
  onSelectStep,
  onInspectVariables,
}: {
  context: TemplateContext;
  steps: WorkspaceStep[];
  canSync: boolean;
  busy: boolean;
  onSync: () => void;
  onSelectStep: (id: string) => void;
  onInspectVariables: () => void;
}) {
  const invalid = new Set(context.invalidVariables);
  const visibleIssues = summarizeRenderIssues(context.issues).filter((issue) => {
    if (issue.code !== "missing_variable" || !issue.variableKey) return true;
    const repeatedId = steps.find((step) => step.id === issue.itemId)?.repeatVariableId;
    const variable = context.variables.find((variable) =>
      issue.variableKey!.startsWith("item.")
        ? variable.id === repeatedId
        : issue.variableKey === variable.key || issue.variableKey!.startsWith(`${variable.key}.`),
    );
    // Until the underlying variable is valid, its refresh/validation problem is
    // actionable; repeating all of its derived field errors obscures that cause.
    return !variable || !invalid.has(variable.key);
  });
  return (
    <div className="rounded-xl border bg-white p-6">
      <h2 className={`font-bold ${context.valid ? "text-good" : "text-danger"}`}>{context.valid ? "Ready to create a checklist" : "Checklist creation blocked"}</h2>
      {context.valid ? (
        <p className="mt-2 text-sm text-muted">Referenced variables and placement anchors passed validation.</p>
      ) : (
        <>
          <ul className="mt-4 space-y-3">
            {context.invalidVariables.map((key) => {
              const variable = context.variables.find((variable) => variable.key === key);
              return (
                <li key={key} className="rounded-xl border border-warning/25 bg-warning-tint p-4 text-sm text-warning">
                  <p className="font-semibold">{variable ? `${variable.label} — ${variable.status}` : `Unknown variable: ${key}`}</p>
                  <code className="mt-1 block text-xs">{key}</code>
                  <p className="mt-2">{variable ? variableProblem(variable) : "Review the token and its approved mapping."}</p>
                </li>
              );
            })}
            {visibleIssues.map((issue) => (
              <li key={JSON.stringify([issue.code, issue.itemId, issue.branchId, issue.variableKey])}>
                <button className="text-left text-sm text-danger underline" onClick={() => onSelectStep(issue.itemId)}>
                  {steps.find((step) => step.id === issue.itemId)?.title ?? "Template"}: {issueLabels[issue.code] ?? issue.code}
                  {issue.variableKey ? ` — ${issue.variableKey}` : ""}
                  {(issue.occurrences ?? 1) > 1 ? ` (${issue.occurrences} repeated records)` : ""}
                </button>
              </li>
            ))}
          </ul>
          <div className="mt-5 flex flex-wrap gap-3">
            <button type="button" onClick={onInspectVariables} className="rounded-xl border px-4 py-2 text-sm">Inspect variables</button>
            {canSync && context.variables.some((variable) => variable.used && variable.enabled && variable.schemaValid) && (
              <button type="button" disabled={busy} onClick={onSync} className="rounded-xl bg-primary hover:bg-brand px-4 py-2 text-sm text-white disabled:opacity-40">
                {busy ? "Working…" : "Refresh organization data"}
              </button>
            )}
          </div>
          <p className="mt-3 text-xs text-muted">Opening this panel never contacts IT Glue. Only an administrator can explicitly refresh approved organization data.</p>
        </>
      )}
    </div>
  );
}
