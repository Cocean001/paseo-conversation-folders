import { FolderEntry } from './folder-entry';
import { ContextMenu, type MenuAction, type MenuPoint } from './context-menu';
import { ActionDialog } from './action-dialog';
import { useMenuTrigger } from './menu-trigger';
import { useServerTabs } from './server-tabs';
import { TaskViews } from './task-views';
import { ModeBar, LayoutEditor, LayoutContext, defaults } from './sidebar-layout';
import { conversationType, groupType, sectionType } from './layout-context';
import { currentPickerTree } from '../shared/folder-picker';
import { FolderAdd } from './folder-add';
import { ConversationViewContext } from './conversation-view';
import { FolderDragProvider, DragFolderRow, markMotionBranch, FolderDropTarget, type DragFolder, type FolderDestination } from './folder-drag';
import { SidebarTabsView, type SidebarTabScope, type SidebarTabControls } from './sidebar-tabs';
import { ConversationActions } from './conversation-actions';
import { hasCoarsePointer, watchPointer, touchMenu, revealConversation, openPaseoPath, transcriptSearchPath } from './web';
import { TouchDragProvider, TouchScrollView, useTouchDrag } from './touch-drag';
import { SteadyProvider, useSteadyList } from './steady';
import { conversationState, aggregateStates, quietSubtask } from '../shared/status';
import { ConversationDragProvider, DragConversationRow, ConversationDropTarget, type DragConversation, type ConversationDestination } from './drag-and-drop';
import { createAgentIndexCollector, stabilizeOpeningChat, conversationList, projectOrder, reorderList, projectSlots, rowId, type RowList, conversationOrder, matchesConversation, defaultConversationOptions, queryActiveAgents, queryFilteredManualAgents, queryFolderStates, queryHostCounts, queryPinnedAgents, shownTitle, type AgentIndex, type ConversationOptions, type ProjectGroupEntry } from '../shared/conversations';
import { DropdownMenu, type DropdownAnchor, type DropdownItem } from './dropdown-menu';
import type { AgentRef, PluginSidebarViewProps } from '@getpaseo/plugin/client';
import { useAgent, useAgents, useHosts, useSettings, useRpc, useWorkspaces } from '@getpaseo/plugin/client';
import { FeedbackPressable as Pressable, Glyph, Reveal, Disclosure, Transition, StatusMark, BranchIcon, FolderArrival, LoadingMark, loadingEffects, type LoadingEffect } from './visuals';
import { memo, useContext, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { ActivityIndicator, Text, TextInput, View, Platform } from 'react-native';
import { ScrollView } from '@getpaseo/plugin/client/ui';
import { sidebarLayout, organization, hostOrganizations, displayPreferences, pinnedConversations } from '../shared/settings';
import { PinsContext, pinKey, type Pins } from './pins';
import { hostContext, transcriptSearch } from '../shared/host-context';
import { AutomaticTree, ProjectFolder } from './automatic-tree';
import { insertFolder, removeGroup, relocateGroup, memberRef, containsMember, applyAssignments, withProjectMembers } from '../shared/model';
import { t, useAppLanguage } from './i18n';
import { ViewStateProvider, useBranchOpen, useViewState } from './view-state';
import type { ReactNode } from 'react';

// CSS transitions remain local to plugin rows; reduced-motion disables them.
const mediaQuery = (globalThis as unknown as { matchMedia?: (query: string) => { matches: boolean } }).matchMedia;
const feedback = Platform?.OS === 'web' && mediaQuery && !mediaQuery('(prefers-reduced-motion: reduce)').matches ? { transitionProperty: 'background-color, opacity', transitionDuration: '140ms', transitionTimingFunction: 'ease-out' } : {};

function useMemoRef<T>(compute: () => T, deps: readonly unknown[]): T {
  if (typeof useRef !== 'function') return compute();
  const cache = useRef<{ deps: readonly unknown[]; value: T } | null>(null);
  if (!cache || typeof cache !== 'object') return compute();
  if (!cache.current || cache.current.deps.length !== deps.length || deps.some((dep, i) => !Object.is(dep, cache.current!.deps[i]))) {
    cache.current = { deps, value: compute() };
  }
  return cache.current.value;
}
const memoize = memo ?? (<P extends object>(component: (props: P) => ReactNode) => component);

const PROJECTS_QUERY = { groupBy: (workspace: any) => workspace.project ? { key: workspace.project.key, title: workspace.projectDisplayName ?? undefined } : [] };
const LABELS_QUERY = { groupBy: (workspace: any) => workspace.labels };
const BACKGROUND_QUERY = { where: (workspace: any) => workspace.background };
const EMPTY_HOSTS: readonly string[] = [];
const EMPTY_AGENT_REFS: readonly AgentRef[] = [];
const NO_AGENTS_QUERY = { hosts: EMPTY_HOSTS, where: () => false };

const newFolderId = () => `group-${Date.now().toString(36)}-${Math.random().toString(36).slice(2,6)}`;

type SubtaskChip = { count: number; open: boolean; alert: boolean; toggle(): void };
type ConversationRowProps = { selectedState?: string; drag?: DragConversation; subtasks?: SubtaskChip; nested?: boolean; loadingColor?: string; loadingEffect?: LoadingEffect; reference: AgentRef; view: PluginSidebarViewProps; selected: boolean; ownerHost?: string | null; select(id: string): void; moving: boolean; detailed?: boolean; serverLabel?: string };
const ConversationRow = memoize(function ConversationRow({ reference, view, selected, selectedState, ownerHost, select, moving, detailed, serverLabel, loadingEffect, loadingColor, subtasks, nested, drag }: ConversationRowProps) {
  const agent = useAgent(reference, a => ({ title: a.title, status: a.status, requiresAttention: a.requiresAttention, attentionReason: a.attentionReason }));
  const touch = useTouchDrag();
  const layout = useContext(LayoutContext);
  const anchor = useRef<View>(null);
  const wasSelected = useRef(selected);
  useEffect(() => {
    const justSelected = selected && !wasSelected.current;
    wasSelected.current = selected;
    if (justSelected && layout.followActive && anchor.current) return revealConversation(anchor.current);
  }, [selected, layout.followActive]);
  if (!agent) return null;
  const c = view.theme.colors;
  const state = agent.status === 'initializing' && !agent.requiresAttention && selectedState ? selectedState : conversationState(agent);
  // ActionRow paints one selection surface behind both the content and the trailing controls.
  return <ConversationActions reference={reference} view={view} ownerHost={ownerHost}>{(openActions, labels = []) => <View ref={anchor} style={{ flexDirection: 'row', alignItems: 'center', minWidth: 0, paddingVertical: layout.spacing / 2 }}>
    <Pressable theme={view.theme} hoverBackground="transparent" accessibilityState={{ selected }} accessibilityRole="button" accessibilityLabel={agent.title || t('Untitled conversation')} onPress={() => view.navigation.openAgent(reference)} onLongPress={moving ? () => select(reference.id) : touchMenu(view) ? () => { if (touch && drag) touch.lift({ kind: 'conversation', value: drag }, agent.title ? shownTitle(agent.title) : t('Untitled conversation'), openActions); else if (touch) touch.holdMenu(openActions); else openActions(); } : undefined} style={() => ({ flex: 1, minWidth: 0, minHeight: touchMenu(view) ? 44 : 32, paddingLeft: 10, paddingRight: 6, flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: 'transparent', borderRadius: 6 })}>
      {/* Inside a parent, a finished unread subtask is not news; running, permission and error still show. */}
      <StatusMark loadingColor={loadingColor} loadingEffect={loadingEffect} state={nested && state === 'updated' ? 'finished' : state} theme={view.theme} />
      <View style={{ flex: 1, minWidth: 0, paddingVertical: serverLabel || labels.length || detailed ? 4 : 0 }}>
        <Text selectable={false} numberOfLines={detailed ? 2 : 1} style={{ color: nested ? c.foregroundMuted : c.foreground, ...conversationType(view, layout.fontSize, nested), fontWeight: '400' }}>{agent.title ? shownTitle(agent.title) : t('Untitled conversation')}</Text>
        {(!!serverLabel || labels.length > 0) && <View style={{flexDirection:'row',alignItems:'center',gap:5,minWidth:0}}>
          {!!serverLabel && <Text selectable={false} numberOfLines={1} style={{color:c.foregroundMuted,fontSize:11,lineHeight:15,flexShrink:1,minWidth:0}}>{serverLabel}</Text>}
          {labels.length > 0 && <View accessibilityLabel={t('Workspace labels')+': '+labels.join(', ')}
            style={{flexDirection:'row',alignItems:'center',gap:3,minWidth:0,flexShrink:1,maxWidth:serverLabel?'62%':'100%',paddingHorizontal:5,
              backgroundColor:c.border,borderRadius:Math.min(7,layout.cornerRadius)}}>
            <Glyph name="tag" color={c.foregroundMuted} size={10}/>
            <Text selectable={false} numberOfLines={1} style={{fontSize:11,lineHeight:15,flexShrink:1,minWidth:0,color:c.foreground}}>{labels[0]}</Text>
            {labels.length>1 && <Text selectable={false} style={{fontSize:10,lineHeight:15,color:c.foregroundMuted}}>+{labels.length-1}</Text>}
          </View>}
        </View>}
      </View>

    </Pressable>
    {subtasks && <Pressable theme={view.theme} accessibilityRole="button" accessibilityLabel={t('{0} subtasks', subtasks.count)} accessibilityState={{ expanded: subtasks.open }} onPress={subtasks.toggle} style={{ minHeight: touchMenu(view) ? 44 : 24, paddingHorizontal: 6, borderRadius: 6, flexDirection: 'row', alignItems: 'center', gap: 3 }}><Glyph name="subtask" size={12} color={subtasks.alert ? c.statusWarning : c.foregroundMuted} /><Text selectable={false} style={{ color: subtasks.alert ? c.statusWarning : c.foregroundMuted, fontSize: 12 }}>{subtasks.count}</Text></Pressable>}
    {moving && <Pressable theme={view.theme} accessibilityRole="button" accessibilityLabel={`Move ${agent.title ?? t('Untitled conversation')}`} onPress={() => select(reference.id)} style={{ padding: 8, minWidth: 44, minHeight: 44, justifyContent: 'center', alignItems: 'center' }}><Glyph name="move" color={c.foregroundMuted} /></Pressable>}
  </View>}</ConversationActions>;
}, (prev: ConversationRowProps, next: ConversationRowProps) =>
  prev.selected === next.selected &&
  prev.selectedState === next.selectedState &&
  prev.reference.key === next.reference.key &&
  prev.ownerHost === next.ownerHost &&
  prev.moving === next.moving &&
  prev.detailed === next.detailed &&
  prev.nested === next.nested &&
  prev.serverLabel === next.serverLabel &&
  prev.loadingEffect === next.loadingEffect &&
  prev.loadingColor === next.loadingColor &&
  prev.view.theme === next.view.theme &&
  prev.view.layout.compact === next.view.layout.compact &&
  prev.view.layout.platform === next.view.layout.platform &&
  prev.subtasks?.count === next.subtasks?.count &&
  prev.subtasks?.open === next.subtasks?.open &&
  prev.subtasks?.alert === next.subtasks?.alert
);

export function SidebarWithTabs(props: PluginSidebarViewProps) {
  useAppLanguage();
  const coarse = useSyncExternalStore(watchPointer, hasCoarsePointer, hasCoarsePointer);
  const view = coarse && !props.layout.compact ? { ...props, layout:{...props.layout, compact:true} } : props;
  const settings = useSettings(sidebarLayout);
  return <LayoutContext.Provider value={settings.status === 'ready' ? settings.values : defaults}>
    <ViewStateProvider><SteadyProvider><SidebarTabsView view={view}>{(scope, controls) =>
      <FolderSidebar key={scope?.tab.id || 'all'} {...view} layoutSettings={settings} tabScope={scope} tabControls={controls} />
    }</SidebarTabsView></SteadyProvider></ViewStateProvider>
  </LayoutContext.Provider>;
}
export function FolderSidebar(view: PluginSidebarViewProps & {layoutSettings:ReturnType<typeof useSettings<typeof sidebarLayout.schema>>; tabScope?: SidebarTabScope; tabControls?:SidebarTabControls}) {
  const { tabScope } = view;
  const originalSettings = useSettings(organization);
  const settings = tabScope ? { ...originalSettings, status: 'ready' as const, values: tabScope.tab.organization, revision: tabScope.revision, saving:tabScope.saving, saveError:tabScope.error, save:tabScope.saveOrganization } : originalSettings;
  const preferences = useSettings(displayPreferences);
  const [optionsAnchor, setOptionsAnchor] = useState<DropdownAnchor | null>(null);
  const showOptions = optionsAnchor !== null;
  const optionsButton = useRef<View>(null);
  const viewButton = useRef<View>(null);
  const [viewAnchor,setViewAnchor] = useState<DropdownAnchor | null>(null);
  const touchLayout = touchMenu(view);
  useEffect(() => { if (!touchLayout) setViewAnchor(null); }, [touchLayout]);
  const setShowOptions = (open: boolean | ((value: boolean) => boolean)) => {
    const next = typeof open === 'function' ? open(showOptions) : open;
    if (!next) setOptionsAnchor(null);
    else optionsButton.current?.measureInWindow((x, y, width, height) => setOptionsAnchor({ right: x + width, top: y + height + 4 }));
  };
  const options = preferences.status === 'ready' ? preferences.values : { loadingColor: '#4F86F7', loadingEffect: 'spinner' as const, showBackground: true, sortBy: 'activity' as const, sortDirection: 'desc' as const, filter: 'all' as const, grouping: 'project' as const, showServer: false, showTabs: false, tabStyle: 'full' as const, showCounts: true, showTimeGroups: false, multilineTitles: false };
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
  const viewApi = useViewState();
  const {layoutSettings} = view;
  const layout = layoutSettings.status === 'ready' ? layoutSettings.values : defaults;
  const [showLayout, setShowLayout] = useState(false);
  const requested = viewApi?.mode ?? 'organize';
  const mode = (requested === 'status' && !layout.showStatus) || (requested === 'relations' && !layout.showRelations) ? 'organize' : requested;
  const organizing = mode === 'organize';
  const pinSettings = useSettings(pinnedConversations);
  const pinnedItems = pinSettings.status === 'ready' ? pinSettings.values.items : EMPTY_PINNED;
  const pinnedKeys = useMemoRef(() => new Set(pinnedItems.map(item => pinKey(item.hostId, item.agentId))), [pinnedItems]);
  const pinSettingsRef = useRef(pinSettings); pinSettingsRef.current = pinSettings;
  const pinnedItemsRef = useRef(pinnedItems); pinnedItemsRef.current = pinnedItems;
  const pins = useMemoRef<Pins>(() => ({
    keys: pinnedKeys,
    isPinned: ref => pinnedKeys.has(pinKey(ref.hostId, ref.id)),
    toggle: async ref => {
      const currentPins = pinSettingsRef.current;
      if (currentPins.status !== 'ready') return false;
      const key = pinKey(ref.hostId, ref.id);
      const items = pinnedKeys.has(key) ? pinnedItemsRef.current.filter(item => pinKey(item.hostId, item.agentId) !== key) : [{ hostId: ref.hostId, agentId: ref.id }, ...pinnedItemsRef.current];
      return currentPins.save({ items }, currentPins.revision);
    },
  }), [pinnedKeys]);
  // A short sidebar (a small window, or many header and footer items) gets denser rows so conversations stay in view.
  const [listHeight, setListHeight] = useState(0);
  const short = listHeight > 0 && listHeight < 560;
  // Paseo docks a 240-point sidebar in a portrait small tablet; one line there shows only a few words of a title.
  const [listWidth, setListWidth] = useState(0);
  const narrow = listWidth > 0 && listWidth < 280;
  const [freshFolderId, setFreshFolderId] = useState<string | undefined>();
  const [moveSelection, setMoveSelection] = useState<DragConversation | 'choosing' | null>(null);
  const selected = moveSelection === 'choosing' ? null : moveSelection;
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const [folderSaving, setFolderSaving] = useState(false);
  const [folderError, setFolderError] = useState<string | null>(null);
  const [sortHint, setSortHint] = useState(false);
  useEffect(() => { if (!sortHint) return; const timer = setTimeout(() => setSortHint(false), 8000); return () => clearTimeout(timer); }, [sortHint]);
  const folderRevision = useRef<{ hostId: string; viewHost: string; revision: string } | null>(null);
  const folderButton = useRef<View>(null);
  const folderInput = useRef<TextInput>(null);
  const wasEditing = useRef(false);
  useEffect(() => {
    if (wasEditing.current && !editing && view.layout.platform === 'web') folderButton.current?.focus();
    wasEditing.current = editing;
  }, [editing, view.layout.platform]);
  const [renaming, setRenaming] = useState<string | null>(null);
  const [menu, setMenu] = useState<string | null>(null);
  const [picker, setPicker] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const readTranscriptSearch = useRpc(transcriptSearch);
  const [fullTextSearch, setFullTextSearch] = useState(false);
  useEffect(() => { let active = true; void readTranscriptSearch({}).then(result => { if (active) setFullTextSearch(result.enabled === true); }).catch(() => {}); return () => { active = false; }; }, [readTranscriptSearch]);
  const searchInput = useRef<TextInput>(null);
  const [searchFocused, setSearchFocused] = useState(false);
  const [projectFilter, setProjectFilter] = useState<string[]>([]);
  const [selectedLabels, setLabelFilter] = useState<string[]>([]);
  const projects = useWorkspaces(PROJECTS_QUERY);
  const workspaceRefs = useWorkspaces({});
  const labels = useWorkspaces(LABELS_QUERY);
  // A removed last assignment must not leave an invisible filter hiding the entire list.
  const labelFilter = useMemoRef(() => selectedLabels.filter(key => labels.some(label => label.key === key)), [selectedLabels, labels]);
  useEffect(() => {
    if (labelFilter.length !== selectedLabels.length) setLabelFilter(labelFilter);
  }, [labelFilter, selectedLabels]);
  const background = useWorkspaces(BACKGROUND_QUERY);
  const workspaceKeys = useMemoRef(() => {
    if (!projectFilter.length && !labelFilter.length && options.showBackground !== false) return undefined;
    const blockedBackground = new Set(options.showBackground === false ? background.map(workspace => workspace.key) : []);
    const allowedProjects = new Set(projects.filter(project => projectFilter.includes(project.key)).flatMap(project => project.items.map(workspace => workspace.key)));
    const allowedLabels = new Set(labels.filter(label => labelFilter.includes(label.key)).flatMap(label => label.items.map(workspace => workspace.key)));
    return workspaceRefs.map(workspace => workspace.key).filter(key => !blockedBackground.has(key) && (!projectFilter.length || allowedProjects.has(key)) && (!labelFilter.length || allowedLabels.has(key)));
  }, [projectFilter, labelFilter, options.showBackground, background, projects, labels, workspaceRefs]);
  const agentCollector = useMemoRef(() => createAgentIndexCollector(), []);
  const rawAgentGroups = useAgents(agentCollector.query);
  const liveIndex = useMemoRef(() => agentCollector.read(rawAgentGroups), [agentCollector, rawAgentGroups]);
  const activeAgentKey = view.active.agent?.key;
  const previousIndex = useRef(liveIndex);
  const [confirmed, setConfirmed] = useState<string | undefined>(undefined);
  const initializing = activeAgentKey && liveIndex.byKey.get(activeAgentKey)?.status === 'initializing' ? activeAgentKey : undefined;
  const agentIndex = useMemoRef(() => stabilizeOpeningChat(liveIndex,previousIndex.current,
    confirmed === initializing ? undefined : initializing), [liveIndex,initializing,confirmed]);
  useEffect(() => { previousIndex.current = agentIndex; }, [agentIndex]);
  useEffect(() => {
    if (!initializing) { setConfirmed(undefined); return; }
    const timer = setTimeout(() => setConfirmed(initializing), 160);
    return () => clearTimeout(timer);
  }, [initializing]);
  const steadyAgentIndex = useSteadyList(useMemoRef(() => [agentIndex], [agentIndex]))[0];
  const allAgents = agentIndex.nonBackgroundRefs as readonly AgentRef[];
  const tabMembers = tabScope?.tab.members;
  // Subtasks nest under a parent that is itself listed; children of hidden parents stay top-level.
  const parents = useMemoRef(() => {
    const allowed = tabMembers ? new Set(tabMembers.map(member => `${member.hostId}:${member.agentId}`)) : null;
    return new Set(agentIndex.nonBackground.filter(agent => !allowed || allowed.has(agent.memberKey)).map(agent => agent.key));
  }, [agentIndex, tabMembers]);
  const subtaskMap = steadyAgentIndex.subtasksByParent as ReadonlyMap<string, readonly AgentRef[]>;
  const alertedParents = agentIndex.alertedParents;
  const hostCounts = useMemoRef(() => queryHostCounts(agentIndex, tabMembers), [agentIndex, tabMembers]);
  const projectsByKey = useMemoRef(() => new Map<string, ProjectGroupEntry>(projects.map(project => [project.key, project])), [projects]);
  const rowOrders = settings.status === 'ready' ? settings.values.rowOrders : undefined;
  const conversationOptions = useMemoRef<ConversationOptions>(() => ({
    rowOrders, parents, pinned: pinnedKeys, ...(tabMembers ? { members: tabMembers } : {}), ...defaultConversationOptions, ...options, search, workspaceKeys, freshFolderId,
  }), [rowOrders, parents, pinnedKeys, tabMembers, options.loadingColor, options.loadingEffect, options.showBackground, options.sortBy, options.sortDirection, options.filter, options.grouping, options.showServer, options.showTabs, options.tabStyle, options.showCounts, options.showTimeGroups, options.multilineTitles, search, workspaceKeys, freshFolderId]);
  // Long first-prompt titles read better on two lines where there is room; each device can choose.
  const titleLines = viewApi?.titleLines ?? (options.multilineTitles || narrow && !short ? 2 : touchMenu(view) || short ? 1 : 2);
  const detailed = titleLines === 2;
  const setTitleLines = (lines: number) => { if (viewApi) viewApi.setTitleLines(lines); else void option({ multilineTitles: lines === 2 }); };
  const nesting = !search.trim() && conversationOptions.filter === 'all';
  const subtasksOf = (key: string) => nesting ? subtaskMap.get(key) : undefined;
  const c = view.theme.colors;
  const rawHosts = useHosts();
  const serverBar = useServerTabs(view,rawHosts,options,option,hostCounts);
  const { hosts } = serverBar;
  const tabRadius = Math.round(layout.cornerRadius * 0.7);
  const tabPadding = listWidth > 0 && listWidth < 360 && hosts.length >= 3 ? 4 : 8;
  const targetHost = pickedHost && hosts.some(h => h.serverId === pickedHost) ? pickedHost : ownerHost;
  const onlyHost = targetHost;
  const manualGrouping = organizing && options.grouping === 'manual';
  // Manual folders keep the original default: only Unfiled starts open. The state is remembered per device.
  const folderKey = (id: string) => `folder:${targetHost}:${id}`;
  const isExpanded = (id: string) => viewApi ? viewApi.isOpen(folderKey(id), id === 'ungrouped') : id === 'ungrouped';
  const expand = (id: string) => viewApi?.setOpen(folderKey(id), true);
  const agentsQuery = useMemoRef(() => manualGrouping ? { hosts: onlyHost ? [onlyHost] : [], where: (agent: any) => matchesConversation(agent, conversationOptions), orderBy: conversationOrder(conversationOptions) } : NO_AGENTS_QUERY, [manualGrouping, onlyHost, conversationOptions]);
  const agents = useSteadyList(useAgents(agentsQuery));
  const flatSearch = touchLayout && organizing && !!search.trim() && !editing && moveSelection === null;
  const filteredAgentsRaw = useMemoRef(() => manualGrouping || flatSearch ? queryFilteredManualAgents(agentIndex, conversationOptions) as readonly AgentRef[] : EMPTY_AGENT_REFS, [manualGrouping, flatSearch, agentIndex, conversationOptions]);
  const filteredAgents = useSteadyList(filteredAgentsRaw);
  const visible = agents;
  const settingsValues = settings.status === 'ready' ? settings.values : null;
  const extraHostsMap = extraSettings.status === 'ready' ? extraSettings.values.hosts : null;
  const rawHostState = (hostId: string) => hostId === ownerHost ? settingsValues : extraHostsMap ? extraHostsMap[hostId] ?? { mode: 'folders' as const, groups: [], ungroupedOrder: [] } : null;
  const savedAssignments = settingsValues?.assignments ?? [];
  const assignments = useMemoRef(() => (settingsValues?.assignments ?? []).filter(assignment => assignment.groupId === null || rawHostState(assignment.folderHostId)?.groups.some(group => group.id === assignment.groupId)), [settingsValues, settingsValues?.assignments, settingsValues?.groups, extraHostsMap, ownerHost]);
  const projectWorkspaceList = useMemoRef(() => projects.map(project => ({ key: project.key, workspaceKeys: project.items.map(workspace => workspace.key) })), [projects]);
  const flatNativeAgents = agentIndex.all;
  const hostStateMap = useMemoRef(() => {
    const map = new Map<string, ReturnType<typeof applyAssignments> | null>();
    const ids = new Set<string>([...hosts.map(h => h.serverId), ...(ownerHost ? [ownerHost] : []), ...(targetHost ? [targetHost] : [])]);
    for (const hostId of ids) {
      const raw = rawHostState(hostId);
      map.set(hostId, raw ? applyAssignments(raw, hostId, assignments) : null);
    }
    return map;
  }, [hosts, ownerHost, targetHost, settingsValues, settingsValues?.groups, settingsValues?.ungroupedOrder, extraHostsMap, assignments]);
  const presentationStateMap = useMemoRef(() => {
    const map = new Map<string, ReturnType<typeof withProjectMembers> | null>();
    for (const [hostId, raw] of hostStateMap) {
      map.set(hostId, raw ? withProjectMembers(raw, hostId, projectWorkspaceList, flatNativeAgents, assignments) : null);
    }
    return map;
  }, [hostStateMap, projectWorkspaceList, flatNativeAgents, assignments]);
  const hostState = (hostId: string) => hostStateMap.get(hostId) ?? (() => { const raw = rawHostState(hostId); return raw ? applyAssignments(raw, hostId, assignments) : null; })();
  const presentationHostState = (hostId: string) => presentationStateMap.get(hostId) ?? (() => { const raw = hostState(hostId); return raw ? withProjectMembers(raw, hostId, projectWorkspaceList, flatNativeAgents, assignments) : null; })();
  const foldersForHost = useMemoRef(() => (hostId: string) => presentationStateMap.get(hostId)?.groups ?? presentationHostState(hostId)?.groups ?? [], [presentationStateMap]);
  const unfiledOrderForHost = useMemoRef(() => (hostId: string) => hostStateMap.get(hostId)?.ungroupedOrder ?? [], [hostStateMap]);
  const assigned = useMemoRef(() => new Set(hosts.flatMap(host => (presentationStateMap.get(host.serverId)?.groups ?? []).flatMap(group => group.agentIds.map(id => { const ref = memberRef(host.serverId, id); return `${ref.hostId}:${ref.agentId}`; })))), [hosts, presentationStateMap]);
  const visibleHosts = useMemoRef(() => pickedHost ? hosts.filter(host => host.serverId === pickedHost) : hosts, [hosts, pickedHost]);
  // Match the visible folder's server, including chats placed there from another host.
  // Read from the index, not mounted rows: a folded project must still be searchable.
  const searchRows = useMemoRef(() => {
    if (!flatSearch) return null;
    const host = manualGrouping ? targetHost : pickedHost;
    if (!host) return filteredAgents;
    const included = new Set(foldersForHost(host).flatMap(group => group.agentIds.map(id => {
      const ref = memberRef(host, id);
      return ref.hostId + ':' + ref.agentId;
    })));
    return filteredAgents.filter(ref => {
      const key = ref.hostId + ':' + ref.id;
      return included.has(key) || (ref.hostId === host && !assigned.has(key));
    });
  }, [flatSearch, manualGrouping, targetHost, pickedHost, filteredAgents, assigned, foldersForHost]);
  const getPickerTreeRef = useRef<() => ReturnType<typeof currentPickerTree>>(() => []);
  getPickerTreeRef.current = () => {
    const filteredKeys = manualGrouping ? new Set(filteredAgents.map(agent => agent.key)) : agentIndex.nonBackgroundKeySet;
    const allowedWs = workspaceKeys ? new Set(workspaceKeys) : null;
    const memberSet = conversationOptions.members ? new Set(conversationOptions.members.map(member => `${member.hostId}:${member.agentId}`)) : null;
    return currentPickerTree({
      mode: options.grouping,
      hosts: visibleHosts,
      targetHost: targetHost!,
      groupsForHost: foldersForHost,
      projects: projects.filter(project => (!allowedWs || project.items.some(workspace => allowedWs.has(workspace.key))) && (!memberSet || project.items.some(workspace => (agentIndex.byWorkspace.get(workspace.key) ?? []).some(agent => memberSet.has(agent.memberKey))))).flatMap(project => project.items[0] ? [{ key: project.key, title: project.title || 'Project', hostId: project.items[0].hostId, workspaceKeys: project.items.map(workspace => workspace.key) }] : []),
      agents: flatNativeAgents.filter(ref => filteredKeys.has(ref.key) && (!allowedWs || allowedWs.has(ref.workspace.key)) && (!memberSet || memberSet.has(ref.memberKey))),
    });
  };
  const getPickerTree = useMemoRef(() => () => getPickerTreeRef.current(), []);
  const button = (label: string, press: () => void) => <Pressable theme={view.theme} accessibilityRole="button" accessibilityLabel={label} onPress={press} style={({ pressed }) => ({ minHeight: view.layout.compact ? 44 : 36, minWidth: (label === '＋' || label === '⋮') ? (view.layout.compact ? 44 : 36) : undefined, paddingHorizontal: 8, paddingVertical: 6, justifyContent: 'center', flexDirection: 'row', alignItems: 'center', gap: 5, borderRadius: 6, backgroundColor: pressed ? c.surface2 : c.surface1, flexShrink: 0 })}>{(label === 'New folder' || label === '＋') ? <Glyph name="plus" color={c.foregroundMuted} /> : label === '⋮' ? <Glyph name="menu" color={c.foregroundMuted} /> : label === 'View options' ? <Glyph name="settings" color={c.foregroundMuted} /> : null}{label !== '＋' && label !== '⋮' && <Text style={{ color: c.foregroundMuted, fontSize: 12, lineHeight: 16 }}>{t(label)}</Text>}</Pressable>;
  if (!ownerHost) return <View style={{ padding: 12, flexDirection: 'row', alignItems: 'center', gap: 8 }}>{!contextError && <ActivityIndicator size="small" color={c.foregroundMuted} />}<Text style={{ color: contextError ? c.statusDanger : c.foregroundMuted }}>{contextError || t('Loading…')}</Text></View>;
  if (targetHost !== ownerHost && extraSettings.status !== 'ready') return <Text style={{ color: c.foregroundMuted, padding: 12 }}>{extraSettings.status === 'loading' ? t('Loading folders…') : extraSettings.error}</Text>;
  if (settings.status !== 'ready') return <View style={{ padding: 12 }}><Text style={{ color: c.foregroundMuted }}>{settings.status === 'loading' ? t('Loading folders…') : settings.error}</Text></View>;
  const state = hostState(targetHost!) ?? settings.values;
  const branchOrders = Object.fromEntries(hosts.map(host => [host.serverId, rawHostState(host.serverId)?.branchOrder ?? []]));
  const displayedState = presentationHostState(targetHost!) ?? state;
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
      const native = projects.filter(p => p.items[0]?.hostId === source.hostId && !current.groups.some(g => g.projectKey === p.key && !g.nativePosition)).sort(projectOrder).map(p => ({key:'project:' + p.key}));
      const roots = current.groups.filter(g => !g.parentId && !g.nativePosition && (!g.topLevel || options.grouping === 'project')).map(group => ({key:identity(group), leading:group.leading}));
      const ids = projectSlots([...native, ...roots], current.branchOrder ?? []).map(entry => entry.key);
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
      if (ok && destination.parentId) expand(destination.parentId!);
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
    // Old clients without a row snapshot retain the original automatic-sort policy.
    const from = source.from;
    const automatic = !destination.list && options.sortBy !== 'manual';
    if (automatic && from && from.hostId === destination.hostId && from.groupId === destination.groupId && from.projectKey === destination.projectKey) {
      setSortHint(true); return false;
    }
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
      const nextAssignments = sameList ? savedAssignments : [...savedAssignments.filter(item => item.hostId !== source.hostId || item.agentId !== source.agentId), { hostId: source.hostId, agentId: source.agentId, folderHostId: destination.hostId, groupId, ...(!destination.list && !automatic && destination.beforeId ? { beforeId: destination.beforeId, beforeHostId: destination.beforeHostId ?? destination.hostId } : {}) }];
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
      if (automatic && destination.beforeId) setSortHint(true);
      expand(groupId ?? 'ungrouped');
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
      if (saved) expand(destination.groupId!);
      return saved;
    } finally { pending.current = false; }
  }
  function selection(reference: AgentRef) {
    const selected = activeAgentKey === reference.key;
    return {selected, selectedState: selected ? agentIndex.byKey.get(reference.key)?.state : undefined};
  }
  function conversationRow(reference: AgentRef, groupId: string | null, folderHostId = reference.hostId, project?: {key:string;title:string}, list?: RowList) {
    const kids = subtasksOf(reference.key);
    if (kids?.length) return <SubtaskGroup key={reference.key} parentKey={reference.key} kids={kids} alert={alertedParents.has(reference.key)} row={chip => parentRow(reference, groupId, folderHostId, project, chip, list)} child={child => <ConversationRow key={child.key} nested loadingColor={options.loadingColor} loadingEffect={options.loadingEffect} reference={child} view={view} {...selection(child)} ownerHost={ownerHost} moving={false} select={() => {}} />} />;
    return parentRow(reference, groupId, folderHostId, project, undefined, list);
  }
  function parentRow(reference: AgentRef, groupId: string | null, folderHostId: string, project?: {key:string;title:string}, subtasks?: SubtaskChip, list?: RowList) {
    return <ConversationDropTarget key={reference.key} destination={{ hostId: folderHostId, groupId, list, beforeId: reference.id, beforeHostId: reference.hostId, ...(project ? {projectKey:project.key,projectTitle:project.title} : {}) }} view={view}>
      <DragConversationRow source={{ hostId: reference.hostId, agentId: reference.id, from: { hostId: folderHostId, groupId, ...(project ? { projectKey: project.key } : {}) } }}><ConversationRow drag={{ hostId: reference.hostId, agentId: reference.id }} loadingColor={options.loadingColor} loadingEffect={options.loadingEffect} reference={reference} view={view} {...selection(reference)} ownerHost={ownerHost} moving={options.grouping === 'manual' && moveSelection !== null} select={id => setMoveSelection({hostId:reference.hostId,agentId:id})} detailed={detailed} subtasks={subtasks} serverLabel={hosts.length > 1 && (groupId !== null || options.showServer) ? hosts.find(host => host.serverId === reference.hostId)?.label || 'Disconnected server' : undefined} /></DragConversationRow>
    </ConversationDropTarget>;
  }
  async function createHostFolder(hostId: string, name: string) {
    const current = rawHostState(hostId);
    if (!current || pending.current) return false;
    const id = newFolderId();
    setFreshFolderId(id);
    const saved = await saveFolderEdit(hostId, insertFolder(current, { id, name, agentIds: [], leading: true }));
    if (saved) viewApi?.setOpen(`host:${hostId}`, true);
    else setFreshFolderId(undefined);
    return saved;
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
  function toggle(id: string) { viewApi?.setOpen(folderKey(id), !isExpanded(id)); }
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
      const id = renaming ?? newFolderId();
      const next = renaming
        ? { ...current, groups: current.groups.map(g => g.id === id ? { ...g, name } : g) }
        : insertFolder(current, { id, name, agentIds: [], ...(parentId ? { parentId } : options.grouping !== 'manual' ? { topLevel: true, leading: true } : {}) });
      if (!renaming) setFreshFolderId(id);
      if (await saveFolderEdit(edit.hostId, next)) {
        if (!renaming && parentId) viewApi?.setOpen(`folder:${edit.hostId}:${parentId}`, true);
        setDraft(''); setEditing(false); setRenaming(null);
      } else {
        if (!renaming) setFreshFolderId(undefined);
        setFolderError('Could not save. Please try again.');
      }
    } catch { setFolderError('Could not save. Check the server connection and try again.'); }
    finally { setFolderSaving(false); }
  }
  // Hiding background helpers is the intended default here, so it does not count as an active filter.
  const filtersActive = conversationOptions.filter !== 'all' || projectFilter.length > 0 || labelFilter.length > 0 || pickedHost !== null;
  const multiHost = hosts.length > 1;
  const groupingNames = { manual: t('Custom folders'), server: t('Server'), project: t('Project'), 'server-project': t('Server / Project') };
  const sortNames = { activity: t('Last activity'), created: t('Creation time'), title: t('Title'), manual: t('Custom order') };
  const viewMenu: DropdownItem[] = [
    ...(filtersActive ? [{ id: 'clear', icon: 'close' as const, label: t('Clear filters'), onSelect: () => { setProjectFilter([]); setLabelFilter([]); setPickedHost(null); void option({ filter: 'all' }); setShowOptions(false); } }] : []),
    { id: 'grouping', icon: 'folder', label: t('Group by'), value: groupingNames[options.grouping], items: (Object.keys(groupingNames) as Array<keyof typeof groupingNames>).map(grouping => ({ id: grouping, icon: ({ manual: 'folder', server: 'server', project: 'project', 'server-project': 'globe' } as const)[grouping], label: groupingNames[grouping], checked: options.grouping === grouping, onSelect: () => { void option({ grouping }).then(ok => { if (ok) viewApi?.setMode('organize'); }); setMoveSelection(null); } })) },
    { id: 'sort', icon: 'sort', label: t('Sort by'), value: sortNames[conversationOptions.sortBy], items: [
      ...(['activity','created','title','manual'] as const).map(sortBy => ({ id: sortBy, icon: ({ activity: 'clock', created: 'plus', title: 'title', manual: 'move' } as const)[sortBy], label: sortNames[sortBy], checked: conversationOptions.sortBy === sortBy, onSelect: () => { void option({ sortBy }); } })),
      { id: 'asc', label: t('Ascending'), separatorBefore: true, checked: conversationOptions.sortDirection === 'asc', disabled: conversationOptions.sortBy === 'manual', onSelect: () => { void option({ sortDirection: 'asc' }); } },
      { id: 'desc', label: t('Descending'), checked: conversationOptions.sortDirection === 'desc', disabled: conversationOptions.sortBy === 'manual', onSelect: () => { void option({ sortDirection: 'desc' }); } },
    ] },
    { id: 'filter', icon: 'filter', label: t('Status'), value: ({ all: t('All'), running: t('Running'), attention: t('Needs attention'), errors: t('Errors') })[conversationOptions.filter], items: (['all','running','attention','errors'] as const).map(filter => ({ id: filter, icon: ({ all: 'project', running: 'clock', attention: 'alert', errors: 'alert' } as const)[filter], label: ({ all: t('All conversations'), running: t('Running'), attention: t('Needs attention'), errors: t('Errors') })[filter], checked: conversationOptions.filter === filter, onSelect: () => { void option({ filter }); } })) },
    { id: 'titles', icon: 'title', label: t('Titles'), value: detailed ? t('Two lines') : t('Single line'), items: [{ id: 'single', label: t('Single line'), checked: !detailed, onSelect: () => setTitleLines(1) }, { id: 'multiline', label: t('Two lines'), checked: detailed, onSelect: () => setTitleLines(2) }] },
    { id: 'display', icon: 'settings', label: t('Display'), items: [
      ...(multiHost ? [{ id: 'labels', label: t('Server labels'), checked: options.showServer, onSelect: () => { void option({ showServer: !options.showServer }); } },
      { id: 'tabs', label: t('Server tabs'), checked: options.showTabs, onSelect: () => { void option({ showTabs: !options.showTabs }); setPickedHost(null); } }] : []),
      { id: 'time-groups', label: t('Time headings'), checked: !!options.showTimeGroups, onSelect: () => { void option({ showTimeGroups: !options.showTimeGroups }); } },
      { id: 'counts', label: t('Conversation counts'), checked: options.showCounts, onSelect: () => { void option({ showCounts: !options.showCounts }); } },
      { id: 'loading-color', label: t('Loading color'), height: view.layout.compact ? 74 : 62, separatorBefore: true, content: <View style={{ gap: 6, paddingVertical: 6 }}>
        <Text style={{ color: c.foregroundMuted, fontSize: 11 }}>{t('Loading color')}</Text>
        <View style={{ flexDirection: 'row', gap: 4 }}>{[{ name: 'Blue', value: '#4F86F7' }, { name: 'Purple', value: '#A78BFA' }, { name: 'Cyan', value: '#22B8CF' }, { name: 'Orange', value: '#F59E42' }, { name: 'Pink', value: '#EC70AC' }].map(color => <Pressable key={color.value} theme={view.theme} accessibilityRole="button" accessibilityLabel={`Loading color: ${color.name}`} accessibilityState={{ selected: (options.loadingColor || '#4F86F7') === color.value, disabled: savingPreferences }} disabled={savingPreferences || preferences.status !== 'ready'} onPress={() => { void option({ loadingColor: color.value }); }} style={{ width: view.layout.compact ? 44 : 32, height: view.layout.compact ? 44 : 32, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: (options.loadingColor || '#4F86F7') === color.value ? c.foregroundMuted : 'transparent' }}><View style={{ width: 14, height: 14, borderRadius: 7, backgroundColor: color.value }} /></Pressable>)}</View>
      </View> },
      ...loadingEffects.map((effect, index) => ({ id: `loading-${effect.id}`, label: t('Loading · {0}', t(effect.label)), separatorBefore: index === 0, preview: <LoadingMark effect={effect.id} color={options.loadingColor} />, checked: (options.loadingEffect || 'spinner') === effect.id, keepOpen: true, onSelect: () => { void option({ loadingEffect: effect.id }); } })),
    ] },
    ...(multiHost ? [{ id: 'hosts', icon: 'server' as const, label: t('Host'), separatorBefore: true, value: hosts.find(host => host.serverId === (manualGrouping ? targetHost : pickedHost))?.label || t('All hosts'), items: [...(!manualGrouping ? [{ id: 'all', label: t('All hosts'), checked: pickedHost === null, onSelect: () => setPickedHost(null) }] : []), ...hosts.map(host => ({ id: host.serverId, label: host.label, checked: pickedHost === host.serverId, onSelect: () => setPickedHost(host.serverId) }))] }] : []),
    { id: 'projects', icon: 'project', label: t('Project'), separatorBefore: !multiHost, value: projectFilter.length ? t('{0} selected', projectFilter.length) : undefined, items: [
      { id: 'all-projects', label: t('All projects'), checked: !projectFilter.length, onSelect: () => setProjectFilter([]) },
      ...projects.map(project => ({ id: project.key, icon: 'project' as const, label: project.title || t('Project'), checked: projectFilter.includes(project.key), keepOpen: true, onSelect: () => setProjectFilter(previous => previous.includes(project.key) ? previous.filter(key => key !== project.key) : [...previous, project.key]) })),
    ] },
    { id: 'labels', icon: 'tag', label: t('Labels'), value: labelFilter.length ? t('{0} selected', labelFilter.length) : undefined, items: [
      { id: 'all-labels', label: t('All labels'), checked: !labelFilter.length, onSelect: () => setLabelFilter([]) },
      ...labels.map(label => ({ id: label.key, icon: 'tag' as const, label: label.title || label.key, checked: labelFilter.includes(label.key), keepOpen: true, onSelect: () => setLabelFilter(previous => previous.includes(label.key) ? previous.filter(key => key !== label.key) : [...previous, label.key]) })),
    ] },
    { id: 'background', label: t('Show background workspaces'), separatorBefore: true, checked: options.showBackground !== false, onSelect: () => { void option({ showBackground: options.showBackground === false }); } },
    ...(view.tabControls ? [{id:'custom-tabs',icon:'tabs' as const,label:t('Custom tabs'),value:view.tabControls.enabled?t('On'):t('Off'),items:view.tabControls.items}] : []),
    ...(multiHost ? [{ id: 'tabs', icon: 'tabs' as const, label: t('Server tabs'), value: options.showTabs ? ({ full: t('Name'), compact: t('Initial'), number: t('Count') })[options.tabStyle] : t('Hidden'), items: [
      { id: 'tabs-visible', label: t('Show server tabs'), checked: options.showTabs, onSelect: () => { void option({ showTabs: !options.showTabs }); } },
      ...(['full','compact','number'] as const).map(tabStyle => ({ id: tabStyle, label: ({ full: t('Name'), compact: t('Initial'), number: t('Count') })[tabStyle], checked: options.showTabs && options.tabStyle === tabStyle, onSelect: () => { void option({ tabStyle, showTabs: true }); } })),
    ] }] : []),
    ...(manualGrouping ? [{ id: 'organize', label: t('Organize conversations…'), separatorBefore: true, onSelect: () => { setMoveSelection('choosing'); setShowOptions(false); } }] : []),
  ];
  function changeMode(next: 'organize' | 'status' | 'relations') {
    if (mode === next || folderSaving || editing) return;
    viewApi?.setMode(next); setMoveSelection(null); setMenu(null); setPicker(null);
  }
  const sectionSettings: MenuAction = {id:'settings',icon:'settings',separatorBefore:true,label:t('Sidebar settings'),
    disabled:layoutSettings.status!=='ready',onSelect:()=>setShowLayout(true)};
  const progressActions: MenuAction[] = [];
  if (layout.showStatus) progressActions.push({id:'status',icon:'Activity',label:t('Open status view'),
    disabled:editing || folderSaving, onSelect:()=>changeMode('status')});
  progressActions.push(sectionSettings);
  const collapseLabel = t(viewApi?.collapsed ? 'Restore expansion' : 'Collapse all');
  const collapseIcon = viewApi?.collapsed ? 'expand' : 'collapse';
  function toggleBranches() {
    viewApi?.toggleCollapseAll(manualGrouping ? [...state.groups.map(group => group.id), 'ungrouped'].map(folderKey) : []);
    setMenu(null); setPicker(null);
  }
  const modeIcons = {organize:'folder',status:'Activity',relations:'Network'};
  const modeNames = {organize:'Organize',status:'Status',relations:'Relations'};
  const folderDialogOpen = editing && !renaming && !parentId;
  const folderEditorOpen = editing && !folderDialogOpen;
  function viewItems(): DropdownItem[] {
    const modes: (keyof typeof modeNames)[] = ['organize'];
    if (layout.showStatus) modes.push('status');
    if (layout.showRelations) modes.push('relations');
    return [
      ...modes.map(next => ({id:next,label:t(modeNames[next]),icon:modeIcons[next],checked:mode===next,
        disabled:editing || folderSaving,onSelect:()=>{setViewAnchor(null);changeMode(next);}})),
      ...(!flatSearch ? [{id:'collapse',label:collapseLabel,icon:collapseIcon,separatorBefore:true,onSelect:()=>{setViewAnchor(null);toggleBranches();}}] : []),
      {id:'settings',label:sectionSettings.label,icon:sectionSettings.icon,separatorBefore:flatSearch,disabled:sectionSettings.disabled,
        onSelect:()=>{setViewAnchor(null);sectionSettings.onSelect();}},
    ];
  }
  const iconButton = { width: touchLayout ? 44 : 28, height: touchLayout ? 44 : 28, borderRadius: 6, alignItems: 'center', justifyContent: 'center' } as const;
  return <PinsContext.Provider value={pins}><FolderDragProvider surface={c.surface1} radius={tabRadius} groups={hostId => rawHostState(hostId)?.groups ?? []} move={dropFolder}><ConversationDragProvider move={dropConversation}><TouchDragProvider enabled={touchLayout} view={view}>
    <View style={{paddingHorizontal:8,paddingTop:6,minWidth:0,gap:1}}>
    <FolderDropTarget hostId={targetHost!} root anyHost view={view}><View style={{ flexDirection: 'row', alignItems: 'center', gap: 2, minWidth: 0, marginBottom: 6 }}>
      <View style={{ flex: 1, minWidth: 0, height: touchLayout ? 44 : 30, flexDirection: 'row', alignItems: 'center', gap: 6, paddingLeft: 9, borderRadius: tabRadius, borderWidth: 1, borderColor: searchFocused ? c.accent : c.border, backgroundColor: c.surface0 }}>
        {!(touchLayout && narrow) && <Glyph name="search" size={13} color={c.foregroundMuted} />}
        <TextInput ref={searchInput} accessibilityLabel={t('Search conversations…')} value={search} onChangeText={setSearch} onFocus={() => setSearchFocused(true)} onBlur={() => setSearchFocused(false)} onKeyPress={event => { if (event.nativeEvent.key === 'Escape') setSearch(''); }} placeholder={touchLayout ? t('Search…') : tabScope ? `${tabScope.tab.name} · ${t('Search conversations…')}` : t('Search conversations…')} placeholderTextColor={c.foregroundMuted} autoCapitalize="none" autoCorrect={false} returnKeyType="search" style={{ flex: 1, minWidth: 0, height: '100%', paddingVertical: 0, color: c.foreground, fontSize: touchLayout ? (narrow && view.layout.platform !== 'web' ? 14 : 16) : 13, ...(view.layout.platform === 'web' ? { outlineStyle: 'none' as const } : {}) } as import('react-native').TextStyle} />
        {!!search && <Pressable theme={view.theme} accessibilityRole="button" accessibilityLabel={t('Clear search')} onPress={() => { setSearch(''); if (touchLayout) searchInput.current?.blur(); }} style={iconButton}><Glyph name="close" color={c.foregroundMuted} size={12} /></Pressable>}
      </View>
      {touchLayout ? <Pressable theme={view.theme} accessibilityRole="button" accessibilityLabel={t('Switch view')}
        accessibilityValue={{text:t(modeNames[mode])}} accessibilityState={{expanded:!!viewAnchor}} aria-haspopup="menu"
        focusRef={viewButton} onPress={()=>{
          searchInput.current?.blur();
          viewButton.current?.measureInWindow((x,y,w,h)=>setViewAnchor({right:x+w,top:y+h+4}));
        }}
        style={iconButton}>
        <View style={{flexDirection:'row',alignItems:'center',justifyContent:'center',gap:2,width:42,height:32,
          borderRadius:tabRadius,backgroundColor:viewAnchor?c.surface2:c.surface1}}>
          <Glyph name={modeIcons[mode]} size={17} color={c.foreground}/>
          <Glyph name="ChevronDown" size={12} color={c.foregroundMuted}/>
        </View>
      </Pressable> : <Pressable theme={view.theme} accessibilityRole="button" accessibilityLabel={collapseLabel}
        onPress={toggleBranches} style={iconButton}><Glyph name={collapseIcon} size={15} color={c.foregroundMuted}/></Pressable>}
      <Pressable theme={view.theme} accessibilityRole="button" accessibilityLabel={t('View options')} focusRef={optionsButton} accessibilityState={{ expanded: showOptions }} onPress={() => { if (touchLayout) searchInput.current?.blur(); setShowOptions(v => !v); }} style={iconButton}><Glyph name="filter" size={15} color={filtersActive ? c.accent : c.foregroundMuted} /></Pressable>
    </View></FolderDropTarget>
    {fullTextSearch && !!search.trim() && <Pressable theme={view.theme} accessibilityRole="button" accessibilityLabel={t('Search full transcripts for “{0}”', search.trim())} onPress={() => { openPaseoPath(transcriptSearchPath(ownerHost, search.trim())); view.dismiss(); }} style={{ minHeight: touchLayout ? 44 : 30, marginBottom: 4, paddingHorizontal: 10, flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 6 }}><Glyph name="search" size={13} color={c.accent} /><Text selectable={false} numberOfLines={1} style={{ flex: 1, minWidth: 0, color: c.accent, fontSize: touchLayout ? 14 : 13 }}>{t('Search full transcripts for “{0}”', search.trim())}</Text></Pressable>}
    {moveSelection !== null && button('Done', () => setMoveSelection(null))}
    <DropdownMenu anchor={optionsAnchor} close={() => setShowOptions(false)} view={view} busy={savingPreferences || view.tabControls?.saving || preferences.status !== 'ready'} error={preferenceError} items={viewMenu} />
    {touchLayout && viewAnchor && <DropdownMenu anchor={viewAnchor} view={view} close={()=>setViewAnchor(null)} items={viewItems()}/>}
    {!touchLayout && <ModeBar view={view} layout={layout} mode={mode} editing={editing} disabled={layoutSettings.status !== 'ready'}
      settings={() => setShowLayout(true)} change={changeMode} />}
    {showLayout && layoutSettings.status === 'ready' && <LayoutEditor view={view} initial={layout} revision={layoutSettings.revision}
      close={() => setShowLayout(false)} save={async (next, revision) => {
        if (!await layoutSettings.save(next, revision)) return false;
        if ((requested === 'status' && !next.showStatus) || (requested === 'relations' && !next.showRelations)) viewApi?.setMode('organize');
        return true;
      }} />}
    {layoutSettings.status === 'error' && <Text accessibilityRole="alert" style={{color:c.statusDanger}}>{layoutSettings.error}</Text>}
    {options.showTabs !== false && multiHost && <ScrollView horizontal showsHorizontalScrollIndicator={false} accessibilityLabel="Server tabs" contentContainerStyle={{ flexDirection: 'row', gap: 2, paddingHorizontal: 2 }} style={{ flexGrow: 0, minWidth: 0 }}>
      {hosts.length > 1 && !manualGrouping && <Pressable theme={view.theme} {...serverBar.events(null)} cornerRadius={tabRadius} accessibilityRole="tab" accessibilityLabel="All hosts" aria-selected={pickedHost === null} accessibilityState={{ selected: pickedHost === null }} onPress={() => setPickedHost(null)} style={{ minHeight: touchLayout ? 44 : 32, paddingHorizontal: tabPadding, justifyContent: 'center', backgroundColor: serverBar.menuId === null ? c.surface2 : pickedHost === null ? c.surface1 : 'transparent' }}><Text style={{ color: c.foregroundMuted, fontSize: 11 }}>{t('All')}</Text></Pressable>}
      {serverBar.tabs.map(host => {
        const hostCount = hostCounts.get(host.serverId) ?? 0;
        const selected = (manualGrouping ? targetHost : pickedHost) === host.serverId;
        const pinned = serverBar.pinned.includes(host.serverId);
        return <Pressable theme={view.theme} key={host.serverId} {...serverBar.events(host.serverId)} cornerRadius={tabRadius}
          accessibilityRole="tab" accessibilityLabel={`Select host ${host.label}`} aria-selected={selected} accessibilityState={{selected}}
          accessibilityHint={`${hostCount} conversations`} onPress={() => {
            setPickedHost(host.serverId); setMoveSelection(null); setEditing(false); setDraft(''); setPicker(null); setMenu(null); setRenaming(null);
          }} style={{maxWidth:220,minHeight:touchLayout?44:32,minWidth:32,flexDirection:'row',alignItems:'center',gap:5,
            paddingHorizontal:tabPadding,backgroundColor:selected?c.surface2:serverBar.menuId===host.serverId?c.surface1:'transparent'}}>
          {pinned && <Glyph name="Pin" size={11} color={c.foregroundMuted}/>}
          <Text numberOfLines={1} style={{color:c.foregroundMuted,fontSize:11,flexShrink:1}}>
            {options.tabStyle === 'number' ? hostCount : options.tabStyle === 'compact' ? Array.from(host.label)[0]?.toUpperCase() : host.label}
            {options.tabStyle !== 'number' && options.showCounts ? ` · ${hostCount}` : ''}
            {host.status === 'offline' || host.status === 'error' ? ' (offline)' : ''}
          </Text>
        </Pressable>;
      })}
    </ScrollView>}
    {serverBar.overlays}
    </View>
    <TouchScrollView key={mode} onLayout={event => { setListHeight(event.nativeEvent.layout.height); setListWidth(event.nativeEvent.layout.width); }} style={{ flex: 1, minWidth: 0, width: '100%' }} contentContainerStyle={{ paddingHorizontal: 8, paddingTop: 6, paddingBottom: 12, gap: 1, minWidth: 0 }} keyboardShouldPersistTaps="handled">
    {tabScope && !tabScope.tab.members.length && <View style={{padding:8,gap:4}}><Text style={{color:c.foregroundMuted,fontSize:12}}>{t('Add existing conversations to this tab.')}</Text><Pressable theme={view.theme} accessibilityRole="button" accessibilityLabel={t('Choose conversations…')} onPress={tabScope.openMembers} style={{minHeight:touchLayout?44:32,justifyContent:'center'}}><Text style={{color:c.accent,fontSize:13}}>{t('Choose conversations…')}</Text></Pressable></View>}
    {sortHint && !folderError && <Text accessibilityRole="alert" style={{ marginHorizontal: 8, marginBottom: 6, color: c.foregroundMuted, fontSize: 11, lineHeight: 16 }}>{t('Lists are sorted automatically, so conversations keep their places. To arrange them by hand, choose View options → Sort by → Custom order.')}</Text>}
    {selected && <Text style={{ color: c.foregroundMuted, fontSize: 12, padding: 8 }}>{t('Choose a folder for the selected conversation')}</Text>}
    {searchRows ? (searchRows.length ? searchRows.map(reference =>
      <ConversationRow key={reference.key} reference={reference} view={view} {...selection(reference)} ownerHost={ownerHost}
        moving={false} select={() => {}} detailed={detailed} loadingColor={options.loadingColor} loadingEffect={options.loadingEffect}
        serverLabel={multiHost ? hosts.find(host=>host.serverId===reference.hostId)?.label : undefined} />
    ) : <Text style={{padding:14,color:c.foregroundMuted,fontSize:13}}>{t('No matching conversations')}</Text>)
    : mode !== 'organize' ? <TaskViews key={mode} mode={mode} layout={layout} view={view} index={agentIndex}
      options={conversationOptions} hostId={pickedHost} hosts={hosts} projects={projects}
      row={(reference, context) => <ConversationRow key={reference.key} reference={reference} view={view} {...selection(reference)}
        ownerHost={ownerHost} moving={false} select={() => {}} detailed={detailed} serverLabel={context}
        loadingColor={options.loadingColor} loadingEffect={options.loadingEffect} />} /> : <>
    {!search.trim() && <PinnedSection actions={[sectionSettings]} view={view} agentIndex={agentIndex} options={conversationOptions} items={pinnedItems} dense={short} row={reference => <ConversationRow key={`pinned:${reference.key}`} loadingColor={options.loadingColor} loadingEffect={options.loadingEffect} reference={reference} view={view} {...selection(reference)} ownerHost={ownerHost} moving={false} select={() => {}} detailed={detailed} serverLabel={multiHost ? hosts.find(host => host.serverId === reference.hostId)?.label : undefined} />} />}
    {!search.trim() && <ActiveSection actions={progressActions} view={view} agentIndex={agentIndex} options={conversationOptions} dense={short} row={reference => <ConversationRow key={`active:${reference.key}`} loadingColor={options.loadingColor} loadingEffect={options.loadingEffect} reference={reference} view={view} {...selection(reference)} ownerHost={ownerHost} moving={false} select={() => {}} detailed={detailed} serverLabel={multiHost ? hosts.find(host => host.serverId === reference.hostId)?.label : undefined} />} />}
    <SectionLabel view={view} dense={short} label={({ manual: t('Folders'), project: t('Projects'), server: t('Servers'), 'server-project': t('Servers') })[options.grouping]}>
      <Pressable theme={view.theme} accessibilityRole="button" focusRef={folderButton} accessibilityLabel={editing ? t('Cancel') : t('New folder')}
        accessibilityState={{ expanded: editing, disabled: folderSaving }} disabled={folderSaving}
        onPress={() => {
          if (editing) return closeFolderEditor();
          rememberFolderRevision(); setParentId(undefined); setRenaming(null); setDraft(''); setFolderError(null); setEditing(true);
        }}
        style={{ minHeight: touchLayout ? 44 : short ? 24 : 28, paddingHorizontal: 8, marginRight: -8,
          flexDirection: 'row', alignItems: 'center', gap: 4, opacity: folderSaving ? 0.5 : 1 }}>
        <Glyph name={editing ? 'close' : 'plus'} size={14} color={c.foreground} />
        <Text selectable={false} numberOfLines={1} style={{ ...sectionType(view), color: c.foreground, fontWeight: '500' }}>
          {editing ? t('Cancel') : t('New folder')}
        </Text>
      </Pressable>
    </SectionLabel>
    {!folderDialogOpen && <FolderEntry view={view} open={editing} busy={folderSaving} error={folderError} value={draft}
      rename={!!renaming} child={!!parentId && !renaming} focusRef={folderInput}
      change={value => { setDraft(value); setFolderError(null); }} cancel={closeFolderEditor} submit={() => { void create(); }} />}
    {folderError && !folderDialogOpen && <Text accessibilityRole="alert" style={{ marginHorizontal: 8, marginBottom: 6, color: c.statusDanger, fontSize: 11, lineHeight: 16 }}>{t(folderError)}</Text>}
    <ActionDialog open={folderDialogOpen} title={t('New folder')} close={closeFolderEditor} busy={folderSaving}
      view={view} initialFocus={folderInput} footer={<View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 8, paddingTop: 4 }}>
        <Pressable theme={view.theme} accessibilityRole="button" accessibilityLabel={t('Cancel')} disabled={folderSaving}
          onPress={closeFolderEditor} style={{ minHeight: touchLayout ? 44 : 36, minWidth: 64, paddingHorizontal: 12, alignItems: 'center', justifyContent: 'center', borderRadius: tabRadius }}>
          <Text style={{ color: c.foregroundMuted, fontSize: 13 }}>{t('Cancel')}</Text>
        </Pressable>
        <Pressable theme={view.theme} accessibilityRole="button" accessibilityLabel={t('Create')} disabled={!draft.trim() || folderSaving}
          accessibilityState={{ disabled: !draft.trim() || folderSaving, busy: folderSaving }} onPress={() => { void create(); }}
          style={{ minHeight: touchLayout ? 44 : 36, minWidth: touchLayout ? 88 : 80, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center', borderRadius: tabRadius, backgroundColor: !draft.trim() || folderSaving ? c.surface2 : c.accent }}>
          <Text style={{ color: !draft.trim() || folderSaving ? c.foregroundMuted : c.accentForeground, fontSize: 13, fontWeight: '500' }}>{t('Create')}</Text>
        </Pressable>
      </View>}>
      <FolderEntry view={view} open={folderDialogOpen} busy={folderSaving} error={folderError} value={draft}
        focusRef={folderInput} submitInFooter change={value => { setDraft(value); setFolderError(null); }}
        cancel={closeFolderEditor} submit={() => { void create(); }} />
      {folderError && <Text accessibilityRole="alert" style={{ color: c.statusDanger, fontSize: 12, lineHeight: 18 }}>{t(folderError)}</Text>}
    </ActionDialog>
    <Transition identity={`${options.grouping}:${targetHost}:${options.showTabs}`}>
    {options.grouping !== 'manual' && <AutomaticTree getPickerTree={getPickerTree} addConversations={addConversations} revision={settings.revision} assignedConversations={assigned} conversationOptions={{...conversationOptions,branchOrders}} agentIndex={agentIndex} projects={projects} projectsByKey={projectsByKey} unfiledOrder={unfiledOrderForHost} folderAction={folderAction} createFolder={createHostFolder} foldersForHost={foldersForHost} mode={options.grouping} hosts={visibleHosts} view={view} row={conversationRow} />}
    {options.grouping === 'manual' && [...state.groups.filter(g => !g.parentId).flatMap(g => [g, ...(!g.projectKey && isExpanded(g.id) ? state.groups.filter(child => child.parentId === g.id) : [])]), { id: 'ungrouped', name: t('Unfiled'), agentIds: visible.filter(a => !assigned.has(`${a.hostId}:${a.id}`)).map(a => a.id) }].map(group => {
      if ('projectKey' in group && group.projectKey) return <ProjectFolder key={group.id} group={group} groups={state.groups} hostId={targetHost!} view={view} row={conversationRow} folderAction={folderAction} getPickerTree={getPickerTree} addConversations={addConversations} revision={settings.revision} options={conversationOptions} agentIndex={agentIndex} projects={projects} projectsByKey={projectsByKey} chooseDestination={selected ? moveSelected : undefined} foldersForHost={foldersForHost} />;
      const displayGroup = displayedState.groups.find(candidate => candidate.id === group.id) ?? group;
      const sourceIds = group.id === 'ungrouped' ? [...new Set([...state.ungroupedOrder, ...group.agentIds])] : group.agentIds;
      const memberAgents = filteredAgents.filter(agent => containsMember(group.agentIds, targetHost!, agent.hostId, agent.id));
      const baseRows = conversationOptions.sortBy === 'manual' ? sourceIds.flatMap(id => { const member = memberRef(targetHost!, id); return memberAgents.filter(agent => agent.id === member.agentId && agent.hostId === member.hostId); }) : memberAgents;
      const { rows, list } = conversationList(baseRows, conversationOptions, targetHost!, group.id === 'ungrouped' ? null : group.id);
      const open = isExpanded(group.id);
      const members = [...displayGroup.agentIds, ...displayedState.groups.filter(child => child.parentId === group.id).flatMap(child => child.agentIds)];
      const folderStatus = aggregateStates(queryFolderStates(agentIndex, { hostId: targetHost!, memberIds: members, members: tabMembers }));
      return <FolderArrival key={group.id} fresh={group.id === freshFolderId}><View ref={markMotionBranch} style={{ minWidth: 0, marginLeft: 'parentId' in group && group.parentId ? 12 : 0 }}>
        <FolderDropTarget hostId={targetHost!} group={group.id === 'ungrouped' ? undefined : group} root={group.id === 'ungrouped'} view={view} activate={() => expand(group.id)}><DragFolderRow disabled={group.id === 'ungrouped'} source={{hostId:targetHost!,groupId:group.id}}><ConversationDropTarget destination={{ hostId: targetHost!, groupId: group.id === 'ungrouped' ? null : group.id, list }} view={view} activate={() => expand(group.id)}><View style={{ ...feedback, flexDirection: 'row', alignItems: 'center', borderRadius: 6 }}>
        <Pressable theme={view.theme} accessibilityRole="button" accessibilityLabel={`Folder ${group.name}`} accessibilityState={{ expanded: open }} onPress={() => { if (selected) moveSelected({ hostId: targetHost!, groupId: group.id === 'ungrouped' ? null : group.id }); else toggle(group.id); }} style={({ pressed }) => ({ minHeight: touchLayout ? 44 : 36, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 8, borderRadius: 8, flex: 1, minWidth: 0, backgroundColor: pressed ? c.surface2 : 'transparent', borderWidth: 1, borderColor: 'transparent' })}>
          <Disclosure open={open} color={c.foregroundMuted} /><BranchIcon loadingColor={options.loadingColor} loadingEffect={options.loadingEffect} state={folderStatus.state} hasUpdates={folderStatus.hasUpdates} open={open} icon="folder" theme={view.theme} /><Text numberOfLines={1} style={{ color: c.foreground, ...groupType(view), flex: 1 }}>{group.name}</Text><Text style={{ color: c.foregroundMuted, fontSize: 11 }}>{rows.length}</Text>
        </Pressable>
        {group.id !== 'ungrouped' && <><ConversationViewContext.Provider value={{options:conversationOptions,getPickerTree,foldersForHost,unfiledOrder:()=>[],addConversations,revision:settings.revision}}><FolderAdd hostId={targetHost!} group={group} view={view} /></ConversationViewContext.Provider>{button('⋮', () => { setMenu(menu === group.id ? null : group.id); setPicker(null); })}</>}
        </View></ConversationDropTarget></DragFolderRow></FolderDropTarget>
        <Reveal open={menu === group.id}><View style={{ flexDirection: 'row', flexWrap: 'wrap', padding: 4, backgroundColor: c.surface1 }}>
          {!('parentId' in group && group.parentId) && button('New subfolder', () => { rememberFolderRevision(); setParentId(group.id); setRenaming(null); setDraft(''); setFolderError(null); setEditing(true); setMenu(null); })}
          {button('Rename', () => { rememberFolderRevision(); setRenaming(group.id); setDraft(group.name); setFolderError(null); setEditing(true); setMenu(null); })}
          {button('Move up', () => { const siblings = state.groups.filter(candidate => (candidate.parentId ?? null) === ('parentId' in group ? group.parentId ?? null : null) && !!candidate.topLevel === !!('topLevel' in group && group.topLevel)); const index = siblings.findIndex(candidate => candidate.id === group.id); if (index > 0) void dropFolder({hostId:targetHost!,groupId:group.id},{hostId:targetHost!,parentId:'parentId' in group ? group.parentId ?? null : null,topLevel:!!('topLevel' in group && group.topLevel),siblingId:siblings[index - 1].id,position:'before'}); })}
          {button('Delete folder', () => { void folderAction(targetHost!, group, 'delete'); setMenu(null); })}
        </View></Reveal>
        <Reveal open={picker === group.id}><View style={{ padding: 6, backgroundColor: c.surface1 }}>
          <Text style={{ color: c.foregroundMuted, fontSize: 11, padding: 6 }}>{t('Add conversations to this folder')}</Text>
          {allAgents.filter(a => !containsMember(group.agentIds,targetHost!,a.hostId,a.id)).map(reference => <AddConversation key={reference.key} reference={reference} view={view} add={() => { void dropConversation({hostId:reference.hostId,agentId:reference.id},{hostId:targetHost!,groupId:group.id}).then(ok => { if (ok) { setPicker(null); expand(group.id); } }); }} />)}
          {button('Close', () => setPicker(null))}
        </View></Reveal>
        <Reveal open={open}><FolderDropTarget hostId={targetHost!} group={group.id === 'ungrouped' ? undefined : group} root={group.id === 'ungrouped'} insideOnly view={view}><ConversationDropTarget destination={{ hostId: targetHost!, groupId: group.id === 'ungrouped' ? null : group.id, list }} view={view}><View style={{ minHeight: touchLayout ? 36 : 28 }}>{rows.map(reference => conversationRow(reference, group.id === 'ungrouped' ? null : group.id, targetHost!, undefined, list))}{!rows.length && <Text style={{ color: c.foregroundMuted, fontSize: 10, paddingHorizontal: 12, paddingVertical: 4 }}>{search || conversationOptions.filter !== 'all' ? t('No matching conversations') : t('Drop conversations here')}</Text>}</View></ConversationDropTarget></FolderDropTarget></Reveal>
      </View></FolderArrival>;
    })}
    </Transition>
    </>}
    {(settings.saveError || extraSettings.saveError || preferences.saveError) && <Text style={{ color: c.statusDanger, padding: 8 }}>{settings.saveError || extraSettings.saveError || preferences.saveError}</Text>}
  </TouchScrollView></TouchDragProvider></ConversationDragProvider></FolderDragProvider></PinsContext.Provider>;
}

