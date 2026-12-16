import { and, desc, eq, inArray, sql, type SQL } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { getDatabase } from "@/db/client";
import {
  auditEvents,
  checklistFolders,
  checklists,
  checklistSteps,
  organizations,
  templateItems,
  templates,
  users,
  variableDefinitions,
} from "@/db/schema";

const uuidPattern = "^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$";

function auditReference(value: SQL) {
  return sql<string | null>`case when ${value} ~* ${uuidPattern} then (${value})::uuid end`;
}

export async function loadAuditHistory() {
  const db = getDatabase();
  const actor = alias(users, "audit_actor");
  // Older audit rows can contain non-UUID references. Join only validated IDs.
  const recent = db
    .select({
      id: auditEvents.id,
      eventType: auditEvents.eventType,
      entityType: auditEvents.entityType,
      actorUserId: auditEvents.actorUserId,
      createdAt: auditEvents.createdAt,
      entityId: auditReference(sql`${auditEvents.entityId}`).as("target_uuid"),
      stepId: auditReference(sql`${auditEvents.details} ->> 'stepId'`).as("step_uuid"),
      folderOrganizationId: auditReference(sql`${auditEvents.details} ->> 'organizationId'`).as("folder_organization_uuid"),
      recordedName: sql<string | null>`case
        when (${auditEvents.entityType} = 'checklist_folder' or ${auditEvents.eventType} = 'organization.enabled')
          and jsonb_typeof(${auditEvents.details} -> 'name') = 'string'
          then ${auditEvents.details} ->> 'name'
        when ${auditEvents.eventType} = 'variable_definition.created'
          and jsonb_typeof(${auditEvents.details} -> 'key') = 'string'
          then ${auditEvents.details} ->> 'key'
        end`.as("recorded_name"),
    })
    .from(auditEvents)
    .orderBy(desc(auditEvents.createdAt), desc(auditEvents.id))
    .limit(200)
    .as("recent_audit");

  return db
    .select({
      id: recent.id,
      eventType: recent.eventType,
      entityType: recent.entityType,
      createdAt: recent.createdAt,
      changedBy: sql<string | null>`coalesce(nullif(btrim(${actor.name}), ''), ${actor.email})`,
      itemName: sql<string | null>`coalesce(
        ${checklistSteps.title}, ${checklists.name}, ${templateItems.title}, ${templates.name},
        ${variableDefinitions.label}, ${recent.recordedName}, ${checklistFolders.name},
        nullif(btrim(${users.name}), ''), ${users.email},
        case when ${recent.entityType} = 'organization' then ${organizations.name} end
      )`,
      itemContext: sql<string | null>`case
        when ${checklistSteps.id} is not null then concat_ws(' · ', ${checklists.name}, ${checklists.organizationName})
        when ${checklists.id} is not null then ${checklists.organizationName}
        when ${templateItems.id} is not null then ${templates.name}
        when ${recent.entityType} = 'checklist_folder' then ${organizations.name}
        end`,
    })
    .from(recent)
    .leftJoin(actor, eq(actor.id, recent.actorUserId))
    .leftJoin(users, and(eq(recent.entityType, "user"), eq(users.id, recent.entityId)))
    .leftJoin(checklists, and(eq(recent.entityType, "checklist"), eq(checklists.id, recent.entityId)))
    .leftJoin(checklistSteps, and(
      eq(recent.eventType, "checklist.step_updated"),
      eq(checklistSteps.checklistId, checklists.id),
      eq(checklistSteps.id, recent.stepId),
    ))
    .leftJoin(templateItems, and(
      inArray(recent.entityType, ["template_item", "template_group"]),
      eq(templateItems.id, recent.entityId),
    ))
    .leftJoin(templates, eq(templates.id, sql`case
      when ${recent.entityType} in ('template', 'template_order') then ${recent.entityId}
      else ${templateItems.templateId}
      end`))
    .leftJoin(checklistFolders, and(eq(recent.entityType, "checklist_folder"), eq(checklistFolders.id, recent.entityId)))
    .leftJoin(organizations, eq(organizations.id, sql`case
      when ${recent.entityType} = 'organization' then ${recent.entityId}
      when ${recent.entityType} = 'checklist_folder' then coalesce(${checklistFolders.organizationId}, ${recent.folderOrganizationId})
      end`))
    .leftJoin(variableDefinitions, and(eq(recent.entityType, "variable_definition"), eq(variableDefinitions.id, recent.entityId)))
    .orderBy(desc(recent.createdAt), desc(recent.id));
}
