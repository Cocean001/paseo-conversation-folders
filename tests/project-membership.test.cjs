const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
function load(path, imports = {}) {
  const module = { exports: {} };
  const code = ts.transpileModule(fs.readFileSync(require.resolve(path), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.ReactJSX } }).outputText;
  new Function('require', 'exports', code)(name => imports[name], module.exports);
  return module.exports;
}
const policy = load('../shared/conversations.ts');
const model = load('../shared/model.ts');
function fixture({ options = {}, groups = [], agents = [], workspaces = [] } = {}) {
  const states = []; let cursor = 0, tree;
  const jsx = (type, props) => ({ type, props: props || {} });
  const queries = [];
  const context = { options: { ...policy.defaultConversationOptions, ...options }, foldersForHost: () => groups, unfiledOrder: () => [] };
  const imports = {
    './layout-context':{useControlRadius:()=>14},'./action-dialog':{ActionDialog:'ActionDialog'},'./i18n': { t: s=>s }, './view-state': { useViewState:()=>null, useBranchOpen:()=>[true,()=>{}] },
    './steady': {useSteadyList:list=>list}, './touch-drag':{useTouchDrag:()=>null},
    '../shared/activity':load('../shared/activity.ts'), '../shared/identity':{projectTile:()=>({letter:'P',color:'#555555'})},
    react: { useState(value) { const i = cursor++; if (!(i in states)) states[i] = value; return [states[i], next => { states[i] = typeof next === 'function' ? next(states[i]) : next; }]; }, useRef(value) { const i = cursor++; if (!(i in states)) states[i] = { current: value }; return states[i]; }, useEffect() {} },
    'react/jsx-runtime': { jsx, jsxs: jsx }, 'react-native': { View: 'View', Text: 'Text', Platform: {OS:'web'} },
    '@getpaseo/plugin/client': {
      useAgents(query) {
        queries.push(query);
        const rows = agents.filter(agent => (!query.hosts || query.hosts.includes(agent.hostId)) && (!query.where || query.where(agent)));
        if (query.orderBy) rows.sort(query.orderBy);
        if (!query.groupBy) return rows;
        const buckets = new Map();
        for (const row of rows) { const key = query.groupBy(row); if (!buckets.has(key)) buckets.set(key, { key, items: [] }); buckets.get(key).items.push(row); }
        return [...buckets.values()];
      },
      useWorkspaces(query) {
        const rows = workspaces.filter(workspace => (!query.hosts || query.hosts.includes(workspace.ref.hostId)) && (!query.where || query.where(workspace)));
        if (!query.groupBy) return rows.map(workspace => workspace.ref);
        const buckets = new Map();
        for (const workspace of rows) { const group = query.groupBy(workspace); if (Array.isArray(group) && !group.length) continue; const { key, title } = group; if (!buckets.has(key)) buckets.set(key, { key, title, items: [] }); buckets.get(key).items.push(workspace.ref); }
        return [...buckets.values()];
      },
      useWorkspace: reference => workspaces.find(workspace => workspace.ref.key === reference.key),
      useSettings: () => ({ status: 'ready', values: { projects: {} }, revision: '1', save() { throw Error('Initial display must not write settings'); } }),
    },
    './conversation-view': { ConversationViewContext:{Provider:'Provider'}, useConversationView: () => context }, './visuals': { FeedbackPressable: 'Button', Reveal: 'Reveal', ActionRow: 'ActionRow', BranchIcon: 'BranchIcon', Disclosure: 'Disclosure' },
    './web': { touchMenu:()=>false, bindRowContextMenu: () => () => {} }, '../shared/conversations': policy, '../shared/model': model, '../shared/status': { aggregateStates: () => ({ state: 'idle' }), conversationState: () => 'idle', quietSubtask:()=>false },
  };
  const module = { exports: {} };
  const code = ts.transpileModule(fs.readFileSync(require.resolve('../client/automatic-tree.tsx'), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.ReactJSX } }).outputText;
  new Function('require', 'exports', code + '\nexports.Projects=Projects;exports.ProjectBranch=ProjectBranch;exports.FolderBranch=FolderBranch;exports.ServerChats=ServerChats;')(name => imports[name] || {}, module.exports);
  const view = { active: {agent:null}, theme: { colors: {} }, layout: { compact: false, platform: 'web' } };
  function render(name, props = {}) { cursor = 0; tree = module.exports[name]({ view, row: agent => ({ type: 'Conversation', props: { agent } }), ...props }); return tree; }
  function walk(node) { return Array.isArray(node) ? node.flatMap(walk) : node && typeof node === 'object' ? [node, ...walk(node.props?.children)] : []; }
  const nodes = () => walk(tree);
  return { render, nodes, agents, workspaces, queries, context };
}
const workspace = (host, id, project = id) => ({ ref: { hostId: host, key: `${host}:${id}`, id }, project: { key: `${host}:${project}` }, projectDisplayName: project });
const agent = (host, id, workspaceId) => ({ hostId: host, id, key: `${host}:${id}`, title: id, status: 'idle', createdAt: '2026-01-01', lastActivityAt: '2026-01-01', workspace: { key: `${host}:${workspaceId}` } });

