const { test } = require('node:test');
const assert = require('node:assert/strict');
const ts = require('typescript');
const fs = require('node:fs');
let extraWorkspaces = [];
function harness(snapshots = [], layout = { compact: false, platform: 'web' }, firstRun = false) {
  let cursor = 0, states = [], tree, effects = [], query;
  const owner = { status: 'ready', values: { mode: 'folders', groups: [{ id: 'local-folder', name: '原有分组', agentIds: [] }], ungroupedOrder: [] }, revision: '1', async save(next) { this.values = next; return true; } };
  const extra = { status: 'ready', values: { hosts: {} }, revision: '1', async save(next) { this.values = next; return true; } };
  const pins = { status: 'ready', values: { items: [] }, revision: 'p1', async save(next) { this.values = next; return true; } };
  const prefs = { status: firstRun ? 'loading' : 'ready', values: { grouping: 'manual', showServer: false, showTabs: true, tabStyle: 'full', showCounts: true, multilineTitles: false }, revision: '1', async save(next) { this.values = next; return true; } };
  const bar = {status:'ready', values:{aliases:{},order:[],pinned:[]}, revision:'s1',async save(next){this.values=next;return true;}};
  const readHost = async () => ({ hostId: 'local' });
  const jsx = (type, props) => type === imports['./folder-entry']?.FolderEntry || type === imports['./action-dialog']?.ActionDialog ? type(props) : ({ type, props: props || {} });
  const react = { useContext: () => ({ spacing: 0, fontSize: 14, followActive: false }), useState(initial) { const i = cursor++; if (!(i in states)) states[i] = initial; return [states[i], next => { states[i] = typeof next === 'function' ? next(states[i]) : next; }]; }, useRef(value) { const i = cursor++; if (!(i in states)) states[i] = { current: value }; return states[i]; }, useEffect(fn) { const i = cursor++; if (!(i in states)) { states[i] = true; effects.push(fn); } } };
  const sharedModule = { exports: {} }; new Function('exports', ts.transpileModule(fs.readFileSync(require.resolve('../shared/conversations.ts'), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText)(sharedModule.exports);
  const imports = { './task-views':{TaskViews:'TaskViews'}, './sidebar-layout':{ModeBar:'ModeBar',LayoutEditor:'LayoutEditor',LayoutContext:{Provider:'LayoutProvider'},defaults:{}}, './i18n':{t:(s,...a)=>s.replace(/\{(\d)\}/g,(_,i)=>String(a[i])),timeLabel:s=>s,useAppLanguage(){}},'./view-state':(()=>{const open=new Map();let collapsed=false,before=new Map();const api={mode:'organize',setMode(mode){api.mode=mode},isOpen:(k,f)=>open.has(k)?open.get(k):f,setOpen:(k,v)=>open.set(k,v),register:()=>()=>{},showAll:()=>false,setShowAll(){},activeTab:null,setActiveTab(){},titleLines:null,setTitleLines(n){api.titleLines=n},get collapsed(){return collapsed},toggleCollapseAll(extra=[]){if(collapsed){open.clear();before.forEach((v,k)=>open.set(k,v))}else{before=new Map(open);extra.forEach(k=>open.set(k,false))}collapsed=!collapsed}};return{ViewStateProvider:'ViewStateProvider',useViewState:()=>api,useBranchOpen:(k,f=true)=>[api.isOpen(k,f),v=>api.setOpen(k,v)]}})(),'../shared/identity':{projectTile:()=>({color:'#368080',letter:'P'})}, '../shared/folder-picker': (()=>{const m={exports:{}};const code=ts.transpileModule(fs.readFileSync(require.resolve('../shared/folder-picker.ts'),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText;new Function('exports','require',code)(m.exports,()=>{const model={exports:{}};new Function('exports',ts.transpileModule(fs.readFileSync(require.resolve('../shared/model.ts'),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText)(model.exports);return model.exports;});return m.exports;})(), './folder-add':{FolderAdd:'FolderAdd'}, './folder-drag': {FolderDragProvider:'FolderDragProvider',DragFolderRow:'DragFolderRow',FolderDropTarget:'FolderDropTarget'}, './conversation-view':{ConversationViewContext:{Provider:'Provider'}}, './sidebar-tabs':{SidebarTabsView:'SidebarTabsView'}, './conversation-actions': {ConversationActions:'ConversationActions'}, './touch-drag': {TouchDragProvider:'TouchDragProvider', TouchScrollView:'ScrollView', useTouchDrag:()=>null}, './steady': {SteadyProvider:'SteadyProvider', useSteadyList:l=>l}, './pins': {PinsContext:{Provider:'PinsProvider'}, pinKey:(h,a)=>h+':'+a}, './web': {touchMenu:v=>v.layout.platform!=='web'||v.layout.compact}, '../shared/status': {quietSubtask:()=>false,conversationState:()=> 'idle',aggregateStates:()=>({state:'idle',hasUpdates:false})}, '../shared/activity': { activityTime: () => 'now' }, '../shared/conversations': sharedModule.exports, './drag-and-drop': { ConversationDragProvider: 'ConversationDragProvider', ConversationDropTarget: 'ConversationDropTarget', DragConversationRow: 'DragConversationRow' }, './dropdown-menu': { DropdownMenu: 'DropdownMenu' }, './visuals': { loadingEffects: ['spinner','orbit','pulse','dots','bars'].map(id=>({id,label:id})), LoadingMark:'LoadingMark', FeedbackPressable: 'Pressable', Glyph: 'Glyph', StatusMark: 'StatusMark', EntryReveal: 'EntryReveal', Reveal: 'Reveal', Disclosure: 'Disclosure', Transition: 'Transition' }, './automatic-tree': { AutomaticTree: 'AutomaticTree', ProjectFolder:'ProjectFolder' }, react, 'react/jsx-runtime': { jsx, jsxs: jsx }, 'react-native': { View: 'View', Text: 'Text', TextInput: 'TextInput', ScrollView: 'ScrollView', Pressable: 'Pressable' }, '@getpaseo/plugin/client/ui': { Icon: 'Icon', Modal: Object.assign(() => {}, { Content: 'ModalContent' }), SettingsSection: 'SettingsSection', SettingsSelect: 'SettingsSelect', SettingsSwitch: 'SettingsSwitch', SettingsAction: 'SettingsAction' }, '@getpaseo/plugin/client': { useSettings: d => d === 'layout' ? {status:'ready',values:{showStatus:true,showRelations:true}} : d === 'preferences' ? prefs : d === 'owner' ? owner : d === 'pins' ? pins : extra, useRpc: () => readHost, useHosts: () => [{ serverId: 'local', label: '本机', status: 'online' }, { serverId: 'remote', label: '远端', status: 'online' }], useAgents: q => { if (q?.hosts) query = q; const rows=snapshots.filter(agent=>(!q?.hosts||q.hosts.includes(agent.hostId))&&(!q?.where||q.where(agent))); if(q?.groupBy){const buckets=new Map();for(const agent of rows){const key=q.groupBy(agent);if(!buckets.has(key))buckets.set(key,{key,items:[]});buckets.get(key).items.push(agent)}return [...buckets.values()]}return rows.map(agent=>({kind:'agent',hostId:agent.hostId,id:agent.id,key:agent.hostId+':'+agent.id})); }, useWorkspaces: q => { const rows = [{ ref: {key:'w-local',hostId:'local'}, project:{key:'p-local'},projectDisplayName:'Local project',labels:['work'],background:false },{ref:{key:'w-remote',hostId:'remote'},project:{key:'p-remote'},projectDisplayName:'Remote project',labels:['personal'],background:true},...extraWorkspaces].filter(row => !q?.where || q.where(row)); if(!q?.groupBy)return rows.map(row=>row.ref); const groups=new Map(); for(const row of rows){const keys=q.groupBy(row); for(const key of Array.isArray(keys)?keys:[keys]){const id=typeof key==='string'?key:key.key; if(!groups.has(id))groups.set(id,{key:id,title:typeof key==='string'?key:key.title,items:[]});groups.get(id).items.push(row.ref)}} return [...groups.values()]; }, useAgent: ref => snapshots.find(a=>a.id===ref.id && a.hostId===ref.hostId) ?? null }, '../shared/settings': { organization: 'owner', hostOrganizations: 'extra', displayPreferences: 'preferences', pinnedConversations: 'pins', sidebarLayout:'layout' }, '../shared/host-context': { hostContext: {} }, '../shared/model': (() => { const mod = { exports: {} }; const source = ts.transpileModule(fs.readFileSync(require.resolve('../shared/model.ts'), 'utf8'), { compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS } }).outputText; new Function('exports', source)(mod.exports); return mod.exports; })() };
  function loadTabs(file,deps) {
    const out = {};
    const source = ts.transpileModule(fs.readFileSync(require.resolve(file),'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2020,module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX}}).outputText;
    new Function('require','exports',source)(name=>deps[name],out);
    return out;
  }
  imports['./layout-context']=loadTabs('../client/layout-context.ts',{
    react:{createContext:()=>({})},'react-native':{},'../shared/settings':{sidebarLayout:{schema:{parse:()=>({})}}},
  });
  imports['./folder-entry']=loadTabs('../client/folder-entry.tsx',{
    ...imports,'./layout-context':{useControlRadius:()=>14},
  });
  imports['./action-dialog']={ActionDialog:props=>({type:'ActionDialog',props:{...props,accessibilityLabel:props.title}})};
  imports['./folder-entry']={FolderEntry:props=>{
    const input={type:'TextInput',props:{accessibilityLabel:props.host?`Folder name on ${props.host}`:'Folder name',editable:props.open&&!props.busy&&!props.disabled,value:props.value,selectTextOnFocus:props.rename,returnKeyType:'done',onChangeText:props.change,onSubmitEditing:props.submit,onKeyPress:event=>{if(event.nativeEvent.key==='Escape')props.cancel();}}};
    const button=props.submitInFooter?null:{type:'Pressable',props:{accessibilityRole:'button',accessibilityLabel:props.busy?'Creating folder':props.host?'Create folder':props.rename?'Save':'Create',disabled:!props.open||props.busy||!props.value.trim(),onPress:props.submit,style:{width:props.view.layout.compact?44:28},children:{type:'Glyph',props:{name:'check',size:16}}}};
    return {type:'FolderEntry',props:{...props,children:[input,button]}};
  }};
  imports['./menu-trigger']=loadTabs('../client/menu-trigger.ts',{react});
  imports['./context-menu']={ContextMenu:'ContextMenu'};
  imports['./server-tabs']=loadTabs('../client/server-tabs.tsx',{
    ...imports,react:{...react,useMemo:f=>f()},'./context-menu':{ContextMenu:'ContextMenu'},'./layout-context':{useControlRadius:()=>14},'./action-dialog':{ActionDialog:'ActionDialog'},
    '@getpaseo/plugin/client':{useSettings:()=>bar},'../shared/settings':{serverTabs:{schema:{parse:()=>bar.values}}},
    '../shared/server-tabs':loadTabs('../shared/server-tabs.ts',{}),
  });
  const code = ts.transpileModule(fs.readFileSync(require.resolve('../client/sidebar.tsx'), 'utf8'), { compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX } }).outputText;
  const mod = { exports: {} }; new Function('require', 'exports', 'setInterval', code)(name => { assert.ok(name in imports, name); return imports[name]; }, mod.exports, () => 0);
  function render() { cursor = 0; tree = mod.exports.FolderSidebar({ layoutSettings:imports['@getpaseo/plugin/client'].useSettings('layout'), theme: { colors: {} }, layout, active: { agent: null, workspace: null }, navigation: {} }); }
  function walk(node, out = []) { if (Array.isArray(node)) node.forEach(n => walk(n, out)); else if (node && typeof node === 'object') { out.push(node); walk(node.props.children, out); walk(node.props.footer, out); if (node.type === 'DropdownMenu') walk(node.props.header, out); } return out; }
  function find(label) { return walk(tree).find(n => n.props.accessibilityLabel === label); }
  function press(label) { assert.ok(find(label), label); find(label).props.onPress(); render(); }
  render(); for (const fn of effects) fn();
  return { render, find, press, owner, extra, prefs, pins, bar, nodes: () => walk(tree), query: () => query };
}
function serverMenu(h,label,gesture='right') {
  const tab=h.find(label).props;
  tab.focusRef({measureInWindow:cb=>cb(32,50,80,32)});
  let prevented=false;
  const event={preventDefault(){prevented=true;},stopPropagation(){}};
  if (gesture==='hold') {
    tab.onTouchStart(); tab.onLongPress(); tab.onTouchEndCapture(event);
  } else if (gesture==='keyboard') tab.onKeyDown({...event,key:'F10',shiftKey:true});
  else tab.onContextMenu(event);
  assert.equal(prevented,true);
  h.render();
  const menu=h.nodes().find(n=>n.type==='ContextMenu').props;
  assert.deepEqual(menu.anchor,{x:32,y:85,above:47});
  return {actions:menu.actions,select(id){
    const action=menu.actions.find(item=>item.id===id);
    assert.ok(action && !action.disabled,id); if(!action.submenu) menu.close(); action.onSelect(); h.render();
  }};
}

test('right-click renames a server by ID without changing the selected host or folder data',async()=>{
  const h=harness(); await new Promise(r=>setImmediate(r)); h.render();
  const original=JSON.stringify([h.owner.values,h.extra.values]);
  serverMenu(h,'Select host 远端').select('rename');
  const edit=value=>{h.find('Display name').props.onChangeText(value);h.render();};
  edit('本机'); h.find('Display name').props.onSubmitEditing();
  assert.deepEqual(h.bar.values.aliases,{});
  edit('  编译机  ');h.find('Display name').props.onSubmitEditing();
  await new Promise(r=>setImmediate(r));h.render();
  assert.deepEqual(h.bar.values.aliases,{remote:'编译机'});
  assert.deepEqual(h.query().hosts,['local']);
  assert.equal(JSON.stringify([h.owner.values,h.extra.values]),original);
  h.press('Select host 编译机');assert.deepEqual(h.query().hosts,['remote']);
  serverMenu(h,'Select host 编译机','keyboard').select('restore');
  assert.ok(h.find('Select host 远端'));assert.deepEqual(h.bar.values.aliases,{});
});

test('touch menu suppresses release click; pinning and moving preserve absent server slots',async()=>{
  const h=harness(); const flush=async()=>{await new Promise(r=>setImmediate(r));h.render();};
  h.bar.values.order=['local','absent','remote']; await flush();
  serverMenu(h,'Select host 远端','hold').select('left'); await flush();
  assert.deepEqual(h.bar.values.order,['remote','absent','local']);
  serverMenu(h,'Select host 本机').select('pin'); await flush();
  assert.deepEqual(h.bar.values.pinned,['local']);
  const menu=serverMenu(h,'Select host 远端');
  assert.ok(!menu.actions.some(a=>['left','right','counts','reset'].includes(a.id)));
  menu.select('display');
  const display=h.nodes().find(n=>n.type==='ContextMenu').props;
  assert.equal(display.heading.title,'Tab bar settings');
  display.actions.find(a=>a.id==='reset').onSelect(); display.close(); await flush();
  assert.deepEqual(h.bar.values,{pinned:[],order:[],aliases:{}});
  assert.deepEqual(h.query().hosts,['local']);
});

test('compact server dropdown identifies the target and Back restores its own actions',async()=>{
  const h=harness();h.prefs.values.tabStyle='number';await new Promise(r=>setImmediate(r));h.render();
  const current=()=>h.nodes().find(n=>n.type==='ContextMenu').props;
  const menu=serverMenu(h,'Select host 远端');
  assert.equal(current().heading.title,'远端');assert.equal(current().heading.detail,'0 chats');
  assert.deepEqual(menu.actions.map(a=>a.id),['rename','pin','left','display']);
  menu.select('display');assert.equal(current().actions.some(a=>a.id==='rename'),false);
  current().back.onPress();h.render();assert.equal(current().heading.title,'远端');
  assert.deepEqual(h.query().hosts,['local']);
});

test('All hosts has display actions but no rename, and does not select all on right-click',async()=>{
  const h=harness();h.prefs.values.grouping='server';await new Promise(r=>setImmediate(r));h.render();
  h.press('Select host 远端');const menu=serverMenu(h,'All hosts');
  assert.ok(!menu.actions.some(a=>a.id==='rename'));
  menu.select('compact');await new Promise(r=>setImmediate(r));h.render();
  assert.equal(h.prefs.values.tabStyle,'compact');
  assert.equal(h.find('Select host 远端').props['aria-selected'],true);
});

test('first run groups by project and does not show the server filter tabs',async()=>{
 const h=harness([],undefined,true);await new Promise(resolve=>setImmediate(resolve));h.render();
 const tree=h.nodes().find(node=>node.type==='AutomaticTree');assert.ok(tree);
 assert.equal(tree.props.mode,'project');
 assert.deepEqual(tree.props.hosts.map(host=>host.serverId),['local','remote']);
 assert.equal(h.find('Server tabs'),undefined);
 assert.equal(h.nodes().some(node=>node.props?.accessibilityRole==='tab'&&String(node.props.accessibilityLabel).startsWith('Select host ')),false);
});

test('multiple configured hosts no longer block sidebar; original groups preserved', async () => { const h = harness(); await new Promise(r => setImmediate(r)); h.render(); assert.ok(h.find('Folder 原有分组')); assert.deepEqual(h.query().hosts, ['local']); assert.ok(h.find('Select host 远端')); });
test('switch hosts isolates queries and folder writes; returning restores local groups', async () => { const h = harness(); await new Promise(r => setImmediate(r)); h.render(); h.press('Select host 远端'); assert.deepEqual(h.query().hosts, ['remote']); assert.equal(h.find('Folder 原有分组'), undefined); h.press('New folder'); h.find('Folder name').props.onChangeText('远端分组'); h.render(); h.press('Create'); await new Promise(r => setImmediate(r)); h.render(); assert.equal(h.extra.values.hosts.remote.groups[0].name, '远端分组'); assert.equal(h.owner.values.groups[0].name, '原有分组'); h.press('Select host 本机'); assert.ok(h.find('Folder 原有分组')); assert.equal(h.find('Folder 远端分组'), undefined); });
test('folder menu supports rename and safe deletion while preserving host separation', async () => {
 const h = harness(); await new Promise(r => setImmediate(r)); h.render(); h.press('⋮'); h.press('Rename'); h.find('Folder name').props.onChangeText('改名后'); h.render(); h.press('Save'); await new Promise(r => setImmediate(r)); h.render(); assert.ok(h.find('Folder 改名后')); h.press('⋮'); h.press('Delete folder'); await new Promise(r => setImmediate(r)); h.render(); assert.equal(h.owner.values.groups.length, 0); assert.deepEqual(h.extra.values.hosts, {});
});
test('desktop titles default to two lines and the choice is kept per device', async () => {
 const h = harness(); await new Promise(r => setImmediate(r)); h.render();
 const dropdown = h.nodes().find(n => n.type === 'DropdownMenu');
 const titles = dropdown.props.items.find(item => item.id === 'titles');
 assert.equal(titles.value, 'Two lines'); titles.items.find(item => item.id === 'single').onSelect();
 await new Promise(r => setImmediate(r)); h.render();
 assert.equal(h.nodes().find(n => n.type === 'DropdownMenu').props.items.find(item => item.id === 'titles').value, 'Single line');
 assert.equal(h.prefs.values.multilineTitles, false);
 assert.ok(!h.nodes().some(n => n.type === 'Modal'));
});
test('subfolders can only be created below a root folder', async () => {
 const h = harness(); await new Promise(r => setImmediate(r)); h.render(); h.press('⋮'); h.press('New subfolder'); h.find('Folder name').props.onChangeText('Child'); h.render(); h.press('Create'); await new Promise(r => setImmediate(r)); h.render();
 assert.equal(h.owner.values.groups[1].parentId, 'local-folder');
 assert.ok(h.find('Folder Child'));
 h.press('⋮'); h.press('New subfolder'); h.find('Folder name').props.onChangeText('Second'); h.render(); h.press('Create');
 await new Promise(r=>setImmediate(r)); h.render();
 assert.deepEqual(h.owner.values.groups.filter(g=>g.parentId==='local-folder').map(g=>g.name),['Second','Child']);
});

test('automatic host plus saves arbitrary names to host-isolated folders without changing grouping', async () => {
 const h = harness(); await new Promise(r=>setImmediate(r)); h.prefs.values.grouping='server-project'; h.render();
 const tree=h.nodes().find(n=>n.type==='AutomaticTree'); assert.ok(tree);
 assert.equal(await tree.props.createFolder('remote','123123'),true); h.render();
 assert.equal(h.extra.values.hosts.remote.groups[0].name,'123123');
 assert.equal(h.owner.values.groups.length,1);
 assert.equal(h.prefs.values.grouping,'server-project');
 assert.equal(h.nodes().find(n=>n.type==='AutomaticTree').props.foldersForHost('remote')[0].name,'123123');
});

test('root folder entry disables blank submit, preserves draft on failure and saves at top level', async()=>{
 const h=harness();await new Promise(r=>setImmediate(r));h.prefs.values.grouping='server-project';h.render();h.press('New folder');
 assert.equal(h.find('Create').props.disabled,true);assert.ok(h.find('Cancel'));
 const original=h.owner.save;h.owner.save=async()=>false;
 h.find('Folder name').props.onChangeText('Root entry');h.render();h.press('Create');await new Promise(r=>setImmediate(r));h.render();
 assert.equal(h.find('Folder name').props.value,'Root entry');assert.ok(h.nodes().some(n=>n.props.accessibilityRole==='alert'));
 h.owner.save=original;h.press('Create');await new Promise(r=>setImmediate(r));h.render();
 assert.deepEqual(h.owner.values.groups.map(g=>g.name),['Root entry','原有分组']);
 assert.equal(h.owner.values.groups[0].topLevel,true);assert.ok(h.find('New folder'));
});

test('view dropdown grouping and display options persist, host filter applies without server tabs',async()=>{
 const h=harness();await new Promise(r=>setImmediate(r));h.render();
 const dropdown=()=>h.nodes().find(n=>n.type==='DropdownMenu');
 dropdown().props.items.find(i=>i.id==='grouping').items.find(i=>i.id==='server-project').onSelect();await new Promise(r=>setImmediate(r));h.render();assert.equal(h.prefs.values.grouping,'server-project');
 dropdown().props.items.find(i=>i.id==='display').items.find(i=>i.id==='tabs').onSelect();await new Promise(r=>setImmediate(r));h.render();assert.equal(h.prefs.values.showTabs,false);
 dropdown().props.items.find(i=>i.id==='hosts').items.find(i=>i.id==='remote').onSelect();h.render();assert.deepEqual(h.nodes().find(n=>n.type==='AutomaticTree').props.hosts.map(host=>host.serverId),['remote']);
 assert.equal(dropdown().props.items.find(i=>i.id==='hosts').value,'远端');
});

test('folder editor submits with Enter and switches to Save when renaming',async()=>{
 const h=harness();await new Promise(r=>setImmediate(r));h.render();
 h.press('New folder');h.find('Folder name').props.onChangeText('  Plans  ');h.render();
 h.find('Folder name').props.onSubmitEditing();await new Promise(r=>setImmediate(r));h.render();
 assert.equal(h.owner.values.groups[0].name,'Plans');
 h.press('⋮');h.press('Rename');
 assert.equal(h.find('Folder name').props.selectTextOnFocus,true);
 assert.equal(h.find('Save').props.accessibilityLabel,'Save');
 assert.ok([].concat(h.find('Save').props.children).some(child=>child?.props?.name==='check'));
 h.find('Folder name').props.onChangeText('Draft');h.render();
 h.find('Folder name').props.onKeyPress({nativeEvent:{key:'Escape'}});h.render();
 assert.equal(h.owner.values.groups[0].name,'Plans');assert.ok(h.find('New folder'));
});

test('time headings can be toggled independently of the conversation order', async()=>{
 const h=harness();await new Promise(r=>setImmediate(r));h.prefs.values.grouping='project';h.render();
 const toggle=()=>h.nodes().find(n=>n.type==='DropdownMenu').props.items.find(i=>i.id==='display').items.find(i=>i.id==='time-groups');
 const before={...h.prefs.values};
 for (const checked of [true,false]) {
  assert.equal(toggle().checked,!checked);
  toggle().onSelect();await new Promise(r=>setImmediate(r));h.render();
  assert.deepEqual(h.prefs.values,{...before,showTimeGroups:checked});
  assert.equal(h.nodes().find(n=>n.type==='AutomaticTree').props.conversationOptions.showTimeGroups,checked);
 }
});

test('sorting/filter menus persist and grouping choices include icons',async()=>{
 const h=harness();await new Promise(r=>setImmediate(r));h.render();const items=()=>h.nodes().find(n=>n.type==='DropdownMenu').props.items;
 assert.ok(items().find(i=>i.id==='grouping').items.every(i=>i.icon));
 items().find(i=>i.id==='sort').items.find(i=>i.id==='created').onSelect();await new Promise(r=>setImmediate(r));h.render();assert.equal(h.prefs.values.sortBy,'created');
 items().find(i=>i.id==='filter').items.find(i=>i.id==='running').onSelect();await new Promise(r=>setImmediate(r));h.render();assert.equal(h.prefs.values.filter,'running');
 h.find('Search conversations…').props.onChangeText('release');h.render();assert.equal(h.query().where({title:'release checklist',status:'running'}),true);assert.equal(h.query().where({title:'other',status:'running'}),false);
});
test('cross-host moves save qualified membership and preserve original host data',async()=>{
 const h=harness();await new Promise(r=>setImmediate(r));h.render();const move=()=>h.nodes().find(n=>n.type==='ConversationDragProvider').props.move;
 assert.equal(await move()({hostId:'remote',agentId:'chat'},{hostId:'local',groupId:'local-folder'}),true);h.render();
 assert.deepEqual(h.owner.values.assignments,[{hostId:'remote',agentId:'chat',folderHostId:'local',groupId:'local-folder'}]);
 const tree=()=>{h.prefs.values.grouping='server-project';h.render();return h.nodes().find(n=>n.type==='AutomaticTree')};
 assert.deepEqual(tree().props.foldersForHost('local')[0].agentIds,['host-agent:["remote","chat"]']);
 h.prefs.values.sortBy='manual';assert.equal(await move()({hostId:'local',agentId:'chat'},{hostId:'local',groupId:'local-folder',beforeId:'chat',beforeHostId:'remote'}),true);h.render();assert.deepEqual(tree().props.foldersForHost('local')[0].agentIds,['chat','host-agent:["remote","chat"]']);assert.equal(h.prefs.values.sortBy,'manual');
 h.owner.save=async()=>false;assert.equal(await move()({hostId:'remote',agentId:'chat'},{hostId:'local',groupId:null}),false);h.render();assert.equal(h.owner.values.assignments.length,2);assert.ok(h.nodes().some(n=>n.props.accessibilityRole==='alert'));
});

test('automatic sorting: a drop never switches every device to custom order, and a drop into its own list writes nothing',async()=>{
 const h=harness();await new Promise(r=>setImmediate(r));h.render();const sortBy=h.prefs.values.sortBy;assert.notEqual(sortBy,'manual');
 const move=h.nodes().find(n=>n.type==='ConversationDragProvider').props.move;
 const hint=()=>h.nodes().some(n=>n.props.accessibilityRole==='alert'&&String(n.props.children).includes('sorted automatically'));
 assert.equal(await move({hostId:'local',agentId:'a'},{hostId:'local',groupId:'local-folder',beforeId:'b'}),true);h.render();
 assert.deepEqual(h.owner.values.assignments.map(a=>[a.agentId,a.groupId,a.beforeId]),[['a','local-folder',undefined]]);assert.equal(h.prefs.values.sortBy,sortBy);assert.ok(hint());
 const before=JSON.stringify(h.owner.values);
 assert.equal(await move({hostId:'local',agentId:'a',from:{hostId:'local',groupId:'local-folder'}},{hostId:'local',groupId:'local-folder',beforeId:'c'}),false);h.render();
 assert.equal(JSON.stringify(h.owner.values),before);assert.equal(h.prefs.values.sortBy,sortBy);
});


test('view options keep the original menu features and search stays visible above the list',async()=>{
 const h=harness();await new Promise(r=>setImmediate(r));h.render();assert.ok(h.find('View options'));
 const menu=h.nodes().find(n=>n.type==='DropdownMenu');assert.deepEqual(menu.props.items.slice(0,9).map(i=>i.id),['grouping','sort','filter','titles','display','hosts','projects','labels','background']);
 assert.equal(menu.props.header,undefined);assert.equal(h.nodes().filter(n=>n.props.accessibilityLabel==='Search conversations…').length,1);
});
test('project, label and background workspace filters intersect and clear restores all',async()=>{
 const h=harness();await new Promise(r=>setImmediate(r));h.render();const items=()=>h.nodes().find(n=>n.type==='DropdownMenu').props.items;
 items().find(i=>i.id==='projects').items.find(i=>i.id==='p-remote').onSelect();h.render();assert.deepEqual(h.query().where({workspace:{key:'w-remote'},title:'test'}),true);assert.equal(h.query().where({workspace:{key:'w-local'},title:'test'}),false);
 items().find(i=>i.id==='labels').items.find(i=>i.id==='work').onSelect();h.render();assert.equal(h.query().where({workspace:{key:'w-remote'},title:'test'}),false);
 items().find(i=>i.id==='clear').onSelect();await new Promise(r=>setImmediate(r));h.render();assert.equal(h.query().where({workspace:{key:'w-remote'},title:'test'}),true);
 items().find(i=>i.id==='background').onSelect();await new Promise(r=>setImmediate(r));h.render();assert.equal(h.prefs.values.showBackground,false);assert.equal(h.query().where({workspace:{key:'w-remote'},title:'test'}),false);assert.equal(h.query().where({workspace:{key:'w-local'},title:'test'}),true);
});

test('removing the last matching label does not strand the sidebar behind an invisible filter',async()=>{
 const extra={ref:{key:'temp',hostId:'local'},project:{key:'p-local'},labels:['temporary'],background:false};
 extraWorkspaces=[extra];
 try {
  const h=harness();await new Promise(r=>setImmediate(r));h.render();
  const items=()=>h.nodes().find(n=>n.type==='DropdownMenu').props.items;
  const sample={workspace:{key:'w-local'},title:'test',status:'idle'};
  items().find(i=>i.id==='labels').items.find(i=>i.id==='temporary').onSelect();h.render();
  assert.equal(h.query().where(sample),false);
  extra.labels=[];h.render();assert.equal(h.query().where(sample),true);
  assert.equal(items().find(i=>i.id==='labels').value,undefined);
 } finally {extraWorkspaces=[];}
});

test('drop into automatic project creates display membership and accepts another host',async()=>{
 const h=harness();await new Promise(r=>setImmediate(r));h.prefs.values.grouping='server-project';h.render();
 const move=()=>h.nodes().find(n=>n.type==='ConversationDragProvider').props.move;
 assert.equal(await move()({hostId:'remote',agentId:'chat'},{hostId:'local',groupId:null,projectKey:'p-local',projectTitle:'Local project'}),true);h.render();
 const folder=h.owner.values.groups.find(group=>group.projectKey==='p-local');assert.ok(folder);assert.equal(h.owner.values.assignments[0].groupId,folder.id);
 assert.equal(await move()({hostId:'local',agentId:'another'},{hostId:'local',groupId:folder.id,projectKey:'p-local',projectTitle:'Local project'}),true);h.render();assert.equal(h.owner.values.groups.filter(group=>group.projectKey==='p-local').length,1);assert.equal(h.owner.values.assignments.length,2);
});

test('loading color saves independently and reaches all effect previews and automatic branches',async()=>{
 const h=harness();await new Promise(r=>setImmediate(r));h.render();
 const display=()=>h.nodes().find(n=>n.type==='DropdownMenu').props.items.find(i=>i.id==='display');
 const content=display().items.find(i=>i.id==='loading-color').content;
 const purple=content.props.children[1].props.children.find(n=>n.props.accessibilityLabel==='Loading color: Purple');
 purple.props.onPress();await new Promise(r=>setImmediate(r));h.render();
 assert.equal(h.prefs.values.loadingColor,'#A78BFA');
 assert.ok(display().items.filter(i=>i.id.startsWith('loading-')&&i.preview).every(i=>i.preview.props.color==='#A78BFA'));
 h.nodes().find(n=>n.type==='DropdownMenu').props.items.find(i=>i.id==='grouping').items.find(i=>i.id==='server-project').onSelect();await new Promise(r=>setImmediate(r));h.render();
 assert.equal(h.nodes().find(n=>n.type==='AutomaticTree').props.conversationOptions.loadingColor,'#A78BFA');
});

test('collapse toggle restores the manual expansion snapshot on repeated cycles',async()=>{
 const h=harness();await new Promise(r=>setImmediate(r));h.render();
 h.press('Folder 原有分组');assert.equal(h.find('Folder 原有分组').props.accessibilityState.expanded,true);
 h.press('Collapse all');assert.equal(h.find('Folder 原有分组').props.accessibilityState.expanded,false);
 h.press('Restore expansion');assert.equal(h.find('Folder 原有分组').props.accessibilityState.expanded,true);
 h.press('Folder 原有分组');h.press('Collapse all');h.press('Restore expansion');assert.equal(h.find('Folder 原有分组').props.accessibilityState.expanded,false);
});


const localChat=()=>({hostId:'local',id:'chat',title:'Review',status:'idle',requiresAttention:false,attentionReason:null,workspace:{key:'w-local'},createdAt:'2026-11-10',lastActivityAt:'2026-11-10'});
test('linked projects retain native members in manual, server and project views without modifying saved membership',async()=>{
 const h=harness([localChat()]);await new Promise(r=>setImmediate(r));h.owner.values.groups.push({id:'project-g',projectKey:'p-local',name:'Linked project',agentIds:[]});h.render();
 const project=h.nodes().find(node=>node.type==='ProjectFolder');assert.ok(project);assert.deepEqual(project.props.foldersForHost('local').find(g=>g.id==='project-g').agentIds,['chat']);
 assert.deepEqual(h.owner.values.groups.find(g=>g.id==='project-g').agentIds,[]);
 for(const grouping of ['server','server-project','project']){h.prefs.values.grouping=grouping;h.render();const tree=h.nodes().find(node=>node.type==='AutomaticTree');assert.equal(tree.props.assignedConversations.has('local:chat'),true);assert.deepEqual(tree.props.foldersForHost('local').find(g=>g.id==='project-g').agentIds,['chat']);}
});
test('legacy manual move replaces an existing drag assignment instead of being overridden',async()=>{
 const h=harness([localChat()]);await new Promise(r=>setImmediate(r));h.owner.values.groups.push({id:'destination',name:'Destination',agentIds:[]});h.owner.values.assignments=[{hostId:'local',agentId:'chat',folderHostId:'local',groupId:'local-folder'}];h.render();h.press('Folder 原有分组');
 const row=h.nodes().find(node=>typeof node.type==='function'&&node.type.name==='ConversationRow');assert.ok(row);row.props.select('chat');h.render();h.press('Folder Destination');await new Promise(r=>setImmediate(r));h.render();
 assert.equal(h.owner.values.assignments.length,1);assert.equal(h.owner.values.assignments[0].groupId,'destination');
 assert.ok(h.nodes().some(node=>node.type==='ConversationDropTarget'&&node.props.destination.groupId==='destination'&&node.props.destination.beforeId==='chat'));
 assert.ok(!h.nodes().some(node=>node.type==='ConversationDropTarget'&&node.props.destination.groupId==='local-folder'&&node.props.destination.beforeId==='chat'));
});


test('stale folder editors preserve drafts and never overwrite another client', async()=>{
 const h=harness();await new Promise(r=>setImmediate(r));h.render();h.press('New folder');
 h.find('Folder name').props.onChangeText('My unsaved folder');h.render();
 h.owner.values.groups.push({id:'other-client',name:'Other client folder',agentIds:[]});h.owner.revision='2';h.render();
 h.press('Create');await new Promise(r=>setImmediate(r));h.render();
 assert.equal(h.find('Folder name').props.value,'My unsaved folder');
 assert.ok(h.nodes().some(n=>n.props.accessibilityRole==='alert'&&n.props.children.includes('another client')));
 assert.deepEqual(h.owner.values.groups.map(g=>g.name),['原有分组','Other client folder']);
 h.press('Cancel');h.press('New folder');h.find('Folder name').props.onChangeText('Fresh edit');h.render();h.press('Create');
 await new Promise(r=>setImmediate(r));h.render();assert.ok(h.owner.values.groups.some(g=>g.name==='Fresh edit'));
});

test('first drop beside or inside an unsaved project creates its metadata and preserves the source',async()=>{
 const h=harness();await new Promise(r=>setImmediate(r));h.render();const move=h.nodes().find(n=>n.type==='FolderDragProvider').props.move;
 const project={id:'project:p-local',projectKey:'p-local',name:'Project',agentIds:[]};
 assert.equal(await move({hostId:'local',groupId:'local-folder'},{hostId:'local',parentId:project.id,project}),true);h.render();
 assert.equal(h.owner.values.groups.find(g=>g.id==='local-folder').parentId,project.id);assert.equal(h.owner.values.groups.filter(g=>g.projectKey==='p-local').length,1);
});

test('manual controls preserve the source host when moving a foreign conversation',async()=>{
 const foreign={...localChat(),hostId:'remote'};const h=harness([foreign]);await new Promise(r=>setImmediate(r));h.owner.values.groups[0].agentIds=['host-agent:["remote","chat"]'];h.owner.values.groups.push({id:'destination',name:'Destination',agentIds:[]});h.render();h.press('Folder 原有分组');
 const row=h.nodes().find(node=>typeof node.type==='function'&&node.type.name==='ConversationRow');assert.ok(row);row.props.select('chat');h.render();h.press('Folder Destination');await new Promise(r=>setImmediate(r));h.render();
 assert.equal(h.owner.values.assignments[0].hostId,'remote');assert.equal(h.owner.values.assignments[0].agentId,'chat');assert.equal(h.owner.values.assignments[0].groupId,'destination');
});
test('Move up stays inside its sibling list and cannot move a child above its parent',async()=>{
 const h=harness();await new Promise(r=>setImmediate(r));h.owner.values.groups.push({id:'a',parentId:'local-folder',name:'First',agentIds:[]},{id:'b',parentId:'local-folder',name:'Second',agentIds:[]});h.render();h.press('Folder 原有分组');
 const menuFor=name=>{const nodes=h.nodes(),folder=h.find('Folder '+name);const index=nodes.indexOf(folder);return nodes.slice(index).find(n=>n.props.accessibilityLabel==='⋮')};
 menuFor('First').props.onPress();h.render();h.nodes().filter(n=>n.props.accessibilityLabel==='Move up')[1].props.onPress();await new Promise(r=>setImmediate(r));h.render();assert.deepEqual(h.owner.values.groups.map(g=>g.id),['local-folder','a','b']);
 menuFor('First').props.onPress();h.render();menuFor('Second').props.onPress();h.render();h.nodes().filter(n=>n.props.accessibilityLabel==='Move up')[2].props.onPress();await new Promise(r=>setImmediate(r));h.render();assert.deepEqual(h.owner.values.groups.map(g=>g.id),['local-folder','b','a']);assert.equal(h.owner.values.groups.find(g=>g.id==='b').parentId,'local-folder');
});

test('folder plus saves a batch from multiple servers atomically and rejects stale pickers',async()=>{
 const h=harness();await new Promise(r=>setImmediate(r));h.prefs.values.grouping='server-project';h.render();
 const tree=()=>h.nodes().find(n=>n.type==='AutomaticTree');const add=tree().props.addConversations;
 assert.equal(await add([{hostId:'local',id:'same'},{hostId:'remote',id:'same'}],{hostId:'local',groupId:'local-folder'},'1'),true);h.render();
 assert.deepEqual(h.owner.values.assignments.map(a=>[a.hostId,a.agentId,a.groupId]),[['local','same','local-folder'],['remote','same','local-folder']]);
 h.owner.revision='2';h.render();const before=JSON.stringify(h.owner.values);assert.equal(await tree().props.addConversations([{hostId:'local',id:'other'}],{hostId:'local',groupId:'local-folder'},'1'),false);assert.equal(JSON.stringify(h.owner.values),before);
 h.owner.save=async()=>false;assert.equal(await tree().props.addConversations([{hostId:'local',id:'other'}],{hostId:'local',groupId:'local-folder'},'2'),false);assert.equal(JSON.stringify(h.owner.values),before);
});

test('dragging one project in the project view saves every project at its on-screen position', async () => {
 extraWorkspaces = [{ ref: { key: 'w-second', hostId: 'local' }, project: { key: 'p-second' }, projectDisplayName: 'Second project', labels: [], background: false }];
 try {
  const h = harness(); await new Promise(r => setImmediate(r)); h.prefs.values.grouping = 'project'; h.render();
  const move = h.nodes().find(n => n.type === 'FolderDragProvider').props.move;
  const project = key => ({ id: 'project:' + key, projectKey: key, name: key, agentIds: [] });
  assert.equal(await move({ hostId: 'local', groupId: 'project:p-second', project: project('p-second') }, { hostId: 'local', parentId: null, topLevel: false, siblingId: 'project:p-local', position: 'before', project: project('p-local') }), true);
  assert.deepEqual(h.owner.values.branchOrder, ['project:p-second','project:p-local','local-folder']);
  assert.deepEqual(h.owner.values.groups.map(g=>g.id),['local-folder']);
  assert.ok(h.owner.values.groups.every(g => !g.parentId));
 } finally { extraWorkspaces = []; }
});

test('dropping a conversation into a project keeps that project at its on-screen position', async () => {
 extraWorkspaces = [{ ref: { key: 'w-second', hostId: 'local' }, project: { key: 'p-second' }, projectDisplayName: 'Second project', labels: [], background: false }];
 try {
  const h = harness(); await new Promise(r => setImmediate(r)); h.prefs.values.grouping = 'project'; h.render();
  const move = h.nodes().find(n => n.type === 'ConversationDragProvider').props.move;
  assert.equal(await move({ hostId: 'local', agentId: 'another' }, { hostId: 'local', groupId: null, projectKey: 'p-local', projectTitle: 'Local project' }), true);
  assert.deepEqual(h.owner.values.groups.map(g => g.projectKey ?? g.id), ['local-folder', 'p-local']);
  assert.equal(h.owner.values.groups[1].nativePosition, true);
  assert.equal(h.owner.values.assignments.at(-1).groupId, h.owner.values.groups[1].id);
 } finally { extraWorkspaces = []; }
});
test('tablets in the app default to one-line titles like phones, and two lines in a narrow docked sidebar', async () => {
 const h = harness([], { compact: false, platform: 'android' }); await new Promise(r => setImmediate(r)); h.render();
 const titles = () => h.nodes().find(n => n.type === 'DropdownMenu').props.items.find(item => item.id === 'titles').value;
 const layout = size => { h.nodes().find(n => n.type === 'ScrollView' && n.props.onLayout).props.onLayout({ nativeEvent: { layout: size } }); h.render(); };
 assert.equal(titles(), 'Single line');
 layout({ width: 240, height: 800 }); assert.equal(titles(), 'Two lines');
 layout({ width: 320, height: 800 }); assert.equal(titles(), 'Single line');
});
test('a short sidebar switches default titles to one line; an explicit choice still wins', async () => {
 const h = harness(); await new Promise(r => setImmediate(r)); h.render();
 const titles = () => h.nodes().find(n => n.type === 'DropdownMenu').props.items.find(item => item.id === 'titles').value;
 assert.equal(titles(), 'Two lines');
 h.nodes().find(n => n.type === 'ScrollView' && n.props.onLayout).props.onLayout({ nativeEvent: { layout: { height: 400 } } }); h.render();
 assert.equal(titles(), 'Single line');
 h.nodes().find(n => n.type === 'ScrollView' && n.props.onLayout).props.onLayout({ nativeEvent: { layout: { height: 800 } } }); h.render();
 assert.equal(titles(), 'Two lines');
});

test('dragging one row preserves the sort preference and every other sibling through subsequent drops', async () => {
  const h = harness(['c', 'a', 'b', 'd'].map((id, index) => ({
    ...localChat(), id, title:id, lastActivityAt:new Date(Date.UTC(2026,10,10,12-index)).toISOString(),
  })));
  await new Promise(resolve => setImmediate(resolve));
  Object.assign(h.prefs.values, { sortBy:'activity', sortDirection:'desc' });
  let preferenceWrites = 0;
  h.prefs.save = async () => { preferenceWrites++; return false; };
  h.render();
  const rows = () => h.nodes().filter(n => n.type === 'ConversationDropTarget' && n.props.destination.beforeId).map(n => n.props.destination);
  const move = async (agentId, targetId, after = false) => {
    const target = rows().find(d => d.beforeId === targetId);
    assert.ok(target?.list);
    const saved = await h.nodes().find(n => n.type === 'ConversationDragProvider').props.move({hostId:'local',agentId}, {...target,after});
    h.render(); return saved;
  };
  assert.deepEqual(rows().map(d => d.beforeId), ['c','a','b','d']);
  assert.equal(await move('c','b',true),true);
  assert.deepEqual(rows().map(d => d.beforeId), ['a','b','c','d']);
  assert.equal(await move('b','d',true),true);
  assert.deepEqual(rows().map(d => d.beforeId), ['a','c','d','b']);
  assert.equal(await move('d','a'),true);
  assert.deepEqual(rows().map(d => d.beforeId), ['d','a','c','b']);
  assert.equal(preferenceWrites,0);
  assert.equal(h.prefs.values.sortBy,'activity');
  assert.equal(h.owner.values.assignments,undefined);
  h.owner.save = async () => false;
  assert.equal(await move('b','d'),false);
  assert.deepEqual(rows().map(d => d.beforeId), ['d','a','c','b']);
  assert.ok(h.nodes().some(n=>n.props.accessibilityRole==='alert'));
});


test('creating a host folder never materializes derived assignment members into saved organization',async()=>{
 const h=harness();await new Promise(r=>setImmediate(r));h.prefs.values.grouping='server-project';
 h.owner.values.assignments=[{hostId:'remote',agentId:'chat',folderHostId:'local',groupId:'local-folder'}];h.render();
 assert.equal(await h.nodes().find(n=>n.type==='AutomaticTree').props.createFolder('local','New folder'),true);h.render();
 assert.deepEqual(h.owner.values.groups.find(group=>group.id==='local-folder').agentIds,[]);
 assert.equal(h.owner.values.assignments.length,1);
});
test('editing folder metadata preserves the original membership behind a move', async () => {
  const h = harness();
  await new Promise(resolve => setImmediate(resolve));
  const original = h.owner.values.groups[0];
  original.agentIds = ['chat'];
  h.owner.values.groups.push({ id: 'other', name: 'Other', agentIds: [] });
  h.owner.values.assignments = [{ hostId: 'local', agentId: 'chat', folderHostId: 'local', groupId: 'other' }];
  h.render();
  h.press('⋮'); h.press('Rename');
  h.find('Folder name').props.onChangeText('Renamed'); h.render(); h.press('Save');
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(h.owner.values.groups.map(group => group.agentIds), [['chat'], []]);
  assert.equal(h.owner.values.groups[0].name, 'Renamed');
  h.prefs.values.grouping = 'server-project'; h.render();
  const tree = () => h.nodes().find(node => node.type === 'AutomaticTree').props;
  assert.deepEqual(tree().foldersForHost('local')[1].agentIds, ['chat']);
  await tree().folderAction('local', h.owner.values.groups[1], 'delete'); h.render();
  assert.deepEqual(tree().foldersForHost('local')[0].agentIds, ['chat']);
});

test('remote folder actions keep All hosts selected and edit only the remote document', async () => {
  const h = harness();
  await new Promise(resolve => setImmediate(resolve));
  h.prefs.values.grouping = 'server-project';
  h.extra.values.hosts.remote = { mode: 'folders', groups: [{ id: 'local-folder', name: 'Other', agentIds: [] }], ungroupedOrder: [] };
  h.extra.revision = 'remote-1';
  h.render();
  const tree = () => h.nodes().find(node => node.type === 'AutomaticTree').props;
  const remote = () => h.extra.values.hosts.remote.groups;
  for (const action of ['rename', 'child', 'delete']) {
    await tree().folderAction('remote', remote()[0], action); h.render();
    assert.deepEqual(tree().hosts.map(host => host.serverId), ['local', 'remote']);
    if (action === 'delete') break;
    h.find('Folder name').props.onChangeText(action); h.render();
    h.press(action === 'rename' ? 'Save' : 'Create');
    await new Promise(resolve => setImmediate(resolve)); h.render();
    assert.equal(remote().at(-1).name, action);
    if (action === 'child') assert.equal(remote()[1].parentId, 'local-folder');
  }
  assert.deepEqual(remote().map(group => group.name), ['child']);
  assert.deepEqual(h.owner.values.groups.map(group => group.name), ['原有分组']);
});

test('local changes do not discard assignments while remote settings are loading', async () => {
  const h = harness();
  await new Promise(resolve => setImmediate(resolve));
  const pending = { hostId: 'local', agentId: 'kept', folderHostId: 'remote', groupId: 'there' };
  h.owner.values.assignments = [pending];
  h.extra.status = 'loading';
  h.prefs.values.grouping = 'server-project'; h.render();
  const target = { hostId: 'local', groupId: 'local-folder' };
  const move = h.nodes().find(node => node.type === 'ConversationDragProvider').props.move;
  assert.equal(await move({ hostId: 'local', agentId: 'a' }, target), true); h.render();
  const tree = () => h.nodes().find(node => node.type === 'AutomaticTree').props;
  assert.equal(await tree().addConversations([{ hostId: 'local', id: 'b' }], target, '1'), true); h.render();
  assert.deepEqual(h.owner.values.assignments.map(item => item.agentId), ['kept', 'a', 'b']);
  await tree().folderAction('local', h.owner.values.groups[0], 'delete');
  assert.deepEqual(h.owner.values.assignments, [pending]);
});

test('switching hosts during a manual move keeps the selected chat even when IDs match', async () => {
  const h = harness([localChat(), { ...localChat(), hostId: 'remote', workspace: { key: 'w-remote' } }]);
  await new Promise(resolve => setImmediate(resolve));
  h.extra.values.hosts.remote = { mode: 'folders', groups: [{ id: 'r', name: 'Remote', agentIds: [] }], ungroupedOrder: [] };
  h.render();
  const items = () => h.nodes().find(node => node.type === 'DropdownMenu').props.items;
  items().find(item => item.id === 'organize').onSelect(); h.render();
  const row = h.nodes().find(node => node.type?.name === 'ConversationRow');
  assert.equal(row.props.reference.hostId, 'local');
  row.props.select('chat'); h.render();
  items().find(item => item.id === 'hosts').items.find(item => item.id === 'remote').onSelect(); h.render();
  h.press('Folder Remote');
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(h.owner.values.assignments, [{ hostId: 'local', agentId: 'chat', folderHostId: 'remote', groupId: 'r' }]);
});

test('In progress heading opens a separate context menu without toggling the branch',async()=>{
  const h=harness([{...localChat(),status:'running'}]);
  await new Promise(resolve=>setImmediate(resolve));
  const render=()=>{
    h.render();
    const section=h.nodes().find(n=>n.type?.name==='ActiveSection');
    const heading=section.type(section.props).props.children[0];
    return heading.type(heading.props).props.children;
  };
  const [button,closed]=render();
  assert.equal(button.props.accessibilityLabel,'In progress · 1');
  assert.equal(closed,null);
  button.props.focusRef({measureInWindow:fn=>fn(8,140,300,28)});
  let prevented=false,stopped=false;
  button.props.onContextMenu({preventDefault(){prevented=true;},stopPropagation(){stopped=true;}});
  const [after,menu]=render();
  assert.ok(prevented&&stopped);
  assert.equal(after.props.accessibilityState.expanded,button.props.accessibilityState.expanded);
  assert.deepEqual(menu.props.anchor,{x:8,y:171,above:137});
  assert.deepEqual(menu.props.actions.map(a=>a.id),['toggle','status','settings']);
  menu.props.close();menu.props.actions[1].onSelect();h.render();
  assert.equal(h.nodes().find(n=>n.type==='TaskViews').props.mode,'status');
});

test('new folder opens a focused dialog without changing the search toolbar',async()=>{
 for(const layout of [{compact:false,platform:'web'},{compact:true,platform:'android'}]){
  const h=harness([],layout);await new Promise(r=>setImmediate(r));
  h.prefs.values.grouping='project';h.render();
  const heading=()=>h.nodes().find(n=>n.type?.name==='SectionLabel' && n.props.label==='Projects');
  assert.ok(h.find('Search conversations…'));
  const action=heading().props.children;
  assert.equal(action,h.find('New folder'));
  if(layout.compact)assert.ok(action.props.style.minHeight>=44);
  h.press('New folder');
  const dialog=h.find('New folder');
  assert.equal(dialog.type,'ActionDialog');assert.equal(dialog.props.open,true);
  assert.equal(dialog.props.title,'New folder');
  assert.equal(heading().props.children,h.find('Cancel'));
  const name=h.find('Folder name').props;
  assert.equal(name.editable,true);
  assert.equal(name.selectTextOnFocus,undefined);
  assert.equal(h.find('Create').props.disabled,true);
  name.onSubmitEditing();h.render();assert.equal(h.owner.values.groups.length,1);
  name.onChangeText('Plans');h.render();assert.equal(h.find('Create').props.disabled,false);
  h.press('Create');await new Promise(r=>setImmediate(r));h.render();
  assert.equal(h.owner.values.groups[0].name,'Plans');assert.equal(h.nodes().find(n=>n.type==='ActionDialog').props.open,false);
  h.press('New folder');assert.equal(h.find('Folder name').props.value,'');
  h.press('Cancel');assert.equal(heading().props.children,h.find('New folder'));
 }
});

test('touch search reaches collapsed chats, hides empty folders and keeps the previous layout',async()=>{
 const h=harness([localChat(),{...localChat(),hostId:'remote',workspace:{key:'w-remote'}}],{compact:true,platform:'android'});
 await new Promise(resolve=>setImmediate(resolve));h.owner.values.groups[0].agentIds=['chat'];h.render();
 const input=()=>h.find('Search conversations…').props;
 const rows=()=>h.nodes().filter(n=>n.type?.name==='ConversationRow').map(n=>n.props.reference.hostId);
 assert.equal(input().placeholder,'Search…');assert.equal(h.find('Folder 原有分组').props.accessibilityState.expanded,false);
 input().onChangeText('review');h.render();assert.deepEqual(rows(),['local']);
 assert.equal(h.find('Folder 原有分组'),undefined);assert.equal(h.find('New folder'),undefined);
 h.press('Select host 远端');assert.deepEqual(rows(),['remote']);
 input().onChangeText('no-match-123');h.render();assert.deepEqual(rows(),[]);
 assert.ok(h.nodes().some(n=>n.props.children==='No matching conversations'));
 h.press('Clear search');assert.ok(h.find('New folder'));h.press('Select host 本机');
 assert.equal(h.find('Folder 原有分组').props.accessibilityState.expanded,false);
});

test('touch search respects cross-server placement and includes the same IDs only once',async()=>{
 const h=harness([localChat(),{...localChat(),hostId:'remote',workspace:{key:'w-remote'}}],{compact:true,platform:'web'});
 await new Promise(resolve=>setImmediate(resolve));h.prefs.values.grouping='project';
 h.owner.values.assignments=[{hostId:'remote',agentId:'chat',folderHostId:'local',groupId:'local-folder'}];h.render();
 h.find('Search conversations…').props.onChangeText('Review');h.render();
 const rows=()=>h.nodes().filter(n=>n.type?.name==='ConversationRow').map(n=>n.props.reference.hostId).sort();
 assert.deepEqual(rows(),['local','remote']);h.press('Select host 本机');assert.deepEqual(rows(),['local','remote']);
 h.press('Select host 远端');assert.deepEqual(rows(),[]);h.press('Clear search');
 assert.ok(h.nodes().some(n=>n.type==='AutomaticTree'));
});

test('touch layouts use one view button in the search row and preserve all view actions',async()=>{
 for(const layout of [{compact:true,platform:'web'},{compact:true,platform:'android'},{compact:false,platform:'ios'}]){
  const h=harness([],layout);await new Promise(resolve=>setImmediate(resolve));h.render();
  assert.equal(h.nodes().some(n=>n.type==='ModeBar'),false);
  const open=()=>{
   const button=h.find('Switch view');assert.ok(button);assert.equal(button.props.style.height,44);
   button.props.focusRef.current={measureInWindow:f=>f(210,50,44,44)};
   h.press('Switch view');
   const menu=h.nodes().find(n=>n.type==='DropdownMenu'&&n.props.anchor);
   assert.deepEqual(menu.props.anchor,{right:254,top:98});return menu.props.items;
  };
  const choose=id=>{const item=open().find(i=>i.id===id);assert.ok(item);item.onSelect();h.render();assert.ok(!h.nodes().some(n=>n.type==='DropdownMenu'&&n.props.anchor));};
  choose('status');assert.equal(h.nodes().find(n=>n.type==='TaskViews').props.mode,'status');
  choose('relations');assert.equal(h.nodes().find(n=>n.type==='TaskViews').props.mode,'relations');
  choose('organize');assert.ok(h.find('New folder'));choose('collapse');
  assert.equal(h.find('Folder 原有分组').props.accessibilityState.expanded,false);
  choose('settings');assert.ok(h.nodes().some(n=>n.type==='LayoutEditor'));
 }
});

test('task views do not change grouping or ordering and make all hosts selectable in manual mode',async()=>{
  const h=harness();await new Promise(resolve=>setImmediate(resolve));h.render();
  const before=JSON.stringify([h.owner.values,h.extra.values,h.prefs.values]);
  const bar=()=>h.nodes().find(n=>n.type==='ModeBar').props;
  bar().change('status');h.render();
  const task=()=>h.nodes().find(n=>n.type==='TaskViews');
  assert.equal(task().props.mode,'status');assert.ok(h.find('All hosts'));
  h.press('Select host 远端');assert.equal(task().props.hostId,'remote');
  bar().change('relations');h.render();assert.equal(task().props.mode,'relations');
  h.press('All hosts');bar().change('organize');h.render();assert.equal(task(),undefined);
  assert.equal(JSON.stringify([h.owner.values,h.extra.values,h.prefs.values]),before);
});

test('sidebar shows workspace tags even without a server line and preserves room for the server and count',async()=>{
 const h=harness([localChat()]);await new Promise(r=>setImmediate(r));h.render();
 const row=h.nodes().find(n=>n.type?.name==='ConversationRow');
 function metadata(serverLabel,labels){
  const actions=row.type({...row.props,serverLabel});
  const body=actions.props.children(()=>{},labels);
  return body.props.children[0].props.children[1].props.children[1];
 }
 assert.equal(metadata(undefined,[]),false);
 const single=metadata(undefined,['feature']).props.children[1];
 assert.equal(single.props.children[1].props.children,'feature');
 const [server,tag]=metadata('Build',['design','a','b']).props.children;
 assert.equal(server.props.children,'Build');
 assert.equal(tag.props.accessibilityLabel,'Workspace labels: design, a, b');
 assert.equal(tag.props.children[1].props.numberOfLines,1);
 assert.deepEqual(tag.props.children[2].props.children,['+',2]);
});

test('selected chat leaves the title and server transparent over the full-width action row', async () => {
  for (const compact of [false, true]) {
    const h = harness([localChat()], {compact, platform:'web'});
    await new Promise(resolve => setImmediate(resolve));
    h.render();
    const row = h.nodes().find(n => n.type?.name === 'ConversationRow');
    const view = {...row.props.view, active:{agent:row.props.reference}, theme:{colors:{border:'#334455'}}};
    const actions = row.type({...row.props, view, selected:true, serverLabel:'Build · SSH'});
    assert.equal(actions.type, 'ConversationActions');
    const body = actions.props.children(() => {});
    assert.equal(body.props.style.backgroundColor ?? 'transparent', 'transparent');
    const button = body.props.children[0];
    assert.equal(button.props.accessibilityState.selected, true);
    assert.equal(button.props.style({pressed:false}).backgroundColor, 'transparent');
  }
});
