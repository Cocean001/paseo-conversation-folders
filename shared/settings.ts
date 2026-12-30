import { defineSettings } from '@getpaseo/plugin';
import { z } from 'zod';
import { maxIndent, minIndent } from './relationship-style';
export const organization = defineSettings({
  id: 'organization', scope: 'host', version: 1,
  schema: z.object({
    mode: z.enum(['folders', 'dividers']).default('folders'),
    branchOrder: z.array(z.string()).optional(),
    rowOrders: z.record(z.string(), z.array(z.string())).optional(),
    groups: z.array(z.object({ id: z.string(), nativePosition: z.boolean().optional(), leading: z.boolean().optional(), parentId: z.string().optional(), topLevel: z.boolean().optional(), projectKey: z.string().optional(), name: z.string().trim().min(1).max(60), agentIds: z.array(z.string()) })).default([]),
    ungroupedOrder: z.array(z.string()).default([]),
    assignments: z.array(z.object({ hostId: z.string(), agentId: z.string(), folderHostId: z.string(), groupId: z.string().nullable(), beforeId: z.string().optional(), beforeHostId: z.string().optional() })).optional(),
  }),
});

// Additional hosts are namespaced inside this installation; legacy groups stay untouched.
export const hostOrganizations = defineSettings({
  id: 'host-organizations', scope: 'host', version: 1,
  schema: z.object({ hosts: z.record(z.string(), organization.schema).default({}) }),
});

export const displayPreferences = defineSettings({
  id: 'display-preferences', scope: 'host', version: 1,
  schema: z.object({
    grouping: z.enum(['manual', 'server', 'project', 'server-project']).default('project'),
    showServer: z.boolean().default(false),
    showTabs: z.boolean().default(false),
    tabStyle: z.enum(['full', 'compact', 'number']).default('full'),
    showCounts: z.boolean().default(true),
    showTimeGroups: z.boolean().default(false),
    multilineTitles: z.boolean().default(false),
    sortBy: z.enum(['activity', 'created', 'title', 'manual']).default('activity'),
    sortDirection: z.enum(['asc', 'desc']).default('desc'),
    loadingColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).default('#4F86F7'),
    loadingEffect: z.enum(['spinner', 'orbit', 'pulse', 'dots', 'bars']).default('spinner'),
    showBackground: z.boolean().default(true),
    filter: z.enum(['all', 'running', 'attention', 'errors']).default('all'),
  }),
});

export const projectAppearance = defineSettings({
  id: 'project-appearance', scope: 'host', version: 1,
  schema: z.object({ projects: z.record(z.string(), z.object({
    name: z.string().trim().max(60),
    icon: z.string().min(1).max(80),
    color: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
    image: z.string().max(180000).regex(/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/).optional(),
  })).default({}) }),
});


// Per-device view state: what is folded or open on a phone should not fold the desktop. Shared structure stays in host documents.
export const viewState = defineSettings({
  id: 'view-state', scope: 'device', version: 1,
  schema: z.object({
    open: z.record(z.string(), z.boolean()).default({}),
    showAll: z.array(z.string()).default([]),
    activeTab: z.string().nullable().default(null),
    mode: z.enum(['organize', 'status', 'relations']).default('organize'),
    titleLines: z.number().int().min(1).max(2).nullable().default(null),
  }),
});

// Presentation only: never write to the host registry or a folder document.
export const serverTabs = defineSettings({
  id: 'server-tabs', scope: 'device', version: 1,
  schema: z.object({
    aliases: z.record(z.string(), z.string().trim().min(1).max(40)).default({}),
    order: z.array(z.string()).default([]),
    pinned: z.array(z.string()).default([]),
  }),
});
export type ServerTabs = z.infer<typeof serverTabs.schema>;

export const sidebarLayout = defineSettings({
  id: 'sidebar-layout', scope: 'device', version: 1,
  schema: z.object({
    showStatus: z.boolean().default(true),
    showRelations: z.boolean().default(true),
    followActive: z.boolean().default(true),
    showContext: z.boolean().default(true),
    fontSize: z.union([z.literal(13), z.literal(14), z.literal(16)]).default(14),
    spacing: z.union([z.literal(0), z.literal(4), z.literal(8)]).default(0),
    cornerRadius: z.number().int().min(0).max(24).default(20),
    indent: z.number().int().min(minIndent).max(maxIndent).default(18),
    lineColor: z.enum(['auto','mint','blue','violet','pink','amber']).default('auto'),
    lines: z.enum(['off', 'muted', 'color']).default('color'),
    weight: z.union([z.literal(1), z.literal(2), z.literal(3)]).default(2),
  }),
});
export type SidebarLayout = z.infer<typeof sidebarLayout.schema>;

// Conversations pinned to the top, newest pin first. Paseo's own pin is per workspace, and one workspace can hold dozens of conversations.
export const pinnedConversations = defineSettings({
  id: 'pinned-conversations', scope: 'host', version: 1,
  schema: z.object({ items: z.array(z.object({ hostId: z.string(), agentId: z.string() })).default([]) }),
});

export const sidebarTabs = defineSettings({
  id: 'sidebar-tabs', scope: 'host', version: 1,
  schema: z.object({
    enabled: z.boolean().default(true), activeId: z.string().default('all'),
    tabs: z.array(z.object({
      id: z.string().min(1), name: z.string().trim().min(1).max(40), open: z.boolean().default(true),
      organization: organization.schema,
      hosts: z.record(z.string(), organization.schema).default({}),
      members: z.array(z.object({hostId:z.string(),agentId:z.string()})).default([]),
    })).default([]),
  }),
});