test('a folder containing a project or subfolder is not empty, even without direct chats', () => {
  const folder = {id:'later', name:'暂时不用', agentIds:[]};
  const child = {id:'air', name:'air', parentId:folder.id, agentIds:[]};
  const h = fixture();
  const show = groups => {
    h.render('FolderBranch', {group:folder, groups, hostId:'local'});
    return h.nodes().flatMap(n => n.type === 'Text' ? [n.props.children] : n.props.group ? [n.props.group.name] : []);
  };
  assert.deepEqual(show([folder]), ['Empty']);
  assert.deepEqual(show([folder,{...child,projectKey:'local:air'}]), ['air']);
  assert.deepEqual(show([folder,child]), ['air']);
  assert.deepEqual(show([folder,{...child,parentId:'other'}]), ['Empty']);
});

test('projects and servers with child folders omit the empty chat row', () => {
  const w = workspace('local','air');
  const h = fixture({workspaces:[w]});
  const empty = () => h.nodes().some(n => n.type === 'Text' && n.props.children === 'Empty');
  const props = {reference:w.ref,workspaceKeys:new Set([w.ref.key])};
  h.render('ProjectBranch',{...props,children:[]});assert.ok(empty());
  h.render('ProjectBranch',{...props,children:[{type:'Folder',props:{}}]});assert.equal(empty(),false);
  const server = fixture();
  for (const hasFolders of [true,false]) {
    server.render('ServerChats',{hostId:'local',hasFolders});
    assert.equal(server.nodes().some(n=>n.props.children==='Empty'),!hasFolders);
  }
});

test('time headings are opt-in and do not change the displayed order', () => {
  const w = workspace('local','mixed');
  const older = {...agent('local','old','mixed'),lastActivityAt:'2020-02-01T12:00:00Z'};
  const recent = {...agent('local','new','mixed'),lastActivityAt:new Date().toISOString()};
  const h = fixture({workspaces:[w],agents:[older,recent]});
  const show = () => {
    h.render('ProjectBranch',{reference:w.ref,workspaceKeys:new Set([w.ref.key])});
    return h.nodes().flatMap(n => n.type==='Conversation' ? n.props.agent.id : n.props.accessibilityRole==='header' ? n.props.children : []);
  };
  assert.deepEqual(show(),['new','old']);
  h.context.options = {...h.context.options,showTimeGroups:true};
  assert.deepEqual(show(),['Today','new','Older','old']);
  h.context.options = {...h.context.options,showTimeGroups:false};
  assert.deepEqual(show(),['new','old']);
});

