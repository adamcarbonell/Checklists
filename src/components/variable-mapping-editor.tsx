"use client";

import { Plus, Save, ShieldCheck, TriangleAlert } from "lucide-react";
import { useState } from "react";
import type { SelectedField } from "@/db/schema";

type Definition = {
  id: string;
  key: string;
  label: string;
  assetTypeId: string;
  assetTypeName: string;
  cardinality: "scalar" | "list";
  selectedFields: SelectedField[];
  validationRules: {
    exactRecords?: number;
    minItems?: number;
    requiredFields?: string[];
    sortBy?: string;
  };
  schemaValid: boolean;
};

export function VariableMappingEditor({ initial }: { initial: Definition[] }) {
  const [definitions, setDefinitions] = useState(initial);
  const [status, setStatus] = useState<Record<string, string>>({});
  const [dirty, setDirty] = useState<Record<string, boolean>>({});
  const [busy, setBusy] = useState<Record<string, boolean>>({});
  const [addingEmail, setAddingEmail] = useState(false);
  const [emailStatus, setEmailStatus] = useState("");
  const addEmail = async () => {
    setAddingEmail(true);
    setEmailStatus("Finding the Email asset type and validating the three approved fields…");
    try {
      const response = await fetch("/api/variables/presets/email", { method: "POST" });
      const result = await response.json();
      if (!response.ok) {
        const messages: Record<string, string> = {
          email_variable_exists: "An Email mapping already exists. Reload this page to inspect it; it has not been changed.",
          email_asset_type_not_found: "No asset type named Email or Emails was found. Check its name in IT Glue, then retry.",
          email_asset_type_ambiguous: "More than one Email asset type was found. No mapping was added; resolve the duplicate type names in IT Glue first.",
          itglue_not_configured: "The server's IT Glue connection is not configured. No mapping was added.",
        };
        setEmailStatus(messages[result.error] ?? "Could not safely identify all three Email fields. Check Type, Service Location, and Inbound Delivery - Spam Filter in IT Glue, then retry. No mapping was added.");
        return;
      }
      setDefinitions((rows) => [...rows, result.data]);
      setEmailStatus("Email added and schema validated. Refresh the organization’s approved data before using these tokens.");
    } catch {
      setEmailStatus("Email creation could not be confirmed. Reload this page before retrying; existing mappings were not overwritten.");
    } finally {
      setAddingEmail(false);
    }
  };
  const addDirectoryType = () => {
    const draft: Definition = {
      id: "draft-directory-type", key: "org.directory_type", label: "Directory Type",
      assetTypeId: "107504", assetTypeName: "Active Directory", cardinality: "scalar",
      selectedFields: [{ sourceKey: "directory-type", alias: "value", expectedKind: "Select" }],
      validationRules: { exactRecords: 1, requiredFields: ["value"] }, schemaValid: false,
    };
    setDefinitions((rows) => [...rows, draft]);
    setDirty((current) => ({ ...current, [draft.id]: true }));
  };
  const addDomainController = () => {
    const draft: Definition = {
      id: "draft-primary-domain-controller", key: "org.primary_domain_controller", label: "Primary Domain Controller",
      assetTypeId: "107504", assetTypeName: "Active Directory", cardinality: "scalar",
      selectedFields: [{ sourceKey: "primary-domain-controller", alias: "value", expectedKind: "Tag", transform: "first-active-configuration-name" }],
      validationRules: { exactRecords: 1, requiredFields: ["value"] }, schemaValid: false,
    };
    setDefinitions((rows) => [...rows, draft]);
    setDirty((current) => ({ ...current, [draft.id]: true }));
  };
  const update = (id: string, value: Partial<Definition>) => {
    setDefinitions((rows) =>
      rows.map((row) => (row.id === id ? { ...row, ...value } : row)),
    );
    setDirty((current) => ({ ...current, [id]: true }));
    setStatus((current) => ({ ...current, [id]: "Unsaved mapping changes" }));
  };
  const save = async (definition: Definition) => {
    setBusy((current) => ({ ...current, [definition.id]: true }));
    setStatus((current) => ({ ...current, [definition.id]: "Saving…" }));
    try {
      const creating = definition.id.startsWith("draft-");
      const response = await fetch(creating ? "/api/variables" : `/api/variables?id=${definition.id}`, {
        method: creating ? "POST" : "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          key: definition.key,
          label: definition.label,
          assetTypeId: definition.assetTypeId,
          assetTypeName: definition.assetTypeName,
          cardinality: definition.cardinality,
          selectedFields: definition.selectedFields,
          validationRules: definition.validationRules,
        }),
      });
      if (!response.ok) throw new Error("save_failed");
      const result = await response.json();
      setDefinitions((rows) =>
        rows.map((row) =>
          row.id === definition.id
            ? { ...row, id: creating ? result.data.id : row.id, schemaValid: result.data.schemaValid }
            : row,
        ),
      );
      const savedId = creating ? result.data.id : definition.id;
      setDirty((current) => ({ ...current, [savedId]: false }));
      setStatus((current) => ({
        ...current,
        [savedId]: "Saved. Validate schema, then sync the organization to refresh approved values.",
      }));
    } catch {
      setStatus((current) => ({
        ...current,
        [definition.id]: "Save could not be confirmed. Check field keys, unique lowercase aliases, and expected kinds before retrying.",
      }));
    } finally {
      setBusy((current) => ({ ...current, [definition.id]: false }));
    }
  };
  const validate = async (definition: Definition) => {
    setBusy((current) => ({ ...current, [definition.id]: true }));
    setStatus((current) => ({ ...current, [definition.id]: "Validating IT Glue schema…" }));
    try {
      const response = await fetch(`/api/variables/${definition.id}/validate`, {
        method: "POST",
      });
      if (!response.ok) throw new Error("validation_failed");
      const result = await response.json();
      setDefinitions((rows) =>
        rows.map((row) =>
          row.id === definition.id
            ? { ...row, schemaValid: result.data.schemaValid }
            : row,
        ),
      );
      setStatus((current) => ({
        ...current,
        [definition.id]: result.data.schemaValid
          ? "Schema validated. Sync the organization to populate newly approved fields."
          : result.data.issues.join(", "),
      }));
    } catch {
      setStatus((current) => ({ ...current, [definition.id]: "Validation failed. No sample result was substituted." }));
    } finally {
      setBusy((current) => ({ ...current, [definition.id]: false }));
    }
  };
  return (
    <div className="space-y-4">
      {!definitions.some((definition) => definition.key === "org.email") && (
        <section aria-label="Add Email variable" className="rounded-2xl border border-line bg-white p-5 shadow-sm">
          <h2 className="font-semibold">Email variables</h2>
          <p className="mt-2 text-sm text-muted">Add the single Email asset for each organization. Only Type, Service Location, and Inbound Delivery - Spam Filter are approved; domains, credentials, and other traits are excluded.</p>
          <ul className="mt-3 space-y-1 break-all font-mono text-xs text-brand">
            <li>{"{{org.email.type}}"}</li>
            <li>{"{{org.email.service_location}}"}</li>
            <li>{"{{org.email.inbound_delivery_spam_filter}}"}</li>
          </ul>
          <p className="mt-3 text-xs text-muted">This action reads Email/Emails type and field metadata from IT Glue and creates one mapping in Checklists. It does not read organization records or write to IT Glue. Exactly one active Email record and non-empty values for these three fields are required when syncing.</p>
          <button type="button" disabled={addingEmail} onClick={addEmail} className="mt-3 inline-flex items-center gap-2 rounded-xl bg-primary hover:bg-brand px-4 py-2 text-xs font-semibold text-white disabled:opacity-40"><Plus size={14} /> {addingEmail ? "Adding Email…" : "Add Email variable"}</button>
        </section>
      )}
      {emailStatus && <p role="status" className="rounded-xl border bg-well p-3 text-sm text-foreground">{emailStatus}</p>}
      {!definitions.some((row) => row.key === "org.directory_type") && (
        <button type="button" onClick={addDirectoryType} className="inline-flex items-center gap-2 rounded-xl border bg-white px-4 py-2 text-sm"><Plus size={14} /> Add Directory Type</button>
      )}
      {!definitions.some((row) => row.key === "org.primary_domain_controller") && (
        <button type="button" onClick={addDomainController} className="inline-flex items-center gap-2 rounded-xl border bg-white px-4 py-2 text-sm"><Plus size={14} /> Add Primary Domain Controller</button>
      )}
      {definitions.map((definition) => (
        <section key={definition.id} className="rounded-2xl border border-line bg-white p-5 shadow-sm">
          <fieldset disabled={busy[definition.id]}>
            <legend className="font-mono text-xs font-semibold text-brand">{definition.key}</legend>
            <div className="mb-5 mt-2 flex items-start justify-between gap-4">
              <input aria-label={`Label for ${definition.key}`} value={definition.label} onChange={(event) => update(definition.id, { label: event.target.value })} className="border-0 p-0 text-lg font-semibold outline-none" />
              {definition.schemaValid && !dirty[definition.id] ? (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-good-tint px-3 py-1 text-xs font-bold text-good"><ShieldCheck size={14} aria-hidden="true" /> Schema valid</span>
              ) : (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-warning-tint px-3 py-1 text-xs font-bold text-warning"><TriangleAlert size={14} aria-hidden="true" /> Needs review</span>
              )}
            </div>
            <div className="grid gap-4 md:grid-cols-4">
              <Field label="Asset type ID"><input value={definition.assetTypeId} onChange={(event) => update(definition.id, { assetTypeId: event.target.value })} className="mapping-input" /></Field>
              <Field label="Asset type"><input value={definition.assetTypeName} onChange={(event) => update(definition.id, { assetTypeName: event.target.value })} className="mapping-input" /></Field>
              <Field label="Cardinality"><select value={definition.cardinality} onChange={(event) => update(definition.id, { cardinality: event.target.value as "scalar" | "list" })} className="mapping-input"><option value="scalar">Scalar</option><option value="list">List</option></select></Field>
              <Field label="Sort alias"><input value={definition.validationRules.sortBy ?? ""} onChange={(event) => update(definition.id, { validationRules: { ...definition.validationRules, sortBy: event.target.value || undefined } })} className="mapping-input" placeholder="Optional" /></Field>
            </div>
            <h3 className="mt-5 text-sm font-semibold">Approved fields</h3>
            <p className="mt-1 text-xs text-muted">
              Only these fields are retained. Use the exact IT Glue field key and a unique lowercase alias, such as version. The special key name uses the asset display name. To select a separate Name trait whose key is name, enter traits.name instead. Password and upload fields are not allowed.
            </p>
            <div className="mt-3 space-y-3">
              {definition.selectedFields.map((field, index) => {
                const changeField = (value: Partial<typeof field>) => update(definition.id, {
                  selectedFields: definition.selectedFields.map((entry, position) => position === index ? { ...entry, ...value } : entry),
                });
                const label = `${index + 1} for ${definition.label}`;
                return (
                  <div key={index} className="rounded-xl border p-3">
                    <div className="grid gap-3 md:grid-cols-3">
                      <Field label={`IT Glue field key ${label}`}><input value={field.sourceKey} onChange={(event) => changeField({ sourceKey: event.target.value })} className="mapping-input font-mono" /></Field>
                      <Field label={`Token alias ${label}`}><input value={field.alias} onChange={(event) => changeField({ alias: event.target.value })} className="mapping-input font-mono" pattern="[a-z][a-z0-9_]*" /></Field>
                      <Field label={`Expected kind ${label}`}><input value={field.expectedKind} onChange={(event) => changeField({ expectedKind: event.target.value })} className="mapping-input" /></Field>
                    </div>
                    <Field label={`Output ${label}`}>
                      <select value={field.transform ?? ""} onChange={(event) => changeField({ transform: event.target.value ? "first-active-configuration-name" : undefined })} className="mapping-input">
                        <option value="">Original field value</option>
                        <option value="first-active-configuration-name">First non-archived configuration name</option>
                      </select>
                    </Field>
                    {field.transform && <p className="mt-2 text-xs text-muted">Uses the first non-archived configuration in selection order. Returns its name only. Empty selections are missing values. Configuration lookups run during organization sync.</p>}
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                      <code className="break-all text-xs text-brand">{`{{${definition.cardinality === "list" || definition.selectedFields.length > 1 ? `${definition.key}.${field.alias || "field"}` : definition.key}}}`}</code>
                      <button type="button" disabled={definition.selectedFields.length === 1} onClick={() => update(definition.id, { selectedFields: definition.selectedFields.filter((_, position) => position !== index) })} className="rounded-lg border px-3 py-1 text-xs disabled:opacity-40" aria-label={`Remove approved field ${label}`}>Remove field</button>
                    </div>
                    {definition.key === "org.applications" && field.alias === "version" && (
                      <p className="mt-2 text-xs text-muted">{definition.validationRules.requiredFields?.includes("version") ? "Required: blank versions block checklist creation." : "Optional: blank versions render as “Not specified” after a valid refresh."}</p>
                    )}
                  </div>
                );
              })}
            </div>
            <button type="button" disabled={definition.selectedFields.length >= 50} onClick={() => update(definition.id, { selectedFields: [...definition.selectedFields, { sourceKey: "", alias: "", expectedKind: "Text" }] })} className="mt-3 inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-xs disabled:opacity-40"><Plus size={14} /> Add approved field</button>
            <p className="mt-3 text-xs text-muted">Adding a row does not change the saved mapping. Save to approve the exact fields, validate the saved schema, then manually sync the organization. List-field tokens require a step repeating that list. Removing an alias may invalidate existing templates.</p>
            <a href="/admin/organizations" className="mt-2 inline-block text-xs text-brand underline">Open organizations to refresh approved data</a>
            <div className="mt-5 flex flex-wrap items-center justify-end gap-3">
              <span role="status" className="mr-auto text-xs text-muted">{status[definition.id]}</span>
              <button type="button" disabled={dirty[definition.id]} onClick={() => validate(definition)} className="rounded-xl border border-line px-4 py-2 text-xs font-semibold text-brand disabled:opacity-40">Validate schema</button>
              <button type="button" onClick={() => save(definition)} className="inline-flex items-center gap-2 rounded-xl bg-primary hover:bg-brand px-4 py-2 text-xs font-semibold text-white"><Save size={14} /> Save mapping</button>
            </div>
          </fieldset>
        </section>
      ))}
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="text-[11px] font-semibold text-muted">{label}{children}</label>;
}
