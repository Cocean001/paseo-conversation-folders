const {test}=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const ts=require('typescript');
function harness({layout={compact:false,platform:'web'},host='local',fail=false,unconfirmed=false,branch='main',dragging=false,pins=null,write,labels=['work'],children=()=> 'row'}={}) {
 const calls=[],toasts=[],effects=[],states=[];let cursor=0,tree;
 const jsx=(type,props)=>({type,props});const imports={
  './i18n':{t:(s,...a)=>s.replace(/\{(\d)\}/g,(_,i)=>String(a[i])),timeLabel:s=>s,useAppLanguage(){}},'./action-dialog':{ActionDialog:'ActionDialog'},'./pins':{usePins:()=>pins},'./web':{touchMenu:v=>v.layout.platform!=='web'||v.layout.compact,isSidebarDragging:()=>dragging,showConversationTooltip:()=>()=>{}},'../shared/activity':{activityTime:()=> 'now'},'./layout-context':{controlRadius:r=>Math.round(r*0.7)},react:{useContext:()=>({cornerRadius:20}),useState(initial){const i=cursor++;if(!(i in states))states[i]=initial;return[states[i],v=>states[i]=typeof v==='function'?v(states[i]):v]},useRef(v){const i=cursor++;if(!(i in states))states[i]={current:v};return states[i]},useEffect(fn){const i=cursor++;if(!(i in states)){states[i]=true;effects.push(fn)}}},
  'react/jsx-runtime':{jsx,jsxs:jsx},'react-native':{View:'View',Text:'Text'},'./context-menu':{ContextMenu:'ContextMenu'},'./visuals':{ActionRow:'ActionRow',FeedbackPressable:'Button',Glyph:'Glyph'},'../shared/host-context':{hostContext:'host'},'../shared/conversation-actions':{deleteConversation:'delete',renameConversation:'rename'},
  '@getpaseo/plugin/client/ui':{Modal:Object.assign('Modal',{Content:'Content'}),TextInput:'Input',useToast:()=>({show:(message,options)=>toasts.push({message,...options}),error:message=>toasts.push({message,variant:'error'})}),copyText:write??(async text=>calls.push(['copy',text]))},
  '@getpaseo/plugin/client':{useHosts:()=>[{serverId:'local',label:'MacBook'}],useRpc:contract=>contract==='host'?async()=>({hostId:'local'}):contract==='rename'?async input=>{calls.push(['rename-agent',input]);return {renamed:true,title:input.title}}:async input=>{calls.push(['delete',input]);},useAgent:()=>({title:'Test',workspace:{hostId:host,id:'workspace',kind:'workspace',key:'workspace-ref'}}),useWorkspace:()=>({name:'Workspace',directory:'/sample',branch,labels,pinned:false}),usePaseo:()=>({agents:{ref:ref=>({async setMetadata(){},async archive(){calls.push(['archive-agent',ref]);if(fail)throw Error('Source offline');return {archivedAt:'2026-11-11T00:00:00Z'}}})},workspaces:{ref:ref=>({async archive(){calls.push(['archive-workspace',ref]);return{error:null,archivedAt:unconfirmed?null:'2026-11-11T00:00:00Z'}},async setPinned(value){calls.push(['pin',ref,value])},async setTitle(value){calls.push(['rename',ref,value]);if(fail)throw Error('Source offline');return{title:unconfirmed?'wrong':value}},async setLabel(value,options){calls.push(['label',ref,value,options])}})}})}
 };
 const source=ts.transpileModule(fs.readFileSync(require.resolve('../client/conversation-actions.tsx'),'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2020,module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX}}).outputText;const m={exports:{}};new Function('require','exports',source)(n=>imports[n],m.exports);
 const reference={hostId:host,id:'test-id',kind:'agent',key:'test-ref'};
 const render=()=>{cursor=0;tree=m.exports.ConversationActions({reference,view:{active:{agent:null},theme:{colors:{}},layout,navigation:{openWorkspace:ref=>calls.push(['open',ref])}},children})};
 function walk(n,out=[]){if(Array.isArray(n))n.forEach(x=>walk(x,out));else if(n&&typeof n==='object'){out.push(n);walk(n.props?.children,out);if(n.type==='ActionRow')walk(n.props?.action,out)}return out}
 render();effects.forEach(fn=>fn());return{calls,toasts,reference,render,nodes:()=>walk(tree),action:id=>walk(tree).find(n=>n.type==='ContextMenu').props.actions.find(a=>a.id===id),find:label=>walk(tree).find(n=>n.props?.accessibilityLabel===label)};
}
const tick=()=>new Promise(r=>setImmediate(r));
test('archive waits for confirmation and routes to the conversation source host',async()=>{const h=harness({host:'remote'});await tick();h.render();h.action('archive-agent').onSelect();h.render();assert.deepEqual(h.calls,[]);const confirm=h.find('Confirm conversation action');confirm.props.onPress();confirm.props.onPress();await tick();h.render();assert.equal(h.calls.length,1);assert.deepEqual(h.calls[0],['archive-agent',h.reference]);assert.equal(h.action('delete-agent').disabled,true)});
test('deletion passes the confirmed exact ID and workspace archive remains a separate action',async()=>{const h=harness();await tick();h.render();assert.equal(h.action('delete-agent').disabled,false);h.action('delete-agent').onSelect();h.render();assert.deepEqual(h.calls,[]);h.find('Confirm conversation action').props.onPress();await tick();h.render();assert.deepEqual(h.calls[0],['delete',{hostId:'local',agentId:'test-id',confirmAgentId:'test-id'}]);h.action('archive-workspace').onSelect();h.render();h.find('Confirm conversation action').props.onPress();await tick();assert.equal(h.calls[1][0],'archive-workspace')});
test('archive failure keeps confirmation open and shows the actual error',async()=>{const h=harness({fail:true});await tick();h.render();h.action('archive-agent').onSelect();h.render();h.find('Confirm conversation action').props.onPress();await tick();h.render();assert.ok(h.nodes().some(n=>n.props?.accessibilityRole==='alert'&&n.props.children==='Source offline'));assert.ok(h.find('Confirm conversation action'))});

test('missing workspace archive confirmation stays visible as an error',async()=>{const h=harness({unconfirmed:true});await tick();h.render();h.action('archive-workspace').onSelect();h.render();h.find('Confirm conversation action').props.onPress();await tick();h.render();assert.ok(h.nodes().some(n=>n.props?.accessibilityRole==='alert'&&n.props.children==='The host did not confirm archiving the workspace. Try again.'));assert.ok(h.find('Confirm conversation action'))});

test('inline archive opens the same confirmation without archiving immediately',async()=>{const h=harness();await tick();h.render();h.find('Archive Test').props.onPress();h.render();assert.deepEqual(h.calls,[]);h.find('Confirm conversation action').props.onPress();await tick();assert.equal(h.calls[0][0],'archive-agent')});

test('conversation and workspace rename have separate targets and visible save/cancel controls',async()=>{const h=harness();await tick();h.render();h.action('rename-agent').onSelect();h.render();h.find('Conversation name').props.onChangeText('Renamed chat');h.render();h.find('Confirm conversation action').props.onPress();await tick();h.render();assert.deepEqual(h.calls[0],['rename-agent',{hostId:'local',agentId:'test-id',title:'Renamed chat'}]);h.action('rename').onSelect();h.render();h.find('Workspace name').props.onChangeText('Renamed workspace');h.render();h.find('Confirm conversation action').props.onPress();await tick();assert.equal(h.calls[1][0],'rename');assert.equal(h.calls[1][2],'Renamed workspace')});
test('rename cancellation writes nothing and failed confirmation retains the draft',async()=>{const h=harness({unconfirmed:true});await tick();h.render();h.action('rename').onSelect();h.render();h.find('Cancel conversation action').props.onPress();assert.equal(h.calls.length,0);h.action('rename').onSelect();h.render();h.find('Workspace name').props.onChangeText('Retry title');h.render();h.find('Confirm conversation action').props.onPress();await tick();h.render();assert.equal(h.find('Workspace name').props.value,'Retry title');assert.ok(h.nodes().some(n=>n.props?.accessibilityRole==='alert'))});


test('web editors hand focus to the dialog after the menu closes, not while mounting',async()=>{
 const h=harness();await tick();h.render();
 for(const [action,label] of [['rename-agent','Conversation name'],['rename','Workspace name'],['labels','New workspace label']]) {
  h.action(action).onSelect();h.render();
  const input=h.find(label).props;
  const dialog=h.nodes().find(n=>n.type==='ActionDialog').props;
  assert.equal(input.autoFocus,false);
  assert.equal(input.selectTextOnFocus,true);
  assert.ok(dialog.initialFocus);assert.equal(dialog.initialFocus,input.ref);
  h.find('Cancel conversation action').props.onPress();h.render();
 }
 h.action('archive-agent').onSelect();h.render();
 assert.equal(h.nodes().find(n=>n.type==='ActionDialog').props.initialFocus,undefined);
});

test('dialog reserves the entire host focus ring inside the scroll clip without shifting content',()=>{
 const code=ts.transpileModule(fs.readFileSync(require.resolve('../client/action-dialog.tsx'),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX}}).outputText;
 const jsx=(type,props)=>({type,props});const mod={};
 const imports={'./layout-context':{},react:{useContext:()=>({cornerRadius:20}),useSyncExternalStore:(_,snapshot)=>snapshot()},'./web':{keyboardInset:()=>120,viewportTop:()=>5},'@getpaseo/plugin/client/ui':{Modal:Object.assign(()=>{},{Content:'SheetContent'})},'react/jsx-runtime':{jsx,jsxs:jsx},'react-native':{Modal:'Modal',View:'View',Pressable:'Pressable',Text:'Text',ScrollView:'ScrollView'}};
 new Function('require','exports',code)(n=>imports[n],mod);
 let focused=0;
 const render=(initialFocus,compact=false)=>{
  const el=mod.ActionDialog({open:true,view:{theme:{colors:{}},layout:{platform:'web',compact}},initialFocus,children:'form',preview:'preview',footer:'save'});
  return el.type(el.props);
 };
 let closes=0;
 for(const layout of [{platform:'ios',compact:false},{platform:'android',compact:true}]){
  const open=busy=>mod.ActionDialog({open:true,view:{layout},title:'Name',busy,close(){closes++},children:'form',preview:'preview',footer:'save'});
  const sheet=open(false);assert.equal(sheet.props.children.type,'SheetContent');
  assert.deepEqual(sheet.props.children.props.children,['preview','form','save']);
  open(true).props.onOpenChange(false);sheet.props.onOpenChange(false);
 }
 assert.equal(closes,2);
 const mobile=render(null,true).props.children;
 assert.equal(mobile.props.style.paddingBottom,128);
 assert.equal(mobile.props.style.paddingTop,5);
 const panel=mobile.props.children[1].props.children;
 assert.deepEqual(panel.find(x=>x?.type==='ScrollView').props.children,['preview','form']);
 assert.equal(panel.at(-1),'save');
 const dialog=render({current:{focus(){focused++}}});
 assert.equal(focused,0);dialog.props.onShow();assert.equal(focused,1);
 const content=node=>node.props.children.props.children[1].props.children.find(n=>n?.type==='ScrollView').props;
 const {style,contentContainerStyle}=content(dialog);
 assert.ok(contentContainerStyle.padding>=4);
 assert.equal(style.margin+contentContainerStyle.padding,0);
 assert.equal(content(render()).contentContainerStyle.padding,0);
});

test('label editor rejects duplicate labels and uses the configured control radius without an empty tag row',async()=>{
 const h=harness({labels:['Review']});await tick();h.render();
 h.action('labels').onSelect();h.render();
 const input=()=>h.find('New workspace label').props;
 assert.equal(input().style.borderRadius,14);
 assert.equal(h.find('Remove label Review').props.accessibilityRole,'button');
 input().onChangeText('  Review ');h.render();
 assert.equal(h.find('Confirm conversation action').props.disabled,true);
 input().onSubmitEditing();await tick();assert.deepEqual(h.calls,[]);
 input().onChangeText('Feature');h.render();assert.equal(h.find('Confirm conversation action').props.disabled,false);
 const empty=harness({labels:[]});await tick();empty.render();empty.action('labels').onSelect();empty.render();
 const content=empty.nodes().find(n=>n.type==='ActionDialog').props.children[0];
 assert.equal(content.props.children[0],false);
});

test('Enter on an empty conversation name or label never submits', async () => {
 const h=harness();await tick();h.render();
 for(const [action,input] of [['rename-agent','Conversation name'],['labels','New workspace label']]) {
  h.action(action).onSelect();h.render();h.find(input).props.onChangeText('   ');h.render();
  assert.equal(h.find('Confirm conversation action').props.disabled,true);
  h.find(input).props.onSubmitEditing();await tick();h.render();
  assert.deepEqual(h.calls,[]);assert.ok(!h.nodes().some(n=>n.props?.accessibilityRole==='alert'));
  h.find('Cancel conversation action').props.onPress();h.render();
 }
});


test('source workspace tags propagate to the row when modified or removed',async()=>{
 const labels=['one'];let shown;
 const h=harness({host:'remote',labels,children:(_,tags)=>{shown=[...tags];return 'row'}});
 assert.deepEqual(shown,['one']);labels.push('two');h.render();assert.deepEqual(shown,['one','two']);
 labels.length=0;h.render();assert.deepEqual(shown,[]);
});

test('copy and native workspace navigation retain exact source-host targets', async()=>{
 const h=harness({host:'remote'});await tick();h.render();
 h.action('copy-path').onSelect();await tick();h.render();
 h.action('copy-branch').onSelect();await tick();h.render();
 assert.deepEqual(h.toasts,[{message:'Path copied',variant:'success',durationMs:1800},{message:'Branch name copied',variant:'success',durationMs:1800}]);
 h.action('open-workspace').onSelect();
 assert.deepEqual(h.calls,[['copy','/sample'],['copy','main'],['open',{hostId:'remote',id:'workspace',kind:'workspace',key:'workspace-ref'}]]);
 assert.equal(h.action('rename-agent').disabled,true);assert.equal(h.action('delete-agent').disabled,true);
});
test('copy feedback waits for the clipboard and never announces a failed or repeated write as successful',async()=>{
 let finish, writes=0;
 const h=harness({write:()=>new Promise((resolve,reject)=>{writes++; finish=reject;})});
 await tick();h.render();h.action('copy-path').onSelect();h.action('copy-path').onSelect();
 assert.equal(writes,1);assert.deepEqual(h.toasts,[]);
 finish(new Error('private clipboard details'));await tick();h.render();
 assert.deepEqual(h.toasts,[{variant:'error',message:'Could not copy path. Try again.'}]);
 assert.equal(h.action('copy-path').disabled,false);
 assert.equal(h.nodes().some(n=>n.props?.accessibilityRole==='alert'),false);
});
test('copy branch is unavailable when the source workspace has no branch', async()=>{
 const h=harness({branch:null});await tick();h.render();
 assert.equal(h.action('copy-branch').disabled,true);assert.equal(h.action('copy-path').disabled,false);
});

test('touch rows expose a direct menu without putting archive under the thumb',()=>{
 for(const layout of [{platform:'ios',compact:false},{platform:'android',compact:true},{platform:'web',compact:true}]){
  const h=harness({layout});const more=h.find('More actions · Test');assert.ok(more);
  assert.equal(more.props.style.width,44);assert.equal(more.props.style.minHeight,44);
  assert.equal(h.find('Archive Test'),undefined);
  more.props.focusRef.current={measureInWindow:f=>f(240,120,44,44)};more.props.onPress();h.render();
  assert.ok(h.nodes().find(n=>n.type==='ContextMenu').props.anchor);assert.deepEqual(h.calls,[]);
 }
});

test('long-press More cannot open a menu over an active sidebar drag',()=>{
 const h=harness({dragging:true});assert.doesNotThrow(()=>h.find('More actions for Test').props.onLongPress());h.render();assert.equal(h.nodes().find(n=>n.type==='ContextMenu').props.anchor,null);
});

test('conversation menu separates workspace, clipboard, archive and permanent deletion',()=>{
 const h=harness({pins:{isPinned:()=>false}});
 const actions=h.nodes().find(n=>n.type==='ContextMenu').props.actions;
 assert.deepEqual(actions.filter(a=>a.separatorBefore).map(a=>a.id),['open-workspace','copy-path','archive-agent','delete-agent']);
 assert.equal(actions.at(-1).id,'delete-agent');
 assert.equal(actions.at(-1).danger,true);
 assert.equal(actions[0].icon,'Pin');
});

test('pin conversation is the first menu item, follows the shared pin state, and reports a failed save',async()=>{
 const keys=new Set();const toggled=[];let ok=true;const pins={keys,isPinned:ref=>keys.has(ref.hostId+':'+ref.id),async toggle(ref){toggled.push(ref.id);if(ok)keys.has(ref.hostId+':'+ref.id)?keys.delete(ref.hostId+':'+ref.id):keys.add(ref.hostId+':'+ref.id);return ok;}};
 const h=harness({pins});const menu=()=>h.nodes().find(n=>n.type==='ContextMenu').props.actions;
 assert.equal(menu()[0].id,'pin-conversation');assert.equal(menu()[0].label,'Pin conversation');
 menu()[0].onSelect();await new Promise(r=>setImmediate(r));h.render();assert.deepEqual(toggled,['test-id']);assert.equal(menu()[0].label,'Unpin conversation');
 ok=false;menu()[0].onSelect();await new Promise(r=>setImmediate(r));h.render();assert.ok(h.nodes().some(n=>n.props&&n.props.accessibilityRole==='alert'));
});
