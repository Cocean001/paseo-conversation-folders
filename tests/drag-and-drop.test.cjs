const {test}=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const ts=require('typescript');
function element(){const events=new Map();return {events,style:{opacity:''},draggable:false,parentElement:null,contains:()=>false,addEventListener(name,fn){events.set(name,fn)},removeEventListener(name,fn){if(events.get(name)===fn)events.delete(name)}}}
function harness(){let cursor=0,states=[],effects=[],tree;const dom=element();const document=element();let moves=[];const context={current:{current:{hostId:'local',agentId:'a'}},lit:{current:null},async move(source,destination){moves.push({source,destination});return true}};
 const jsx=(type,props)=>({type,props});const react={createContext(){return {}},useContext(){return context},useRef(value){const i=cursor++;if(!(i in states))states[i]={current:value};return states[i]},useState(value){const i=cursor++;if(!(i in states))states[i]=value;return [states[i],v=>states[i]=typeof v==='function'?v(states[i]):v]},useEffect(fn){const i=cursor++;if(!(i in states)){states[i]=true;effects.push(fn)}}};
 react.useLayoutEffect=react.useEffect; const imports={'./touch-drag':{useTouchDrag:()=>null},'./steady':{useSteadyControl:()=>null},'./layout-motion':{conversationMotionKey:(h,a)=>h+':'+a},react,'react/jsx-runtime':{jsx,jsxs:jsx},'react-native':{View:'View',Platform:{OS:'web'}}};const mod={exports:{}};new Function('require','exports',ts.transpileModule(fs.readFileSync(require.resolve('../client/drag-and-drop.tsx'),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX}}).outputText)(name=>imports[name],mod.exports);
 let component,props,cleanup=[];const render=()=>{cursor=0;tree=component(props)};const mount=(name,p)=>{component=mod.exports[name];props=p;render();tree.props.ref.current=dom;globalThis.document=document;for(const effect of effects)cleanup.push(effect());delete globalThis.document};
 const transfer={types:['application/x-paseo-conversation-folder'],effectAllowed:'',dropEffect:'',data:{},getData(type){return this.data[type]||JSON.stringify({hostId:'local',agentId:'a'})},setData(type,value){this.data[type]=value}};let prevented=0;const event={dataTransfer:transfer,clientY:200,preventDefault(){prevented++},stopPropagation(){}};
 return {mount,render,dom,document,context,transfer,event,moves,prevented:()=>prevented,tree:()=>tree,cleanup:()=>cleanup.forEach(fn=>fn?.())};}
test('conversation drag starts with qualified identity and restores opacity when cancelled',()=>{const h=harness();h.mount('DragConversationRow',{source:{hostId:'remote',agentId:'x'},children:'chat'});assert.equal(h.dom.draggable,true);h.dom.events.get('dragstart')(h.event);assert.equal(h.transfer.effectAllowed,'move');assert.deepEqual(JSON.parse(h.transfer.data['application/x-paseo-conversation-folder']),{hostId:'remote',agentId:'x'});h.render();assert.equal(h.tree().props.style.opacity,0.5);h.dom.events.get('dragend')();assert.equal(h.context.current.current,null);h.render();assert.equal(h.tree().props.style.opacity,undefined);h.cleanup();assert.equal(h.dom.draggable,false);assert.equal(h.dom.events.size,0)});
test('folder targets accept remote hosts, clear cancelled feedback and commit once',async()=>{const h=harness();h.mount('ConversationDropTarget',{destination:{hostId:'local',groupId:'folder'},view:{theme:{colors:{surface2:'hover'}}},children:'folder'});h.context.current.current.hostId='remote';h.dom.events.get('dragover')(h.event);assert.equal(h.prevented(),1);h.context.current.current.hostId='local';h.dom.events.get('dragenter')(h.event);h.render();assert.ok(h.tree().props.children[1]);h.document.events.get('dragend')();h.render();assert.equal(h.tree().props.children[1],null);h.dom.events.get('dragenter')(h.event);h.dom.events.get('drop')(h.event);await new Promise(r=>setImmediate(r));assert.equal(h.moves.length,1);assert.deepEqual(h.moves[0],{source:{hostId:'local',agentId:'a'},destination:{hostId:'local',groupId:'folder'}});h.dom.events.get('drop')(h.event);assert.equal(h.moves.length,1);h.cleanup();assert.equal(h.dom.events.size,0);assert.equal(h.document.events.size,0)});

test('failed asynchronous conversation drops clear busy feedback and do not reject unhandled',async()=>{
 const h=harness();h.context.move=async()=>{throw Error('Disconnected')};h.mount('ConversationDropTarget',{destination:{hostId:'local',groupId:'folder'},view:{theme:{colors:{}}},children:'folder'});h.dom.events.get('drop')(h.event);await new Promise(r=>setImmediate(r));h.render();assert.equal(h.tree().props.accessibilityState.busy,false);h.cleanup();
});

test('lighting a drop marker switches off the one shown before, so a row never shares it with its branch',()=>{const h=harness();h.mount('ConversationDropTarget',{destination:{hostId:'local',groupId:'folder'},view:{theme:{colors:{}}},children:'folder'});let off=0;h.context.lit.current=()=>off++;h.dom.events.get('dragover')(h.event);assert.equal(off,1);const mine=h.context.lit.current;h.dom.events.get('dragover')(h.event);assert.equal(off,1);assert.equal(h.context.lit.current,mine);h.dom.events.get('dragleave')({relatedTarget:null});assert.equal(h.context.lit.current,null);h.cleanup();});

test('upper and lower halves preview and commit the same insertion edge', async () => {
  for (const [clientY, edge] of [[104, 'top'], [132, 'bottom']]) {
    const h = harness();
    h.dom.getBoundingClientRect = () => ({top:100, bottom:140});
    h.mount('ConversationDropTarget',{destination:{hostId:'local',groupId:'folder',beforeId:'b'},view:{theme:{colors:{}}},children:'row'});
    h.event.clientY = clientY;
    h.dom.events.get('dragover')(h.event); h.render();
    assert.equal(h.tree().props.children[1].props.style[edge],0);
    h.dom.events.get('drop')(h.event);
    assert.equal(!!h.moves[0].destination.after,edge === 'bottom');
    h.cleanup();
  }
});

test('dropping on the source never bubbles to a containing folder', () => {
  const h = harness(); let stopped = 0;
  h.event.stopPropagation = () => stopped++;
  h.mount('ConversationDropTarget',{destination:{hostId:'local',groupId:'folder',beforeId:'a'},view:{theme:{colors:{}}},children:'row'});
  h.dom.events.get('dragover')(h.event); h.dom.events.get('drop')(h.event);
  assert.equal(stopped,2); assert.equal(h.moves.length,0); assert.equal(h.transfer.dropEffect,'none');
  h.cleanup();
});
