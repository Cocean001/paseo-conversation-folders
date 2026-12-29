const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');

const jsx = (type, props) => ({ type, props });
const react = { createContext: () => ({}), useContext: () => null, useRef: value => ({ current: value }), useState: value => [value, () => {}], useEffect() {} };
const mod = { exports: {} };
const code = ts.transpileModule(fs.readFileSync(require.resolve('../client/touch-drag.tsx'), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX } }).outputText;
new Function('require', 'exports', code)(name => ({ './steady': { useSteadyControl: () => null }, react, 'react/jsx-runtime': { jsx, jsxs: jsx }, 'react-native': { View: 'View', Text: 'Text', ScrollView: 'ScrollView', Platform: { OS: 'ios' } } })[name], mod.exports);
const { underFinger, edgeSpeed, createEngine } = mod.exports;
const tick = () => new Promise(resolve => setImmediate(resolve));
const node = (top, height) => ({ current: { measure: callback => callback(0, 0, 300, height, 0, top) } });

function setup() {
  const ghosts = [], locks = [], shown = [], commits = [];
  const engine = createEngine(node(0, 800), ghost => ghosts.push(ghost));
  const target = (name, top, height, accepts = () => true) => {
    engine.register({ node: node(top, height), show: position => shown.push([name, position]), resolve: (source, y) => accepts(source) ? { position: y < top + height / 2 ? 'before' : 'after', commit: async () => commits.push([name, source.kind]) } : null });
  };
  engine.attachScroll({ node: { current: { scrollTo() {} } }, metrics: { current: { offset: 0, content: 2000 } }, setLocked: locked => locks.push(locked) });
  return { engine, target, ghosts, locks, shown, commits };
}

test('targets under the finger come innermost first and collapsed ones never match', () => {
  const entries = [{ id: 'branch', rect: { top: 0, height: 400 } }, { id: 'row', rect: { top: 100, height: 40 } }, { id: 'hidden', rect: { top: 100, height: 0 } }];
  assert.deepEqual(underFinger(entries, 120).map(entry => entry.id), ['row', 'branch']);
  assert.deepEqual(underFinger(entries, 300).map(entry => entry.id), ['branch']);
});

test('auto-scroll runs only in the edge bands, toward the nearer edge, and is capped', () => {
  const viewport = { top: 100, height: 600 };
  assert.equal(edgeSpeed(400, viewport), 0);
  assert.ok(edgeSpeed(110, viewport) < 0);
  assert.ok(edgeSpeed(690, viewport) > 0);
  assert.equal(edgeSpeed(-500, viewport), -8);
  assert.ok(Math.abs(edgeSpeed(140, viewport)) < Math.abs(edgeSpeed(105, viewport)));
});

test('a long press released in place opens the row menu and moves nothing', async () => {
  const h = setup(); let menus = 0;
  h.target('row', 100, 40);
  h.engine.touchStart(120); h.engine.lift({ kind: 'conversation', value: { hostId: 'h', agentId: 'a' } }, 'Chat', () => menus++);
  h.engine.touchMove(124); h.engine.touchEnd(); await tick();
  assert.equal(menus, 1); assert.deepEqual(h.commits, []); assert.deepEqual(h.locks, [true, false]);
});

test('holding a non-draggable chat waits for release without opening on a scroll or cancel',()=>{
  const {engine}=setup();let opens=0;
  engine.touchStart(100);engine.holdMenu(()=>opens++);
  assert.equal(engine.holding(),true);assert.equal(opens,0);
  engine.touchEnd();engine.touchEnd();assert.equal(opens,1);
  engine.touchStart(100);engine.holdMenu(()=>opens++);engine.touchMove(130);engine.touchEnd();
  engine.touchStart(100);engine.holdMenu(()=>opens++);engine.cancel();engine.touchEnd();
  assert.equal(opens,1);assert.equal(engine.holding(),false);
});

test('a lifted row does not flash a ghost until moved, and never drops outside the viewport',async()=>{
  const h=setup();h.engine.attachScroll({node:node(100,200),metrics:{current:{offset:0,content:200}},setLocked(){}});
  h.target('below',320,45);h.engine.touchStart(145);
  h.engine.lift({kind:'conversation',value:{hostId:'h',agentId:'a'}},'Test');await tick();
  assert.deepEqual(h.ghosts,[]);h.engine.touchMove(334);await tick();
  assert.equal(h.ghosts.at(-1).label,'Test');h.engine.touchEnd();assert.deepEqual(h.commits,[]);
});

test('dragging drops on the innermost accepting target and clears its marker', async () => {
  const h = setup(); let menus = 0;
  h.target('project', 0, 400, source => source.kind === 'folder');
  h.target('conversation', 200, 40, source => source.kind === 'conversation');
  h.engine.touchStart(50); h.engine.lift({ kind: 'folder', value: { hostId: 'h', groupId: 'p' } }, 'Project', () => menus++);
  h.engine.touchMove(80); await tick();
  h.engine.touchMove(230); await tick();
  h.engine.touchEnd(); await tick();
  assert.equal(menus, 0);
  assert.deepEqual(h.commits, [['project', 'folder']]);
  assert.deepEqual(h.shown.at(-1), ['project', null]);
  assert.equal(h.ghosts.at(-1), null);
});

test('the exact source dims only once the pointer moves, then resets on release or cancel',async()=>{
 const h=setup(),a=[],b=[];
 const source={kind:'conversation',value:{hostId:'h',agentId:'1'}};
 const other={kind:'conversation',value:{hostId:'other',agentId:'1'}};
 h.engine.registerSource(source,x=>a.push(x));h.engine.registerSource(other,x=>b.push(x));
 h.engine.touchStart(120);h.engine.lift(source,'A');h.engine.touchEnd();assert.deepEqual(a,[]);
 h.engine.touchStart(120);h.engine.lift(source,'A');h.engine.touchMove(170);await tick();
 h.engine.touchMove(182);h.engine.cancel();assert.deepEqual(a,[true,false]);assert.deepEqual(b,[]);
 h.engine.touchStart(120);h.engine.lift(source,'A');h.engine.touchMove(190);await tick();h.engine.touchEnd();
 assert.deepEqual(a,[true,false,true,false]);assert.equal(h.ghosts.at(-1),null);
});

test('moving back over the original row cannot fall through into a containing folder',async()=>{
 const h=setup(),source={kind:'conversation',value:{hostId:'h',agentId:'a'}};
 h.target('folder',0,400);h.engine.register({node:node(100,40),show(){},isSource:s=>s.value.agentId==='a',resolve:()=>null});
 h.engine.touchStart(114);h.engine.lift(source,'A');h.engine.touchMove(210);await tick();
 h.engine.touchMove(122);h.engine.touchEnd();assert.deepEqual(h.commits,[]);
});

test('a cancelled touch neither drops nor opens the menu, and unlocks scrolling', async () => {
  const h = setup(); let menus = 0;
  h.target('row', 100, 40);
  h.engine.touchStart(120); h.engine.lift({ kind: 'conversation', value: { hostId: 'h', agentId: 'a' } }, 'Chat', () => menus++);
  h.engine.touchMove(200); await tick(); h.engine.cancel(); h.engine.touchEnd(); await tick();
  assert.equal(menus, 0); assert.deepEqual(h.commits, []); assert.equal(h.locks.at(-1), false);
});