function AddConversation({ reference, view, add }: { reference: AgentRef; view: PluginSidebarViewProps; add(): void }) {
  const title = useAgent(reference, agent => agent.title);
  return <Pressable theme={view.theme} accessibilityRole="button" accessibilityLabel={`Add ${title || 'Untitled conversation'}`} onPress={add} style={{ minHeight: view.layout.compact ? 44 : 36, padding: 8 }}><Text numberOfLines={2} style={{ color: view.theme.colors.foreground, fontSize: 12 }}>＋ {title || 'Untitled conversation'}</Text></Pressable>;
}

function SectionLabel({ view, label, children, open, toggle, dense, actions = [], icon = 'Activity' }: {
  view: PluginSidebarViewProps; label: string; children?: ReactNode; open?: boolean; toggle?(): void; dense?: boolean;
  actions?: MenuAction[]; icon?: string;
}) {
  const [anchor,setAnchor] = useState<MenuPoint | null>(null);
  const trigger = useMenuTrigger(view,(_,point)=>setAnchor(point));
  const {cornerRadius} = useContext(LayoutContext);
  const c = view.theme.colors;
  const text = <Text selectable={false} style={{ flex: 1, color: c.foregroundMuted, ...sectionType(view) }}>{label}</Text>;
  const style = { minHeight: touchMenu(view) ? 44 : dense ? 24 : 28, paddingHorizontal: 8, flexDirection: 'row', alignItems: 'center', gap: 4 } as const;
  if (!toggle) return <View style={style}>{text}{children}</View>;
  return <>
    <Pressable theme={view.theme} {...trigger('section')} accessibilityRole="button" accessibilityLabel={label}
      aria-haspopup="menu" aria-expanded={open} accessibilityState={{expanded:open}} onPress={toggle}
      cornerRadius={Math.round(cornerRadius*0.7)} style={{...style,backgroundColor:anchor?c.surface1:'transparent'}}>
      {text}<Disclosure open={!!open} color={c.foregroundMuted} />
    </Pressable>
    {anchor && <ContextMenu view={view} anchor={anchor} heading={{title:label,icon}} close={()=>setAnchor(null)}
      actions={[{id:'toggle',icon:open?'ChevronUp':'ChevronDown',label:t(open?'Collapse':'Expand'),onSelect:toggle},...actions]} />}
  </>;
}

