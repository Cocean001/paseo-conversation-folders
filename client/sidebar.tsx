import { currentPickerTree } from '../shared/folder-picker';
import { FolderAdd } from './folder-add';
import { ConversationViewContext } from './conversation-view';
import { FolderDragProvider, DragFolderRow, markMotionBranch, FolderDropTarget, type DragFolder, type FolderDestination } from './folder-drag';
import { SidebarTabsView, type SidebarTabScope, type SidebarTabControls } from './sidebar-tabs';
import { ConversationActions } from './conversation-actions';
import { conversationState, aggregateStates } from '../shared/status';
import { ConversationDragProvider, DragConversationRow, ConversationDropTarget, type DragConversation, type ConversationDestination } from './drag-and-drop';
import { conversationList, projectOrder, reorderList, restoreSlots, rowId, type RowList, conversationOrder, matchesConversation, defaultConversationOptions, type ConversationOptions } from '../shared/conversations';
import { DropdownMenu, type DropdownAnchor, type DropdownItem } from './dropdown-menu';
import type { AgentRef, PluginSidebarViewProps } from '@getpaseo/plugin/client';
import { useAgent, useAgents, useHosts, useSettings, useRpc, useWorkspaces } from '@getpaseo/plugin/client';
import { FeedbackPressable as Pressable, Glyph, Reveal, Disclosure, Transition, StatusMark, EntryReveal, BranchIcon, FolderArrival, LoadingMark, loadingEffects, type LoadingEffect } from './visuals';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, ScrollView, Text, TextInput, View, Platform } from 'react-native';
import { organization, hostOrganizations, displayPreferences } from '../shared/settings';
import { hostContext } from '../shared/host-context';
import { AutomaticTree, ProjectFolder } from './automatic-tree';
import { removeGroup, relocateGroup, memberRef, containsMember, applyAssignments, withProjectMembers } from '../shared/model';

// CSS transitions remain local to plugin rows; reduced-motion disables them.
const mediaQuery = (globalThis as unknown as { matchMedia?: (query: string) => { matches: boolean } }).matchMedia;
const feedback = Platform?.OS === 'web' && mediaQuery && !mediaQuery('(prefers-reduced-motion: reduce)').matches ? { transitionProperty: 'background-color, opacity', transitionDuration: '140ms', transitionTimingFunction: 'ease-out' } : {};

function ConversationRow({ reference, view, select, moving, detailed, serverLabel, loadingEffect, loadingColor }: { loadingColor?: string; loadingEffect?: LoadingEffect; reference: AgentRef; view: PluginSidebarViewProps; select(id: string): void; moving: boolean; detailed?: boolean; serverLabel?: string }) {
  const agent = useAgent(reference, a => ({ title: a.title, status: a.status, requiresAttention: a.requiresAttention, attentionReason: a.attentionReason, lastActivityAt: a.lastActivityAt }));
  if (!agent) return null;
  const c = view.theme.colors;
  return <ConversationActions reference={reference} view={view}>{openActions => <View style={{ ...feedback, flexDirection: 'row', alignItems: 'center', minWidth: 0, borderRadius: 6, paddingVertical: 0 }}>
    <Pressable theme={view.theme} hoverBackground="transparent" accessibilityState={{ selected: view.active.agent?.key === reference.key }} accessibilityRole="button" accessibilityLabel={`Open ${agent.title ?? 'Untitled conversation'}`} onPress={() => view.navigation.openAgent(reference)} onLongPress={moving ? () => select(reference.id) : openActions} style={({ pressed }) => ({ flex: 1, minWidth: 0, minHeight: view.layout.compact ? 44 : 32, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: 'transparent', borderRadius: 6 })}>
      <StatusMark loadingColor={loadingColor} loadingEffect={loadingEffect} state={conversationState(agent)} theme={view.theme} />
      <View style={{ flex: 1, minWidth: 0, paddingVertical: serverLabel || detailed ? 6 : 0 }}>
        <Text numberOfLines={detailed ? 3 : 1} style={{ color: c.foreground, fontSize: 12, lineHeight: 18 }}>{agent.title || 'Untitled conversation'}</Text>
        {serverLabel && <Text numberOfLines={1} style={{ color: c.foregroundMuted, fontSize: 10, lineHeight: 15 }}>{serverLabel}</Text>}
      </View>

    </Pressable>
    {moving && <Pressable theme={view.theme} accessibilityRole="button" accessibilityLabel={`Move ${agent.title ?? 'Untitled conversation'}`} onPress={() => select(reference.id)} style={{ padding: 8, minWidth: 44, minHeight: 44, justifyContent: 'center', alignItems: 'center' }}><Glyph name="move" color={c.foregroundMuted} /></Pressable>}
  </View>}</ConversationActions>;
}