test('a placed project does not reclaim chats moved to a folder on another host', () => {
  const w = workspace('local', 'main');
  const chats = [agent('local', 'moved', 'main'), agent('local', 'stays', 'main')];
  const state = { mode: 'folders', groups: [{ id: 'p', name: 'Main', projectKey: w.project.key, agentIds: [] }], ungroupedOrder: [] };
  const assignments = [{ hostId: 'local', agentId: 'moved', folderHostId: 'remote', groupId: 'r' }];
  const { groups } = model.withProjectMembers(state, 'local', [{ key: w.project.key, workspaceKeys: [w.ref.key] }], chats, assignments);
  const h = fixture({ workspaces: [w], agents: chats, groups });
  h.render('ProjectBranch', { reference: w.ref, workspaceKeys: new Set([w.ref.key]) });
  assert.deepEqual(h.nodes().filter(node => node.type === 'Conversation').map(node => node.props.agent.id), ['stays']);
  assert.equal(h.queries.at(-1).where(chats[0]), false, 'moved chat should not affect the project badge');
});

test('workspaces with no project stay visible in Unfiled and respect folder assignments', () => {
  const detached = { ...workspace('local', 'solo'), project: null, projectDisplayName: null };
  const h = fixture({ workspaces: [detached], agents: [agent('local', 'a', 'solo'), agent('local', 'b', 'solo')] });
  h.render('Projects', { hosts: ['local'], excluded: new Set(['local:b']) });
  assert.equal(h.nodes().filter(node => node.props.title === 'Unfiled').length, 1);
  assert.deepEqual(h.nodes().filter(node => node.type === 'Conversation').map(node => node.props.agent.id), ['a']);
  h.workspaces[0] = workspace('local', 'solo');
  h.render('Projects', { hosts: ['local'] });
  assert.equal(h.nodes().some(node => node.props.title === 'Unfiled'), false);
  assert.ok(h.nodes().some(node => node.props.reference?.key === 'local:solo'));
});

test('project order survives reversed host snapshots and the first explicit member', () => {
  const workspaces = ['Studio','Atlas','Orbit'].map(name=>workspace('local', name));
  const h=fixture({ workspaces });
  const show=()=>{
    h.render('Projects',{hosts:['local']});
    return h.nodes().filter(node=>node.props.reference).map(node=>node.props.reference.id);
  };
  assert.deepEqual(show(),['Atlas','Orbit','Studio']);
  workspaces.reverse();
  h.context.foldersForHost=()=>[{id:'saved',projectKey:'local:Orbit',name:'Orbit',nativePosition:true,agentIds:['moved']}];
  assert.deepEqual(show(),['Atlas','Orbit','Studio']);
  h.context.options.branchOrders={local:['project:local:Studio','project:local:Atlas','project:local:Orbit']};
  assert.deepEqual(show(),['Studio','Atlas','Orbit']);
});

test('new folders precede a mix of projects and folders until explicitly dragged', () => {
  const workspaces = ['Atlas','Orbit'].map(name => workspace('local', name));
  const folder = id => ({id,name:id,agentIds:[]});
  const groups = [folder('old')];
  const order = ['project:local:Orbit','old','project:local:Atlas'];
  const h = fixture({workspaces,groups,options:{branchOrders:{local:order}}});
  const show = () => {
    h.render('Projects',{hosts:['local'],projectOnly:true});
    return h.nodes().flatMap(n => n.props.reference?.id ?? n.props.group?.id ?? []);
  };
  const before = show();
  assert.deepEqual(before,['Orbit','old','Atlas']);
  groups.unshift({...folder('new'),leading:true,topLevel:true});
  assert.deepEqual(show(),['new',...before]);
  order.splice(2,0,'new');
  assert.deepEqual(show(),['Orbit','old','new','Atlas']);
  groups.unshift({...folder('next'),leading:true,topLevel:true});
  assert.deepEqual(show(),['next','Orbit','old','new','Atlas']);
});