const EMPTY_PINNED: readonly { hostId: string; agentId: string }[] = [];
/** What is running, waiting on the user, or finished unread, across every project; quiet subtasks stay with their parent. */
function ActiveSection({ view, agentIndex, options, row, dense, actions }: { actions: MenuAction[]; view: PluginSidebarViewProps; agentIndex: AgentIndex; options: ConversationOptions; row(reference: AgentRef): ReactNode; dense?: boolean }) {
  // Starts folded when its rows already top their lists (latest activity first) or the sidebar is short. An explicit open is remembered.
  const [open, setOpen] = useBranchOpen('active', !(dense || (options.sortBy === 'activity' && options.sortDirection === 'desc')));
  const activeRaw = useMemoRef(() => queryActiveAgents(agentIndex, options) as readonly AgentRef[], [agentIndex, options]);
  const active = useSteadyList(activeRaw);
  const api = useViewState();
  if (!active.length) return null;
  const limit = dense ? 3 : view.layout.compact ? 4 : 8;
  const all = api?.showAll('active') ?? false;
  const entries: MenuAction[] = [];
  if (api && active.length > limit) entries.push({id:'limit',icon:all?'ListMinus':'ListPlus',
    label:all?t('Show less'):t('Show all {0} chats',active.length),onSelect:()=>{
      api.setShowAll('active',!all); if (!open) setOpen(true);
    }});
  return <View style={{ minWidth: 0, marginBottom: 6 }}>
    <SectionLabel view={view} actions={[...entries,...actions]} dense={dense} label={`${t('In progress')} · ${active.length}`} open={open} toggle={() => setOpen(!open)} />
    <Reveal open={open}>{(all ? active : active.slice(0,limit)).map(row)}</Reveal>
  </View>;
}