export function SidebarWithTabs(view: PluginSidebarViewProps) {
  return <SidebarTabsView view={view}>{(scope, controls) => <FolderSidebar key={scope?.tab.id || 'all'} {...view} tabScope={scope} tabControls={controls} />}</SidebarTabsView>;
}
export function FolderSidebar(view: PluginSidebarViewProps & {tabScope?: SidebarTabScope; tabControls?:SidebarTabControls}) {
  const { tabScope } = view;
  const originalSettings = useSettings(organization);
  const settings = tabScope ? { ...originalSettings, status: 'ready' as const, values: tabScope.tab.organization, revision: tabScope.revision, saving:tabScope.saving, saveError:tabScope.error, save:tabScope.saveOrganization } : originalSettings;
  const preferences = useSettings(displayPreferences);
  const [optionsAnchor, setOptionsAnchor] = useState<DropdownAnchor | null>(null);
  const showOptions = optionsAnchor !== null;
  const optionsButton = useRef<View>(null);
  const setShowOptions = (open: boolean | ((value: boolean) => boolean)) => {
    const next = typeof open === 'function' ? open(showOptions) : open;
    if (!next) setOptionsAnchor(null);
    else optionsButton.current?.measureInWindow((x, y, width, height) => setOptionsAnchor({ right: x + width, top: y + height + 4 }));
  };
  const options = preferences.status === 'ready' ? preferences.values : { loadingColor: '#4F86F7', loadingEffect: 'spinner' as const, showBackground: true, sortBy: 'activity' as const, sortDirection: 'desc' as const, filter: 'all' as const, grouping: 'manual' as const, showServer: false, showTabs: true, tabStyle: 'full' as const, showCounts: true, multilineTitles: false };
  const preferencePending = useRef(false);
  const [savingPreferences, setSavingPreferences] = useState(false);
  const [preferenceError, setPreferenceError] = useState<string | null>(null);
  const option = async (patch: Partial<typeof options>) => {
    if (preferences.status !== 'ready' || preferencePending.current) return false;
    preferencePending.current = true; setSavingPreferences(true); setPreferenceError(null);
    try {
      const saved = await preferences.save({ ...options, ...patch }, preferences.revision);
      if (!saved) setPreferenceError('Changes were not saved. Please try again.');
      return saved;
    } catch { setPreferenceError('Could not save settings. Check the host connection and try again.'); return false; }
    finally { preferencePending.current = false; setSavingPreferences(false); }
  };
  const [parentId, setParentId] = useState<string | undefined>(undefined);
  const originalExtraSettings = useSettings(hostOrganizations);
  const extraSettings = tabScope ? { ...originalExtraSettings, status:'ready' as const, values:{hosts:tabScope.tab.hosts}, revision:tabScope.revision, saving:tabScope.saving, saveError:tabScope.error, save:tabScope.saveHosts } : originalExtraSettings;
  const readHostContext = useRpc(hostContext);
  const [ownerHost, setOwnerHost] = useState<string | null>(null);
  const [contextError, setContextError] = useState<string | null>(null);
  const [pickedHost, setPickedHost] = useState<string | null>(null);
  const pending = useRef(false);
  useEffect(() => { let active = true; void readHostContext({}).then(result => { if (active) setOwnerHost(result.hostId); }).catch(error => { if (active) setContextError(String(error)); }); return () => { active = false; }; }, [readHostContext]);
  const [collapseVersion, setCollapseVersion] = useState(0);
  const [allCollapsed, setAllCollapsed] = useState(false);
  const expandedBeforeCollapse = useRef<Set<string>>(new Set());
  const [freshFolderId, setFreshFolderId] = useState<string | undefined>();
  const [expanded, setExpanded] = useState<Set<string>>(new Set(['ungrouped']));
  const [moveSelection, setMoveSelection] = useState<DragConversation | 'choosing' | null>(null);
  const selected = moveSelection === 'choosing' ? null : moveSelection;
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const [folderSaving, setFolderSaving] = useState(false);
  const [folderError, setFolderError] = useState<string | null>(null);
  const folderRevision = useRef<{ hostId: string; viewHost: string; revision: string } | null>(null);
  const [folderFocused, setFolderFocused] = useState(false);
  const folderInput = useRef<TextInput>(null);
  useEffect(() => { if (editing) folderInput.current?.focus(); else folderInput.current?.blur(); }, [editing]);
  const [renaming, setRenaming] = useState<string | null>(null);
  const [menu, setMenu] = useState<string | null>(null);
  const [picker, setPicker] = useState<string | null>(null);
  const [, setActivityTick] = useState(0);
  useEffect(() => { const timer = setInterval(() => setActivityTick(value => value + 1), 60000); return () => clearInterval(timer); }, []);
  const [search, setSearch] = useState('');
  const [projectFilter, setProjectFilter] = useState<string[]>([]);
  const [labelFilter, setLabelFilter] = useState<string[]>([]);
  const workspaces = useWorkspaces({});
  const projects = useWorkspaces({ groupBy: workspace => workspace.project
    ? { key: workspace.project.key, title: workspace.projectDisplayName ?? undefined }
    : [] });
  const labels = useWorkspaces({ groupBy: workspace => workspace.labels });
  const background = useWorkspaces({ where: workspace => workspace.background });
  const blockedBackground = new Set(options.showBackground === false ? background.map(workspace => workspace.key) : []);
  const allowedProjects = new Set(projects.filter(project => projectFilter.includes(project.key)).flatMap(project => project.items.map(workspace => workspace.key)));
  const allowedLabels = new Set(labels.filter(label => labelFilter.includes(label.key)).flatMap(label => label.items.map(workspace => workspace.key)));
  const workspaceKeys = projectFilter.length || labelFilter.length || options.showBackground === false ? workspaces.map(workspace => workspace.key).filter(key => !blockedBackground.has(key) && (!projectFilter.length || allowedProjects.has(key)) && (!labelFilter.length || allowedLabels.has(key))) : undefined;
  const conversationOptions: ConversationOptions = { ...(tabScope ? {members:tabScope.tab.members} : {}), ...defaultConversationOptions, ...options, rowOrders: settings.status === 'ready' ? settings.values.rowOrders : undefined, search, workspaceKeys, collapseVersion, allCollapsed, freshFolderId };
  const detailed = options.multilineTitles;
  const c = view.theme.colors;
  const hosts = useHosts().map(host => ({ ...host, label: /macbook/i.test(host.label) ? 'MacBook' : host.label }));
  const targetHost = pickedHost && hosts.some(h => h.serverId === pickedHost) ? pickedHost : ownerHost;
  const onlyHost = targetHost;
  const agents = useAgents({ hosts: onlyHost ? [onlyHost] : [], where: agent => matchesConversation(agent, conversationOptions), orderBy: conversationOrder(conversationOptions) });
  const allAgents = useAgents();
  const nativeAgents = useAgents({ groupBy: agent => agent.workspace.key });
  const stateGroups = useAgents({ where: agent => !tabScope || tabScope.tab.members.some(member => member.hostId === agent.hostId && member.agentId === agent.id), groupBy: agent => conversationState(agent) });
  const filteredAgents = useAgents({ where: agent => matchesConversation(agent, conversationOptions), orderBy: conversationOrder(conversationOptions) });
  const visible = agents;
  const button = (label: string, press: () => void) => <Pressable theme={view.theme} accessibilityRole="button" accessibilityLabel={label} onPress={press} style={({ pressed }) => ({ minHeight: view.layout.compact ? 44 : 36, minWidth: (label === '＋' || label === '⋮') ? (view.layout.compact ? 44 : 36) : undefined, paddingHorizontal: 8, paddingVertical: 6, justifyContent: 'center', flexDirection: 'row', alignItems: 'center', gap: 5, borderRadius: 6, backgroundColor: pressed ? c.surface2 : c.surface1, flexShrink: 0 })}>{(label === 'New folder' || label === '＋') ? <Glyph name="plus" color={c.foregroundMuted} /> : label === '⋮' ? <Glyph name="menu" color={c.foregroundMuted} /> : label === 'View options' ? <Glyph name="settings" color={c.foregroundMuted} /> : null}{label !== '＋' && label !== '⋮' && <Text style={{ color: c.foregroundMuted, fontSize: 11, lineHeight: 16 }}>{label}</Text>}</Pressable>;
  if (!ownerHost) return <View style={{ padding: 12, flexDirection: 'row', alignItems: 'center', gap: 8 }}>{!contextError && <ActivityIndicator size="small" color={c.foregroundMuted} />}<Text style={{ color: contextError ? c.statusDanger : c.foregroundMuted }}>{contextError || 'Loading host…'}</Text></View>;
  if (targetHost !== ownerHost && extraSettings.status !== 'ready') return <Text style={{ color: c.foregroundMuted, padding: 12 }}>{extraSettings.status === 'loading' ? 'Loading host folders…' : extraSettings.error}</Text>;
  if (settings.status !== 'ready') return <View style={{ padding: 12 }}><Text style={{ color: c.foregroundMuted }}>{settings.status === 'loading' ? 'Loading folders…' : settings.error}</Text></View>;
  const rawHostState = (hostId: string) => hostId === ownerHost ? settings.values : extraSettings.status === 'ready' ? extraSettings.values.hosts[hostId] ?? { mode: 'folders' as const, groups: [], ungroupedOrder: [] } : null;
  // A missing remote settings document is not evidence that its folders were deleted.
  const savedAssignments = settings.values.assignments ?? [];
  const assignments = savedAssignments.filter(assignment => assignment.groupId === null || rawHostState(assignment.folderHostId)?.groups.some(group => group.id === assignment.groupId));
  const hostState = (hostId: string) => { const raw = rawHostState(hostId); return raw ? applyAssignments(raw, hostId, assignments) : null; };
  const presentationHostState = (hostId: string) => { const raw = hostState(hostId); return raw ? withProjectMembers(raw, hostId, projects.map(project => ({ key: project.key, workspaceKeys: project.items.map(workspace => workspace.key) })), nativeAgents.flatMap(bucket => bucket.items.map(ref => ({ ...ref, workspace: { key: bucket.key } }))), assignments) : null; };
  const state = hostState(targetHost!) ?? settings.values;
  const branchOrders = Object.fromEntries(hosts.map(host => [host.serverId, rawHostState(host.serverId)?.branchOrder ?? []]));
  const displayedState = presentationHostState(targetHost!) ?? state;
  const pickerTree = currentPickerTree({ mode: options.grouping, hosts: pickedHost ? hosts.filter(host => host.serverId === pickedHost) : hosts, targetHost: targetHost!, groupsForHost: hostId => presentationHostState(hostId)?.groups ?? [], projects: projects.filter(project => (!workspaceKeys || project.items.some(workspace => workspaceKeys.includes(workspace.key))) && (!conversationOptions.members || nativeAgents.some(bucket => project.items.some(workspace => workspace.key === bucket.key) && bucket.items.some(agent => conversationOptions.members!.some(member => member.hostId === agent.hostId && member.agentId === agent.id))))).flatMap(project => project.items[0] ? [{ key: project.key, title: project.title || 'Project', hostId: project.items[0].hostId, workspaceKeys: project.items.map(workspace => workspace.key) }] : []), agents: nativeAgents.flatMap(bucket => bucket.items.filter(ref => filteredAgents.some(agent => agent.key === ref.key)).map(ref => ({hostId:ref.hostId,id:ref.id,workspace:{key:bucket.key}}))) });
  async function saveFolderEdit(hostId: string, next: typeof state): Promise<boolean> {
    if (pending.current) return false;
    pending.current = true;
    try {
      if (hostId === ownerHost) return settings.status === 'ready' && await settings.save(next, settings.revision);
      if (extraSettings.status === 'ready') return await extraSettings.save({ hosts: { ...extraSettings.values.hosts, [hostId]: next } }, extraSettings.revision);
      return false;
    } finally { pending.current = false; }
  }
  async function dropFolder(source: DragFolder, destination: FolderDestination): Promise<boolean> {
    if (pending.current || settings.status !== 'ready' || source.hostId !== destination.hostId) return false;
    const current = rawHostState(source.hostId);
    if (!current) return false;
    const isProjectView = options.grouping === 'project' || options.grouping === 'server-project';
    const additions = [source.project, destination.project].filter((group): group is import('../shared/model').Group =>
      !!group && !current.groups.some(existing => existing.id === group.id || existing.projectKey === group.projectKey));
    const prepared = { ...current, groups: [...current.groups, ...additions.map(group => ({ ...group, agentIds: [], nativePosition: true }))] };
    let next = relocateGroup(prepared, source.groupId, destination);
    if (next === prepared) { setFolderError('Folders support two levels. Move a folder without children into a top-level folder.'); return false; }
    if (isProjectView && destination.siblingId && !destination.parentId && (!destination.topLevel || options.grouping === 'project')) {
      // Native projects and saved folders share a visible list but not a storage array.
      const identity = (group: import('../shared/model').Group) => group.projectKey ? 'project:' + group.projectKey : group.id;
      const native = projects.filter(p => p.items[0]?.hostId === source.hostId && !current.groups.some(g => g.projectKey === p.key && !g.nativePosition)).sort(projectOrder).map(p => 'project:' + p.key);
      const roots = current.groups.filter(g => !g.parentId && !g.nativePosition && (!g.topLevel || options.grouping === 'project')).map(identity);
      const ids = restoreSlots([...native, ...roots], current.branchOrder ?? [], id => id);
      const moving = prepared.groups.find(g => g.id === source.groupId)!;
      const anchor = prepared.groups.find(g => g.id === destination.siblingId)!;
      const order = reorderList({key:'branches', ids}, current.branchOrder ?? [], identity(moving), identity(anchor), destination.position === 'after');
      if (!order) return true;
      // Reordering peers needs no new project memberships or changes to other views.
      next = { ...(ids.includes(identity(moving)) ? current : next), branchOrder: order };
    }
    pending.current = true; setFolderError(null);
    try {
      const ok = source.hostId === ownerHost ? await settings.save(next, settings.revision) : extraSettings.status === 'ready' ? await extraSettings.save({ hosts: { ...extraSettings.values.hosts, [source.hostId]: next } }, extraSettings.revision) : false;
      if (!ok) setFolderError('Could not move folder. Refresh and try again.');
      if (ok && destination.parentId) setExpanded(previous => new Set([...previous, destination.parentId!]));
      return ok;
    } catch { setFolderError('Could not move folder. Check the server connection and try again.'); return false; }
    finally { pending.current = false; }
  }
  async function dropConversation(source: DragConversation, destination: ConversationDestination): Promise<boolean> {
    if (pending.current || settings.status !== 'ready') return false;
    const current = rawHostState(destination.hostId);
    const projectGroupId = destination.projectKey ? current?.groups.find(group => group.projectKey === destination.projectKey)?.id ?? `project-${Date.now().toString(36)}` : undefined;
    const groupId = projectGroupId ?? destination.groupId;
    if (!current || (!destination.projectKey && groupId !== null && !current.groups.some(group => group.id === groupId))) { setFolderError('This folder is no longer available.'); return false; }
    if (groupId === null && source.hostId !== destination.hostId) { setFolderError('Unfiled belongs to the conversation’s original host.'); return false; }
    if (destination.beforeId === source.agentId && (destination.beforeHostId ?? destination.hostId) === source.hostId) return true;
    let rowOrders = settings.values.rowOrders;
    let sameList = false;
    if (destination.list) {
      const { list } = destination;
      const moved = rowId(source.hostId, source.agentId);
      // A header drop appends; dropping back on the current header changes nothing.
      if (!destination.beforeId && list.ids.includes(moved)) return true;
      const anchor = destination.beforeId ? rowId(destination.beforeHostId ?? destination.hostId, destination.beforeId) : list.ids.at(-1);
      const ids = anchor ? reorderList(list, rowOrders?.[list.key] ?? [], moved, anchor, !destination.beforeId || !!destination.after) : [moved];
      if (!ids) return true;
      sameList = list.ids.includes(moved);
      rowOrders = { ...rowOrders, [list.key]: ids };
    }
    pending.current = true; setFolderError(null);
    try {
      // A reorder within a list must never convert native members to explicit assignments.
      const nextAssignments = sameList ? savedAssignments : [...savedAssignments.filter(item => item.hostId !== source.hostId || item.agentId !== source.agentId), { ...source, folderHostId: destination.hostId, groupId, ...(!destination.list && destination.beforeId ? { beforeId: destination.beforeId, beforeHostId: destination.beforeHostId ?? destination.hostId } : {}) }];
      const newProjectGroup = !sameList && destination.projectKey && !current.groups.some(group => group.id === groupId) ? { id: groupId!, nativePosition: true, projectKey: destination.projectKey, name: (destination.projectTitle || 'Project').slice(0, 60), agentIds: [] } : null;
      if (newProjectGroup && destination.hostId !== ownerHost && !tabScope) {
        if (extraSettings.status !== 'ready' || !await extraSettings.save({ hosts: { ...extraSettings.values.hosts, [destination.hostId]: { ...current, groups: [...current.groups, newProjectGroup] } } }, extraSettings.revision)) { setFolderError('Could not prepare project folder. Try again.'); return false; }
      }
      const nextOwner = {
        ...settings.values,
        ...(rowOrders ? { rowOrders } : {}),
        ...(newProjectGroup && destination.hostId === ownerHost ? { groups: [...settings.values.groups, newProjectGroup] } : {}),
        ...(!sameList ? { assignments: nextAssignments } : {}),
      };
      const saved = tabScope
        ? await tabScope.saveOrganization(nextOwner, settings.revision, newProjectGroup && destination.hostId !== ownerHost ? { ...tabScope.tab.hosts, [destination.hostId]: { ...current, groups: [...current.groups, newProjectGroup] } } : undefined)
        : await settings.save(nextOwner, settings.revision);
      if (!saved) { setFolderError('Could not move conversation. Refresh settings and try again.'); return false; }
      setExpanded(previous => new Set([...previous, destination.groupId ?? 'ungrouped']));
      return true;
    } catch { setFolderError('Could not move conversation. Check the host connection.'); return false; }
    finally { pending.current = false; }
  }
  function moveSelected(destination: ConversationDestination) {
    if (!selected) return;
    void dropConversation(selected, destination).then(ok => {
      if (ok) setMoveSelection(current => current === selected ? null : current);
    });
  }
  async function addConversations(sources: readonly AgentRef[], destination: ConversationDestination, revision?: string): Promise<boolean> {
    if (pending.current || settings.status !== 'ready' || revision !== settings.revision) return false;
    const current = rawHostState(destination.hostId);
    if (!current || !current.groups.some(group => group.id === destination.groupId)) return false;
    pending.current = true;
    try {
      const keys = new Set(sources.map(source => JSON.stringify([source.hostId, source.id])));
      const nextAssignments = [...savedAssignments.filter(assignment => !keys.has(JSON.stringify([assignment.hostId, assignment.agentId]))), ...sources.map(source => ({hostId:source.hostId,agentId:source.id,folderHostId:destination.hostId,groupId:destination.groupId}))];
      const saved = await settings.save({...settings.values, assignments:nextAssignments}, settings.revision);
      if (saved) setExpanded(previous => new Set([...previous,destination.groupId!]));
      return saved;
    } finally { pending.current = false; }
  }
  function conversationRow(reference: AgentRef, groupId: string | null, folderHostId = reference.hostId, project?: {key:string;title:string}, list?: RowList) {
    return <ConversationDropTarget key={reference.key} destination={{ hostId: folderHostId, groupId, list, beforeId: reference.id, beforeHostId: reference.hostId, ...(project ? {projectKey:project.key,projectTitle:project.title} : {}) }} view={view}>
      <DragConversationRow source={{ hostId: reference.hostId, agentId: reference.id }}><ConversationRow loadingColor={options.loadingColor} loadingEffect={options.loadingEffect} reference={reference} view={view} moving={options.grouping === 'manual' && moveSelection !== null} select={id => setMoveSelection({ hostId: reference.hostId, agentId: id })} detailed={detailed} serverLabel={groupId !== null || options.showServer ? hosts.find(host => host.serverId === reference.hostId)?.label || 'Disconnected server' : undefined} /></DragConversationRow>
    </ConversationDropTarget>;
  }
  async function createHostFolder(hostId: string, name: string) {
    const current = rawHostState(hostId);
    if (!current || pending.current) return false;
    pending.current = true;
    try {
      const id = `group-${Date.now().toString(36)}-${Math.random().toString(36).slice(2,6)}`;
      setFreshFolderId(id);
      const next = { ...current, groups: [...current.groups, { id, name, agentIds: [] }] };
      const saved = hostId === ownerHost && settings.status === 'ready' ? await settings.save(next, settings.revision) : extraSettings.status === 'ready' ? await extraSettings.save({ hosts: { ...extraSettings.values.hosts, [hostId]: next } }, extraSettings.revision) : false;
      if (!saved) setFreshFolderId(undefined);
      return saved;
    } finally { pending.current = false; }
  }
  async function folderAction(hostId: string, group: import('../shared/model').Group, action: 'rename' | 'child' | 'delete') {
    setFolderError(null);
    if (action === 'delete') {
      const current = rawHostState(hostId); if (!current || pending.current) return;
      pending.current = true;
      try {
        const removed = removeGroup(current, group.id);
        const next = { ...removed, ...(hostId === ownerHost ? { assignments: savedAssignments.filter(item => item.folderHostId !== hostId || item.groupId !== group.id) } : {}) };
        const ok = hostId === ownerHost && settings.status === 'ready' ? await settings.save(next, settings.revision) : extraSettings.status === 'ready' ? await extraSettings.save({ hosts: { ...extraSettings.values.hosts, [hostId]: next } }, extraSettings.revision) : false;
        if (!ok) setFolderError('Could not delete folder. Please try again.');
      } catch { setFolderError('Could not delete folder. Check the connection.'); }
      finally { pending.current = false; }
      return;
    }
    setParentId(action === 'child' ? group.id : undefined);
    setRenaming(action === 'rename' ? group.id : null);
    rememberFolderRevision(hostId);
    setDraft(action === 'rename' ? group.name : ''); setEditing(true);
  }
  const assigned = new Set(hosts.flatMap(host => (presentationHostState(host.serverId)?.groups ?? []).flatMap(group => group.agentIds.map(id => { const ref = memberRef(host.serverId, id); return `${ref.hostId}:${ref.agentId}`; }))));
  function toggle(id: string) { setExpanded(previous => { const next = new Set(previous); if (next.has(id)) next.delete(id); else next.add(id); return next; }); }
  function folderVersion(hostId: string) {
    const hostSettings = hostId === ownerHost ? settings : extraSettings;
    return hostSettings.status === 'ready' ? hostSettings.revision : undefined;
  }
  function rememberFolderRevision(hostId = targetHost!) {
    const revision = folderVersion(hostId);
    folderRevision.current = revision === undefined ? null : { hostId, viewHost: targetHost!, revision };
  }
  function closeFolderEditor() { if (!folderSaving) { folderRevision.current = null; setEditing(false); setRenaming(null); setFolderError(null); } }
  async function create() {
    const name = draft.trim(); if (!editing || !name || pending.current || folderSaving || settings.status !== 'ready') return;
    const edit = folderRevision.current;
    // Never persist the display projection: it includes temporary cross-host moves.
    const current = edit && rawHostState(edit.hostId);
    if (!edit || !current || edit.viewHost !== targetHost || edit.revision !== folderVersion(edit.hostId)) {
      setFolderError('Folders changed on another client. Cancel and reopen this editor before saving.'); return;
    }
    setFolderSaving(true); setFolderError(null);
    try {
      const id = `group-${Date.now().toString(36)}`;
      const groups = renaming ? current.groups.map(g => g.id === renaming ? { ...g, name } : g) : [...current.groups, { id, name, agentIds: [], ...(parentId ? { parentId } : options.grouping !== 'manual' ? { topLevel: true } : {}) }];
      if (!renaming) setFreshFolderId(id);
      if (await saveFolderEdit(edit.hostId, { ...current, groups })) { setDraft(''); setEditing(false); setRenaming(null); }
      else setFolderError('Could not save. Please try again.');
    } catch { setFolderError('Could not save. Check the server connection and try again.'); }
    finally { setFolderSaving(false); }
  }
  const filtersActive = !!search.trim() || conversationOptions.filter !== 'all' || projectFilter.length > 0 || labelFilter.length > 0 || options.showBackground === false || pickedHost !== null;
  const searchHeader = (
    <View style={{ flexDirection: 'row', alignItems: 'center', marginHorizontal: 8, marginVertical: 4, gap: 6 }}>
      <Glyph name="search" size={12} color={c.foregroundMuted} />
      <TextInput accessibilityLabel="Filter conversations" value={search} onChangeText={setSearch} placeholder="Filter conversations…" placeholderTextColor={c.foregroundMuted} autoCapitalize="none" autoCorrect={false} style={{ flex: 1, minWidth: 0, height: view.layout.compact ? 40 : 28, paddingVertical: 0, color: c.foreground, fontSize: 11, ...(view.layout.platform === 'web' ? { outlineStyle: 'none' as const } : {}) } as import('react-native').TextStyle} />
      {filtersActive && <Pressable theme={view.theme} accessibilityLabel="Clear filters" onPress={() => { setSearch(''); setProjectFilter([]); setLabelFilter([]); setPickedHost(null); void option({ filter: 'all', showBackground: true }); }} style={{ minWidth: view.layout.compact ? 44 : 28, minHeight: view.layout.compact ? 44 : 28, justifyContent: 'center', alignItems: 'center' }}><Glyph name="close" color={c.foregroundMuted} size={12} /></Pressable>}
    </View>
  );
  const groupingNames = { manual: 'Custom folders', server: 'Server', project: 'Project', 'server-project': 'Server / Project' };
  const viewMenu: DropdownItem[] = [
    { id: 'grouping', icon: 'folder', label: 'Group by', value: groupingNames[options.grouping], items: (Object.keys(groupingNames) as Array<keyof typeof groupingNames>).map(grouping => ({ id: grouping, icon: ({ manual: 'folder', server: 'server', project: 'project', 'server-project': 'globe' } as const)[grouping], label: groupingNames[grouping], checked: options.grouping === grouping, onSelect: () => { void option({ grouping }); setMoveSelection(null); } })) },
    { id: 'sort', icon: 'sort', label: 'Sort by', value: ({ activity: 'Last activity', created: 'Created', title: 'Title', manual: 'Custom order' })[conversationOptions.sortBy], items: [
      ...(['activity','created','title','manual'] as const).map(sortBy => ({ id: sortBy, icon: ({ activity: 'clock', created: 'plus', title: 'title', manual: 'move' } as const)[sortBy], label: ({ activity: 'Last activity', created: 'Creation time', title: 'Title', manual: 'Custom order' })[sortBy], checked: conversationOptions.sortBy === sortBy, onSelect: () => { void option({ sortBy }); } })),
      { id: 'asc', label: 'Ascending', separatorBefore: true, checked: conversationOptions.sortDirection === 'asc', disabled: conversationOptions.sortBy === 'manual', onSelect: () => { void option({ sortDirection: 'asc' }); } },
      { id: 'desc', label: 'Descending', checked: conversationOptions.sortDirection === 'desc', disabled: conversationOptions.sortBy === 'manual', onSelect: () => { void option({ sortDirection: 'desc' }); } },
    ] },
    { id: 'titles', icon: 'title', label: 'Titles', value: detailed ? 'Multiline' : 'Single line', items: [{ id: 'single', label: 'Single line', checked: !detailed, onSelect: () => { void option({ multilineTitles: false }); } }, { id: 'multiline', label: 'Multiline', checked: detailed, onSelect: () => { void option({ multilineTitles: true }); } }] },
    { id: 'display', icon: 'settings', label: 'Display', items: [
      { id: 'labels', label: 'Server labels', checked: options.showServer, onSelect: () => { void option({ showServer: !options.showServer }); } },
      { id: 'tabs', label: 'Server tabs', checked: options.showTabs, onSelect: () => { void option({ showTabs: !options.showTabs }); setPickedHost(null); } },
      { id: 'counts', label: 'Conversation counts', checked: options.showCounts, onSelect: () => { void option({ showCounts: !options.showCounts }); } },
      { id: 'loading-color', label: 'Loading color', height: view.layout.compact ? 74 : 62, separatorBefore: true, content: <View style={{ gap: 6, paddingVertical: 6 }}>
        <Text style={{ color: c.foregroundMuted, fontSize: 11 }}>Loading color</Text>
        <View style={{ flexDirection: 'row', gap: 4 }}>{[{ name: 'Blue', value: '#4F86F7' }, { name: 'Purple', value: '#A78BFA' }, { name: 'Cyan', value: '#22B8CF' }, { name: 'Orange', value: '#F59E42' }, { name: 'Pink', value: '#EC70AC' }].map(color => <Pressable key={color.value} theme={view.theme} accessibilityRole="button" accessibilityLabel={`Loading color: ${color.name}`} accessibilityState={{ selected: (options.loadingColor || '#4F86F7') === color.value, disabled: savingPreferences }} disabled={savingPreferences || preferences.status !== 'ready'} onPress={() => { void option({ loadingColor: color.value }); }} style={{ width: view.layout.compact ? 44 : 32, height: view.layout.compact ? 44 : 32, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: (options.loadingColor || '#4F86F7') === color.value ? c.foregroundMuted : 'transparent' }}><View style={{ width: 14, height: 14, borderRadius: 7, backgroundColor: color.value }} /></Pressable>)}</View>
      </View> },
      ...loadingEffects.map((effect, index) => ({ id: `loading-${effect.id}`, label: `Loading · ${effect.label}`, separatorBefore: index === 0, preview: <LoadingMark effect={effect.id} color={options.loadingColor} />, checked: (options.loadingEffect || 'spinner') === effect.id, keepOpen: true, onSelect: () => { void option({ loadingEffect: effect.id }); } })),
    ] },
    { id: 'hosts', icon: 'server', label: 'Host', separatorBefore: true, value: hosts.find(host => host.serverId === (options.grouping === 'manual' ? targetHost : pickedHost))?.label || 'All hosts', items: [...(options.grouping !== 'manual' ? [{ id: 'all', label: 'All hosts', checked: pickedHost === null, onSelect: () => setPickedHost(null) }] : []), ...hosts.map(host => ({ id: host.serverId, label: host.label, checked: pickedHost === host.serverId, onSelect: () => setPickedHost(host.serverId) }))] },
    { id: 'projects', icon: 'project', label: 'Project', value: projectFilter.length ? `${projectFilter.length} selected` : undefined, items: [
      { id: 'all-projects', label: 'All projects', checked: !projectFilter.length, onSelect: () => setProjectFilter([]) },
      ...projects.map(project => ({ id: project.key, icon: 'project' as const, label: project.title || 'Project', checked: projectFilter.includes(project.key), keepOpen: true, onSelect: () => setProjectFilter(previous => previous.includes(project.key) ? previous.filter(key => key !== project.key) : [...previous, project.key]) })),
    ] },
    { id: 'labels', icon: 'tag', label: 'Labels', separatorBefore: true, value: labelFilter.length ? `${labelFilter.length} selected` : undefined, items: [
      { id: 'all-labels', label: 'All labels', checked: !labelFilter.length, onSelect: () => setLabelFilter([]) },
      ...labels.map(label => ({ id: label.key, icon: 'tag' as const, label: label.title || label.key, checked: labelFilter.includes(label.key), keepOpen: true, onSelect: () => setLabelFilter(previous => previous.includes(label.key) ? previous.filter(key => key !== label.key) : [...previous, label.key]) })),
    ] },
    { id: 'background', label: 'Show background workspaces', separatorBefore: true, checked: options.showBackground !== false, onSelect: () => { void option({ showBackground: options.showBackground === false }); } },
    { id: 'filter', icon: 'filter', label: 'Status', value: ({ all: 'All', running: 'Running', attention: 'Needs attention', errors: 'Errors' })[conversationOptions.filter], items: (['all','running','attention','errors'] as const).map(filter => ({ id: filter, icon: ({ all: 'project', running: 'clock', attention: 'alert', errors: 'alert' } as const)[filter], label: ({ all: 'All conversations', running: 'Running', attention: 'Needs attention', errors: 'Errors' })[filter], checked: conversationOptions.filter === filter, onSelect: () => { void option({ filter }); } })) },
    ...(view.tabControls ? [{id:'custom-tabs',icon:'tabs' as const,label:'Custom tabs',value:view.tabControls.enabled?'On':'Off',items:view.tabControls.items}] : []),
    { id: 'tabs', icon: 'tabs', label: 'Server tabs', value: options.showTabs ? ({ full: 'Name', compact: 'Initial', number: 'Count' })[options.tabStyle] : 'Hidden', items: [
      { id: 'tabs-visible', label: 'Show server tabs', checked: options.showTabs, onSelect: () => { void option({ showTabs: !options.showTabs }); } },
      ...(['full','compact','number'] as const).map(tabStyle => ({ id: tabStyle, label: ({ full: 'Name', compact: 'Initial', number: 'Count' })[tabStyle], checked: options.showTabs && options.tabStyle === tabStyle, onSelect: () => { void option({ tabStyle, showTabs: true }); } })),
    ] },
    ...(options.grouping === 'manual' ? [{ id: 'organize', label: 'Organize conversations…', separatorBefore: true, onSelect: () => { setMoveSelection('choosing'); setShowOptions(false); } }] : []),
  ];
  return <FolderDragProvider surface={c.surface1} groups={hostId => rawHostState(hostId)?.groups ?? []} move={dropFolder}><ConversationDragProvider move={dropConversation}><ScrollView style={{ flex: 1, minWidth: 0, width: '100%', backgroundColor: c.surface0 }} contentContainerStyle={{ padding: 8, gap: 2, minWidth: 0 }}>
    <FolderDropTarget hostId={targetHost!} root anyHost view={view}><View style={{ flexDirection: 'row', alignItems: 'center', minWidth: 0 }}>
      <Text style={{ flex: 1, color: c.foreground, fontSize: 12, fontWeight: '600', paddingLeft: 8 }}>{tabScope?.tab.name || 'Conversations'}</Text>
      <Pressable theme={view.theme} accessibilityRole="button" accessibilityLabel={editing ? 'Cancel' : 'New folder'} accessibilityState={{ expanded: editing, disabled: folderSaving }} disabled={folderSaving} onPress={() => { if (editing) closeFolderEditor(); else { rememberFolderRevision(); setParentId(undefined); setRenaming(null); setDraft(''); setFolderError(null); setEditing(true); } }} style={{ width: view.layout.compact ? 44 : 32, height: view.layout.compact ? 44 : 32, alignItems: 'center', justifyContent: 'center' }}><Glyph name={editing ? 'close' : 'plus'} color={c.foregroundMuted} /></Pressable>
      <Pressable theme={view.theme} accessibilityRole="button" accessibilityLabel={allCollapsed ? "Restore expansion" : "Collapse all"} accessibilityHint={allCollapsed ? "Restore branches to their previous expansion state" : "Collapse all folders, projects and servers"} onPress={() => { if (allCollapsed) setExpanded(new Set(expandedBeforeCollapse.current)); else { expandedBeforeCollapse.current = new Set(expanded); setExpanded(new Set()); } setAllCollapsed(value => !value); setCollapseVersion(value => value + 1); setMenu(null); setPicker(null); }} style={{ width: view.layout.compact ? 44 : 32, height: view.layout.compact ? 44 : 32, alignItems: 'center', justifyContent: 'center' }}><Glyph name={allCollapsed ? "expand" : "collapse"} color={c.foregroundMuted} /></Pressable>
      <Pressable theme={view.theme} accessibilityRole="button" accessibilityLabel="Filter" accessibilityHint="Grouping, sorting, search and filters" focusRef={optionsButton} accessibilityState={{ expanded: showOptions }} onPress={() => setShowOptions(v => !v)} style={{ width: view.layout.compact ? 44 : 32, height: view.layout.compact ? 44 : 32, alignItems: 'center', justifyContent: 'center' }}><Glyph name="settings" color={c.foregroundMuted} />{filtersActive && <View style={{ position: 'absolute', top: 5, right: 5, width: 4, height: 4, borderRadius: 2, backgroundColor: c.accent || c.foreground }} />}</Pressable>
    </View></FolderDropTarget>
    {moveSelection !== null && button('Done', () => setMoveSelection(null))}
    <DropdownMenu anchor={optionsAnchor} close={() => setShowOptions(false)} view={view} busy={savingPreferences || view.tabControls?.saving || preferences.status !== 'ready'} error={preferenceError} header={searchHeader} items={viewMenu} />
    {options.showTabs !== false && hosts.length > 0 && <ScrollView horizontal showsHorizontalScrollIndicator={false} accessibilityLabel="Server tabs" contentContainerStyle={{ flexDirection: 'row', gap: 2, paddingHorizontal: 4 }} style={{ flexGrow: 0, minWidth: 0 }}>
      {hosts.length > 1 && options.grouping !== 'manual' && <Pressable theme={view.theme} accessibilityRole="tab" accessibilityLabel="All hosts" accessibilityState={{ selected: pickedHost === null }} onPress={() => setPickedHost(null)} style={{ minHeight: view.layout.compact ? 44 : 32, paddingHorizontal: 8, justifyContent: 'center', backgroundColor: pickedHost === null ? c.surface1 : 'transparent' }}><Text style={{ color: c.foregroundMuted, fontSize: 11 }}>All</Text></Pressable>}
      {hosts.map(host => <Pressable theme={view.theme} key={host.serverId} accessibilityRole="tab" accessibilityLabel={`Select host ${host.label}`} accessibilityState={{ selected: hosts.length === 1 || (options.grouping === 'manual' ? targetHost === host.serverId : pickedHost === host.serverId) }} accessibilityHint={`${allAgents.filter(a => a.hostId === host.serverId && (!tabScope || tabScope.tab.members.some(member => member.hostId === a.hostId && member.agentId === a.id))).length} conversations`} onPress={() => { setPickedHost(host.serverId); setMoveSelection(null); setEditing(false); setDraft(''); setExpanded(new Set(['ungrouped'])); setPicker(null); setMenu(null); setRenaming(null); }} style={{ maxWidth: 220, minHeight: view.layout.compact ? 44 : 32, minWidth: 32, flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 8, borderRadius: 5, backgroundColor: hosts.length === 1 || (options.grouping === 'manual' ? targetHost === host.serverId : pickedHost === host.serverId) ? c.surface2 : 'transparent' }}><Text numberOfLines={1} style={{ color: c.foregroundMuted, fontSize: 11, flexShrink: 1 }}>{options.tabStyle === 'number' ? allAgents.filter(a => a.hostId === host.serverId && (!tabScope || tabScope.tab.members.some(member => member.hostId === a.hostId && member.agentId === a.id))).length : options.tabStyle === 'compact' ? host.label.slice(0, 1).toUpperCase() : host.label}{options.tabStyle !== 'number' && options.showCounts ? ` · ${allAgents.filter(a => a.hostId === host.serverId && (!tabScope || tabScope.tab.members.some(member => member.hostId === a.hostId && member.agentId === a.id))).length}` : ''}{host.status === 'offline' || host.status === 'error' ? ' (offline)' : ''}</Text></Pressable>)}
    </ScrollView>}
    <EntryReveal open={editing} height={view.layout.compact ? 52 : 40}>
      <View style={{ marginHorizontal: 8, marginTop: 2, marginBottom: 6, minWidth: 0 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', minWidth: 0, borderRadius: 5, borderWidth: 1, borderColor: folderFocused ? c.accent : c.border, backgroundColor: c.surface1 }}>
          <TextInput ref={folderInput} accessibilityLabel="Folder name" accessibilityHint="Enter a name and press Enter to save. Escape cancels." value={draft} onChangeText={value => { setDraft(value); setFolderError(null); }} placeholder={renaming ? 'Folder name…' : parentId ? 'Subfolder name…' : 'Folder name…'} placeholderTextColor={c.foregroundMuted} maxLength={60} editable={editing && !folderSaving} autoCapitalize="none" autoCorrect={false} returnKeyType="done" onFocus={() => setFolderFocused(true)} onBlur={() => setFolderFocused(false)} onKeyPress={event => { if (event.nativeEvent.key === 'Escape') closeFolderEditor(); }} onSubmitEditing={() => { void create(); }} style={{ flex: 1, minWidth: 0, height: view.layout.compact ? 42 : 30, paddingVertical: 0, paddingHorizontal: 8, color: c.foreground, fontSize: 12, ...(view.layout.platform === 'web' ? { outlineStyle: 'none' as const } : {}) } as import('react-native').TextStyle} />
          <Pressable theme={view.theme} accessibilityRole="button" accessibilityLabel={folderSaving ? 'Saving folder' : renaming ? 'Save' : 'Create'} accessibilityHint={renaming ? 'Save folder name' : 'Create folder'} accessibilityState={{ busy: folderSaving, disabled: !editing || folderSaving || !draft.trim() }} disabled={!editing || folderSaving || !draft.trim()} onPress={() => { void create(); }} style={{ width: view.layout.compact ? 44 : 32, height: view.layout.compact ? 42 : 30, alignItems: 'center', justifyContent: 'center', opacity: draft.trim() || folderSaving ? 1 : 0.4 }}>{folderSaving ? <StatusMark loadingColor={options.loadingColor} state="connecting" theme={view.theme} /> : <Glyph name="arrowRight" color={draft.trim() ? c.accent : c.foregroundMuted} />}</Pressable>
        </View>
      </View>
    </EntryReveal>
    {tabScope && !tabScope.tab.members.length && <View style={{padding:8,gap:4}}><Text style={{color:c.foregroundMuted,fontSize:11}}>Add existing conversations to this tab.</Text><Pressable theme={view.theme} accessibilityRole="button" accessibilityLabel="Add conversations to empty tab" onPress={tabScope.openMembers} style={{minHeight:view.layout.compact?44:32,justifyContent:'center'}}><Text style={{color:c.foreground,fontSize:12}}>Choose conversations…</Text></Pressable></View>}
    {folderError && <Text accessibilityRole="alert" style={{ marginHorizontal: 8, marginBottom: 6, color: c.statusDanger, fontSize: 11, lineHeight: 16 }}>{folderError}</Text>}
    {selected && <Text style={{ color: c.foregroundMuted, fontSize: 11, padding: 8 }}>Choose a folder for the selected conversation</Text>}
    <Transition identity={`${options.grouping}:${targetHost}:${options.showTabs}`}>
    {options.grouping !== 'manual' && <AutomaticTree pickerTree={pickerTree} addConversations={addConversations} revision={settings.revision} assignedConversations={assigned} conversationOptions={{ ...conversationOptions, branchOrders }} unfiledOrder={hostId => hostState(hostId)?.ungroupedOrder ?? []} folderAction={folderAction} createFolder={createHostFolder} foldersForHost={hostId => presentationHostState(hostId)?.groups ?? []} mode={options.grouping} hosts={pickedHost ? hosts.filter(host => host.serverId === pickedHost) : hosts} view={view} row={conversationRow} />}
    {options.grouping === 'manual' && [...state.groups.filter(g => !g.parentId).flatMap(g => [g, ...(!g.projectKey && expanded.has(g.id) ? state.groups.filter(child => child.parentId === g.id) : [])]), { id: 'ungrouped', name: 'Unfiled', agentIds: visible.filter(a => !assigned.has(`${a.hostId}:${a.id}`)).map(a => a.id) }].map(group => {
      if ('projectKey' in group && group.projectKey) return <ProjectFolder key={group.id} group={group} groups={state.groups} hostId={targetHost!} view={view} row={conversationRow} folderAction={folderAction} pickerTree={pickerTree} addConversations={addConversations} revision={settings.revision} options={conversationOptions} chooseDestination={selected ? moveSelected : undefined} foldersForHost={hostId => presentationHostState(hostId)?.groups ?? []} />;
      const displayGroup = displayedState.groups.find(candidate => candidate.id === group.id) ?? group;
      const sourceIds = group.id === 'ungrouped' ? [...new Set([...state.ungroupedOrder, ...group.agentIds])] : group.agentIds;
      const memberAgents = filteredAgents.filter(agent => containsMember(group.agentIds, targetHost!, agent.hostId, agent.id));
      const baseRows = conversationOptions.sortBy === 'manual' ? sourceIds.flatMap(id => { const member = memberRef(targetHost!, id); return memberAgents.filter(agent => agent.id === member.agentId && agent.hostId === member.hostId); }) : memberAgents;
      const { rows, list } = conversationList(baseRows, conversationOptions, targetHost!, group.id === 'ungrouped' ? null : group.id);
      const open = expanded.has(group.id);
      const members = [...displayGroup.agentIds, ...displayedState.groups.filter(child => child.parentId === group.id).flatMap(child => child.agentIds)];
      const folderStatus = aggregateStates(stateGroups.filter(bucket => bucket.items.some(agent => containsMember(members, targetHost!, agent.hostId, agent.id))).map(bucket => bucket.key));
      return <FolderArrival key={group.id} fresh={group.id === freshFolderId}><View ref={markMotionBranch} style={{ minWidth: 0, marginLeft: 'parentId' in group && group.parentId ? 12 : 0 }}>
        <FolderDropTarget hostId={targetHost!} group={group.id === 'ungrouped' ? undefined : group} root={group.id === 'ungrouped'} view={view} activate={() => setExpanded(previous => new Set([...previous, group.id]))}><DragFolderRow disabled={group.id === 'ungrouped'} source={{hostId:targetHost!,groupId:group.id}}><ConversationDropTarget destination={{ hostId: targetHost!, groupId: group.id === 'ungrouped' ? null : group.id, list }} view={view} activate={() => setExpanded(previous => new Set([...previous, group.id]))}><View style={{ ...feedback, flexDirection: 'row', alignItems: 'center', borderRadius: 8, backgroundColor: c.surface1 }}>
        <Pressable theme={view.theme} accessibilityRole="button" accessibilityLabel={`Folder ${group.name}`} accessibilityState={{ expanded: open }} onPress={() => { if (selected) moveSelected({ hostId: targetHost!, groupId: group.id === 'ungrouped' ? null : group.id }); else toggle(group.id); }} style={({ pressed }) => ({ minHeight: view.layout.compact ? 44 : 36, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 8, borderRadius: 8, flex: 1, minWidth: 0, backgroundColor: pressed ? c.surface2 : 'transparent', borderWidth: 1, borderColor: 'transparent' })}>
          <Disclosure open={open} color={c.foregroundMuted} /><BranchIcon loadingColor={options.loadingColor} loadingEffect={options.loadingEffect} state={folderStatus.state} hasUpdates={folderStatus.hasUpdates} open={open} icon="folder" theme={view.theme} /><Text numberOfLines={1} style={{ color: c.foreground, fontSize: 12, fontWeight: '600', flex: 1 }}>{group.name}</Text><Text style={{ color: c.foregroundMuted, fontSize: 11 }}>{rows.length}</Text>
        </Pressable>
        {group.id !== 'ungrouped' && <><ConversationViewContext.Provider value={{options:conversationOptions,pickerTree,foldersForHost:hostId=>presentationHostState(hostId)?.groups??[],unfiledOrder:()=>[],addConversations,revision:settings.revision}}><FolderAdd hostId={targetHost!} group={group} view={view} /></ConversationViewContext.Provider>{button('⋮', () => { setMenu(menu === group.id ? null : group.id); setPicker(null); })}</>}
        </View></ConversationDropTarget></DragFolderRow></FolderDropTarget>
        <Reveal open={menu === group.id}><View style={{ flexDirection: 'row', flexWrap: 'wrap', padding: 4, backgroundColor: c.surface1 }}>
          {!('parentId' in group && group.parentId) && button('New subfolder', () => { rememberFolderRevision(); setParentId(group.id); setRenaming(null); setDraft(''); setFolderError(null); setEditing(true); setMenu(null); })}
          {button('Rename', () => { rememberFolderRevision(); setRenaming(group.id); setDraft(group.name); setFolderError(null); setEditing(true); setMenu(null); })}
          {button('Move up', () => { const siblings = state.groups.filter(candidate => (candidate.parentId ?? null) === ('parentId' in group ? group.parentId ?? null : null) && !!candidate.topLevel === !!('topLevel' in group && group.topLevel)); const index = siblings.findIndex(candidate => candidate.id === group.id); if (index > 0) void dropFolder({hostId:targetHost!,groupId:group.id},{hostId:targetHost!,parentId:'parentId' in group ? group.parentId ?? null : null,topLevel:!!('topLevel' in group && group.topLevel),siblingId:siblings[index - 1].id,position:'before'}); })}
          {button('Delete folder', () => { void folderAction(targetHost!, group, 'delete'); setMenu(null); })}
        </View></Reveal>
        <Reveal open={picker === group.id}><View style={{ padding: 6, backgroundColor: c.surface1 }}>
          <Text style={{ color: c.foregroundMuted, fontSize: 11, padding: 6 }}>Add conversations to this folder</Text>
          {allAgents.filter(a => !containsMember(group.agentIds,targetHost!,a.hostId,a.id)).map(reference => <AddConversation key={reference.key} reference={reference} view={view} add={() => { void dropConversation({hostId:reference.hostId,agentId:reference.id},{hostId:targetHost!,groupId:group.id}).then(ok => { if (ok) { setPicker(null); setExpanded(previous => new Set([...previous, group.id])); } }); }} />)}
          {button('Close', () => setPicker(null))}
        </View></Reveal>
        <Reveal open={open}><FolderDropTarget hostId={targetHost!} group={group.id === 'ungrouped' ? undefined : group} root={group.id === 'ungrouped'} insideOnly view={view}><ConversationDropTarget destination={{ hostId: targetHost!, groupId: group.id === 'ungrouped' ? null : group.id, list }} view={view}><View style={{ minHeight: view.layout.compact ? 36 : 28 }}>{rows.map(reference => conversationRow(reference, group.id === 'ungrouped' ? null : group.id, targetHost!, undefined, list))}{!rows.length && <Text style={{ color: c.foregroundMuted, fontSize: 10, paddingHorizontal: 12, paddingVertical: 4 }}>{search || conversationOptions.filter !== 'all' ? 'No matching conversations' : 'Drop conversations here'}</Text>}</View></ConversationDropTarget></FolderDropTarget></Reveal>
      </View></FolderArrival>;
    })}
    </Transition>
    {(settings.saveError || extraSettings.saveError || preferences.saveError) && <Text style={{ color: c.statusDanger, padding: 8 }}>{settings.saveError || extraSettings.saveError || preferences.saveError}</Text>}
  </ScrollView></ConversationDragProvider></FolderDragProvider>;
}

function AddConversation({ reference, view, add }: { reference: AgentRef; view: PluginSidebarViewProps; add(): void }) {
  const title = useAgent(reference, agent => agent.title);
  return <Pressable theme={view.theme} accessibilityRole="button" accessibilityLabel={`Add ${title || 'Untitled conversation'}`} onPress={add} style={{ minHeight: view.layout.compact ? 44 : 36, padding: 8 }}><Text numberOfLines={2} style={{ color: view.theme.colors.foreground, fontSize: 12 }}>＋ {title || 'Untitled conversation'}</Text></Pressable>;
}
