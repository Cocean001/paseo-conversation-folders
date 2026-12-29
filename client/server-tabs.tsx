import { useControlRadius } from './layout-context';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Text, TextInput, View } from 'react-native';
import { useSettings, type PluginSidebarViewProps } from '@getpaseo/plugin/client';
import { serverTabs, type ServerTabs } from '../shared/settings';
import { defaultName, moveTab, tabNames, tabOrder, togglePin, type Server } from '../shared/server-tabs';
import { useMenuTrigger } from './menu-trigger';
import { ActionDialog } from './action-dialog';
import { ContextMenu, type MenuAction, type MenuPoint } from './context-menu';
import { FeedbackPressable as Button } from './visuals';
import { t } from './i18n';

type Display = { tabStyle: 'full' | 'compact' | 'number'; showCounts: boolean };
type Target = { id: string | null; point: MenuPoint; display?: boolean };
const defaults = serverTabs.schema.parse({});

export function useServerTabs<T extends Server>(view: PluginSidebarViewProps, raw: readonly T[], display: Display,
  changeDisplay: (patch: Partial<Display>) => Promise<boolean>, counts: ReadonlyMap<string,number>) {
  const radius = useControlRadius();
  const settings = useSettings(serverTabs);
  const prefs = settings.status === 'ready' ? settings.values : defaults;
  const hosts = useMemo(() => tabNames(raw, prefs), [raw, prefs.aliases]);
  const tabs = useMemo(() => tabOrder(hosts, prefs), [hosts, prefs.order, prefs.pinned]);
  const nameInput = useRef<TextInput>(null);
  const [menu, setMenu] = useState<Target | null>(null);
  const [editor, setEditor] = useState<{id:string; revision:string; name:string} | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const pending = useRef(false);
  const id = menu?.id ?? editor?.id;
  const host = raw.find(item => item.serverId === id);
  const disabled = busy || settings.status !== 'ready';
  const c = view.theme.colors;

  // If a server disappears, don't let a stale dialog reopen when it reconnects.
  useEffect(() => {
    if (id && !host) { setMenu(null); setEditor(null); setError(false); }
  }, [id, host]);

  const events = useMenuTrigger<string | null>(view,(id,point)=>setMenu({id,point}));

  async function save(write: () => Promise<boolean>) {
    if (pending.current) return;
    pending.current = true; setBusy(true); setError(false);
    try {
      if (await write()) setEditor(null);
      else setError(true);
    } catch { setError(true); }
    finally { pending.current = false; setBusy(false); }
  }
  function update(next: ServerTabs) {
    if (settings.status !== 'ready') return;
    if (editor && settings.revision !== editor.revision) { setError(true); return; }
    void save(() => settings.save(next,settings.revision));
  }
  function rename(server: Server, name: string) {
    const aliases = { ...prefs.aliases };
    if (name === defaultName(server)) delete aliases[server.serverId];
    else aliases[server.serverId] = name;
    update({ ...prefs, aliases });
  }
  const name = editor?.name.trim() ?? '';
  const duplicate = !!editor && (name.toLowerCase() === t('All').toLowerCase() ||
    hosts.some(h => h.serverId !== editor.id && h.label.toLowerCase() === name.toLowerCase()));
  const canSave = !disabled && !!host && !!name && !duplicate;
  const submit = () => { if (canSave && host) rename(host,name); };
  const cancel = () => { if (!pending.current) { setEditor(null); setError(false); } };
  const actions: MenuAction[] = [];
  const showingDisplay = menu?.id === null || menu?.display;
  const parentActions: MenuAction[] = [];
  const parentHeading = host && {title:prefs.aliases[host.serverId] ?? defaultName(host),icon:'server',
    detail:t('{0} chats',counts.get(host.serverId) ?? 0)};
  if (menu && host) {
    const key = host.serverId;
    const pinned = prefs.pinned.includes(key);
    parentActions.push({id:'rename', label:t('Rename server tab…'), disabled, onSelect:() => {
      if (settings.status !== 'ready') return;
      setError(false); setEditor({id:key,revision:settings.revision,name:prefs.aliases[key] ?? defaultName(host)});
    }});
    if (prefs.aliases[key]) parentActions.push({id:'restore', icon:'Undo2', label:t('Restore original name'), disabled,
      onSelect:() => rename(host,defaultName(host))});
    parentActions.push({id:'pin', icon:pinned?'PinOff':'Pin', label:t(pinned?'Unpin tab':'Pin tab'), separatorBefore:true,
      disabled, onSelect:() => update(togglePin(prefs,key))});
    for (const by of [-1,1] as const) {
      const next = moveTab(prefs,tabs,key,by,raw);
      if (next) parentActions.push({id:by<0?'left':'right',icon:by<0?'ArrowLeft':'ArrowRight',label:t(by<0?'Move left':'Move right'),
        disabled, onSelect:() => update(next)});
    }
    parentActions.push({id:'display',label:t('Tab bar settings'),icon:'settings',separatorBefore:true,submenu:true,
      onSelect:()=>setMenu({...menu,display:true})});
  }
  if (showingDisplay) {
    for (const [tabStyle,label,icon] of [['full','Show names','CaseSensitive'],['compact','Show initials','LetterText'],['number','Show counts only','Hash']] as const) {
      actions.push({id:tabStyle,label:t(label),icon:display.tabStyle===tabStyle?'check':icon,disabled:busy,
        onSelect:() => void save(() => changeDisplay({tabStyle}))});
    }
  }
  if (showingDisplay && display.tabStyle !== 'number') actions.push({id:'counts',separatorBefore:true,icon:'Hash',
    label:t(display.showCounts?'Hide counts':'Show counts'), disabled:busy,
    onSelect:() => void save(() => changeDisplay({showCounts:!display.showCounts}))});
  if (showingDisplay && (prefs.order.length || prefs.pinned.length)) actions.push({id:'reset',icon:'RotateCcw',
    label:t(prefs.pinned.length?'Reset order and pins':'Reset tab order'),separatorBefore:display.tabStyle==='number',disabled,
    onSelect:() => update({...prefs,order:[],pinned:[]})});

  const failure = <Text accessibilityRole="alert" style={{fontSize:12,color:c.statusDanger}}>{t('Could not save server tabs. Please try again.')}</Text>;
  const height = view.layout.compact || view.layout.platform !== 'web' ? 44 : 34;
  const overlays = <>
    {menu && (host || menu.id === null) && <ContextMenu view={view} anchor={menu.point} actions={showingDisplay ? actions : parentActions} close={() => setMenu(null)}
      heading={showingDisplay ? {title:t('Tab bar settings'),icon:'tabs'} : parentHeading}
      parent={menu.display && parentHeading ? {heading:parentHeading,actions:parentActions} : undefined}
      back={menu.display ? {label:t('Back to tab actions'),onPress:()=>setMenu({...menu,display:false})} : undefined}/>}
    {!editor && error && failure}
    {editor && host && <ActionDialog view={view} initialFocus={nameInput} title={t('Rename server tab')} open busy={busy} close={cancel}>
      <Text style={{fontSize:13,color:c.foregroundMuted}}>{t('Only changes how {0} appears in FolderKit on this device.',defaultName(host))}</Text>
      <TextInput ref={nameInput} accessibilityLabel={t('Display name')} autoFocus={view.layout.compact || view.layout.platform !== 'web'} selectTextOnFocus maxLength={40} value={editor.name}
        editable={!busy} onChangeText={value=>setEditor({...editor,name:value})} onSubmitEditing={submit} returnKeyType="done"
        style={{fontSize:14,minHeight:height+4,borderWidth:1,borderRadius:radius,borderColor:duplicate?c.statusDanger:c.border,
          paddingHorizontal:10,color:c.foreground,backgroundColor:c.surface1}}/>
      {duplicate && <Text accessibilityRole="alert" style={{fontSize:12,color:c.statusDanger}}>{t('Another server already uses this name.')}</Text>}
      {error && failure}
      <View style={{flexDirection:'row',justifyContent:'flex-end',gap:8}}>
        <Button theme={view.theme} accessibilityRole="button" disabled={busy} onPress={cancel}
          style={{minHeight:height,paddingHorizontal:12,justifyContent:'center'}}><Text style={{fontSize:13,color:c.foreground}}>{t('Cancel')}</Text></Button>
        <Button theme={view.theme} accessibilityRole="button" disabled={!canSave} onPress={submit} hoverBackground={c.accent}
          style={{minHeight:height,paddingHorizontal:16,justifyContent:'center',backgroundColor:c.accent,opacity:canSave?1:0.45}}>
          <Text style={{fontSize:13,color:c.accentForeground,fontWeight:'600'}}>{busy?t('Saving…'):t('Save')}</Text>
        </Button>
      </View>
    </ActionDialog>}
  </>;
  return {hosts,tabs,events,overlays,pinned:prefs.pinned,menuId:menu?.id};
}