/** Pinned conversations, newest pin first, across every project. They leave the lists below until unpinned. */
function PinnedSection({ view, agentIndex, options, items, row, dense, actions }: { actions:MenuAction[]; view: PluginSidebarViewProps; agentIndex: AgentIndex; options: ConversationOptions; items: readonly { hostId: string; agentId: string }[]; row(reference: AgentRef): ReactNode; dense?: boolean }) {
  const [open, setOpen] = useBranchOpen('pinned');
  const pinnedRaw = useMemoRef(() => queryPinnedAgents(agentIndex, items, options) as readonly AgentRef[], [agentIndex, items, options]);
  const pinned = useSteadyList(pinnedRaw);
  if (!pinned.length) return null;
  return <View style={{ minWidth: 0, marginBottom: 6 }}>
    <SectionLabel view={view} icon="Pin" actions={actions} dense={dense} label={`${t('Pinned')} · ${pinned.length}`} open={open} toggle={() => setOpen(!open)} />
    <Reveal open={open}>{pinned.map(row)}</Reveal>
  </View>;
}

/** A parent conversation with its subtasks folded below it; children mount only while open. */
function SubtaskGroup({ parentKey, kids, alert, row, child }: { parentKey: string; kids: readonly AgentRef[]; alert: boolean; row(chip: SubtaskChip): ReactNode; child(reference: AgentRef): ReactNode }) {
  const [open, setOpen] = useBranchOpen(`subtasks:${parentKey}`, false);
  return <View style={{ minWidth: 0 }}>
    {row({ count: kids.length, open, alert, toggle: () => setOpen(!open) })}
    <Reveal open={open}><View style={{ marginLeft: 22, minWidth: 0 }}>{open && kids.map(child)}</View></Reveal>
  </View>;
}
