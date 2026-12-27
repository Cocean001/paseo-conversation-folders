/** Presentation-only query policy shared by manual and automatic trees. */
export type SortBy = 'activity' | 'created' | 'title' | 'manual';
export type ConversationFilter = 'all' | 'running' | 'attention' | 'errors';
export interface ConversationOptions { branchOrders?: Record<string, string[]>; rowOrders?: Record<string, string[]>; members?: readonly {hostId:string;agentId:string}[]; loadingColor?: string; collapseVersion?: number; allCollapsed?: boolean; freshFolderId?: string; loadingEffect?: 'spinner' | 'orbit' | 'pulse' | 'dots' | 'bars'; sortBy: SortBy; sortDirection: 'asc' | 'desc'; filter: ConversationFilter; search: string; workspaceKeys?: readonly string[] }
export interface ConversationSnapshot { id: string; hostId: string; title: string | null; status: string; createdAt: string; lastActivityAt: string; requiresAttention: boolean; attentionReason: string | null; workspace?: { key: string } }
export const defaultConversationOptions: ConversationOptions = { sortBy: 'activity', sortDirection: 'desc', filter: 'all', search: '' };
export function matchesConversation(agent: ConversationSnapshot, options: ConversationOptions): boolean {
  if (options.members && !options.members.some(member => member.hostId === agent.hostId && member.agentId === agent.id)) return false;
  if (options.workspaceKeys && (!agent.workspace || !options.workspaceKeys.includes(agent.workspace.key))) return false;
  if (options.search.trim() && !(agent.title || 'Untitled conversation').toLocaleLowerCase().includes(options.search.trim().toLocaleLowerCase())) return false;
  if (options.filter === 'running') return agent.status === 'running' || agent.status === 'initializing';
  if (options.filter === 'attention') return agent.requiresAttention;
  if (options.filter === 'errors') return agent.status === 'error' || agent.attentionReason === 'error';
  return true;
}
export function conversationOrder(options: ConversationOptions, order: readonly string[] = [], ownerHost?: string) {
  const ranks = new Map(order.map((id, index) => [id, index]));
  return (a: ConversationSnapshot, b: ConversationSnapshot): number => {
    if (options.sortBy === 'manual') {
      const rankA = ranks.get(ownerHost ? (ownerHost === a.hostId ? a.id : `host-agent:${JSON.stringify([a.hostId, a.id])}`) : a.id) ?? Number.MAX_SAFE_INTEGER, rankB = ranks.get(ownerHost ? (ownerHost === b.hostId ? b.id : `host-agent:${JSON.stringify([b.hostId, b.id])}`) : b.id) ?? Number.MAX_SAFE_INTEGER;
      if (rankA !== rankB) return rankA - rankB;
      return a.id.localeCompare(b.id);
    }
    const field = options.sortBy === 'title' ? 'title' : options.sortBy === 'created' ? 'createdAt' : 'lastActivityAt';
    const compared = (a[field] || '').localeCompare(b[field] || '', undefined, { numeric: true, sensitivity: 'base' });
    return (options.sortDirection === 'desc' ? -compared : compared) || a.id.localeCompare(b.id);
  };
}

/** Workspace snapshots can arrive in a different order after reconnecting. */
export function projectOrder(a: { key: string; title?: string | null }, b: { key: string; title?: string | null }) {
  return (a.title ?? '').localeCompare(b.title ?? '', undefined, {numeric:true, sensitivity:'base'}) || a.key.localeCompare(b.key);
}

type RowRef = { hostId: string; id: string };
export interface RowList { key: string; ids: string[] }
export const rowId = (hostId: string, id: string) => JSON.stringify([hostId, id]);

/** Overlay only the saved slots. Filtered, new and disconnected rows keep their places. */
export function restoreSlots<T>(base: readonly T[], order: readonly string[], key: (row: T) => string): T[] {
  const byId = new Map(base.map(row => [key(row), row]));
  const arranged: T[] = [];
  for (const id of order) {
    const row = byId.get(id);
    if (row !== undefined) { arranged.push(row); byId.delete(id); }
  }
  let index = 0;
  return base.map(row => byId.has(key(row)) ? row : arranged[index++]);
}

export function conversationList<T extends RowRef>(base: readonly T[], options: ConversationOptions, hostId: string, groupId: string | null, projectKey?: string) {
  // A project keeps its identity when its first explicit member creates folder metadata.
  const key = JSON.stringify([hostId, projectKey ? 'project' : 'group', projectKey ?? groupId,
    options.sortBy, options.sortBy === 'manual' ? null : options.sortDirection]);
  const id = (row: T) => rowId(row.hostId, row.id);
  const saved = options.rowOrders?.[key];
  const rows = saved ? restoreSlots(base, saved, id) : base;
  return { rows, list: { key, ids: rows.map(id) } };
}

/** Move one row in the exact list the user saw, retaining hidden siblings on a filtered drag. */
export function reorderList(list: RowList, previous: readonly string[], source: string, anchor: string, after: boolean) {
  const visible = list.ids.filter(id => id !== source);
  const index = visible.indexOf(anchor);
  if (index < 0) return null;
  visible.splice(index + Number(after), 0, source);
  if (visible.length === list.ids.length && visible.every((id, i) => id === list.ids[i])) return null;
  const slots = previous.filter(id => id !== source || list.ids.includes(source));
  const known = new Set(slots);
  for (const id of visible) if (!known.has(id)) slots.push(id);
  return restoreSlots(slots, visible, id => id);
}
