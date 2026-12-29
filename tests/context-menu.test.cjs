const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const ts=require('typescript');
const source=ts.transpileModule(fs.readFileSync(require.resolve('../client/context-menu.tsx'),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX}}).outputText;
const layoutContext={};
const layoutSource=ts.transpileModule(fs.readFileSync(require.resolve('../client/layout-context.ts'),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText;
new Function('require','exports',layoutSource)(name=>({react:{createContext:()=>({})},'react-native':{StatusBar:{currentHeight:24}},'../shared/settings':{sidebarLayout:{schema:{parse:()=>({})}}}})[name],layoutContext);
function harness(height=800,compact=false,nested=false,platform='web',cornerRadius=20,width=390,x=388){
 let cursor=0,states=[],closed=0,chosen=0,focused=[];
 const jsx=(type,props)=>({type,props});
 const imports={'./layout-context':layoutContext,react:{useContext:()=>({cornerRadius}),useEffect(){},useRef(value){const i=cursor++;if(!(i in states))states[i]={current:value};return states[i];}},'react/jsx-runtime':{jsx,jsxs:jsx},'react-native':{View:'View',ScrollView:'ScrollView',Text:'Text',Modal:'Modal',Pressable:'Pressable',Animated:{View:'AnimatedView'},useWindowDimensions:()=>({width,height})},'./visuals':{FeedbackPressable:'Button',Glyph:'Glyph',useMotion:()=>1}};
 const mod={exports:{}};new Function('require','exports',source)(name=>imports[name],mod.exports);
 const actions=[{id:'rename',label:'Rename',onSelect(){chosen++;}},{id:'disabled',label:'Unavailable',disabled:true,onSelect(){}},{id:'collapse',icon:'ChevronUp',separatorBefore:true,label:'Collapse',onSelect(){}}];
 let returned=0;
 if(nested)actions[0].submenu=true;
 cursor=0;const tree=mod.exports.ContextMenu({anchor:{x,y:799,above:nested?740:undefined},actions,
   parent:nested?{heading:{title:'Server',icon:'server'},actions:[{id:'display',label:'Settings',submenu:true,onSelect(){}}]}:undefined,
   heading:nested?{title:'Tabs',icon:'tabs'}:undefined,back:nested?{label:'Back',onPress:()=>returned++}:undefined,close(){closed++;},view:{layout:{compact,platform},theme:{colors:{}}}});
 const body=tree.props.children, menu=body.props.children[1],groups=(body.props.children[2]||menu).props.children[1].props.children,items=groups.map(g=>g.props.children[1]);
 items.forEach((item,i)=>item.props.focusRef({focus(){focused.push(i);}}));
 return{tree,body,menu,groups,items,focused,returned:()=>returned,closed:()=>closed,chosen:()=>chosen};
}
test('context menu clamps to viewport and keyboard skips disabled actions',()=>{
 const h=harness();assert.ok(h.menu.props.style.left+h.menu.props.style.width<=382);assert.ok(h.menu.props.style.top+h.menu.props.style.height<=792);
 h.tree.props.onShow();assert.deepEqual(h.focused,[0]);
 h.body.props.onKeyDown({key:'ArrowDown',preventDefault(){},stopPropagation(){}});assert.deepEqual(h.focused,[0,2]);
 h.body.props.onKeyDown({key:'Escape',preventDefault(){},stopPropagation(){}});assert.equal(h.closed(),1);
});
test('group dividers and nested icons fit a compact scrollable menu',()=>{
 const h=harness(140,true);
 assert.equal(h.menu.props.style.height,124);
 assert.equal(h.menu.props.children[1].type,'ScrollView');
 assert.deepEqual(h.groups.map(g=>!!g.props.children[0]),[false,false,true]);
 assert.equal(h.items[0].props.children[0].props.name,'Pencil');
 assert.equal(h.items[2].props.children[0].props.name,'ChevronUp');
 assert.equal(harness().menu.props.style.height,3*32+9+14);
 assert.equal(h.menu.props.style.borderRadius,20);
 assert.equal(h.items[0].props.cornerRadius,13);
 assert.equal(harness(800,false,true).menu.props.children[0].props.children.props.cornerRadius,13);
});
test('tab dropdown flips above the tab and keyboard can navigate a submenu without closing',()=>{
 const h=harness(800,false,true,'ios');
 assert.equal(h.menu.props.style.top + h.menu.props.style.height,740);
 const key=key=>h.body.props.onKeyDown({key,preventDefault(){},stopPropagation(){}});
 key('ArrowRight');assert.equal(h.chosen(),1);
 key('ArrowLeft');key('Escape');assert.equal(h.returned(),2);
 h.items[0].props.onPress();assert.equal(h.chosen(),2);assert.equal(h.closed(),0);
});
test('web Escape pops only one menu level across keydown and Modal keyup',()=>{
 const h=harness(780,false,true,'web');
 h.body.props.onKeyDown({key:'Escape',preventDefault(){},stopPropagation(){}});
 assert.equal(h.returned(),0);
 h.tree.props.onRequestClose();assert.equal(h.returned(),1);assert.equal(h.closed(),0);
});
test('phone menus stay within the viewport and native tablets use touch-sized single panels',()=>{
 for(const width of [320,390]){
  const h=harness(340,true,false,'web',20,width,299);
  assert.equal(h.menu.props.style.top+h.menu.props.style.height,332);
  assert.equal(h.menu.props.style.left,(width-h.menu.props.style.width)/2);
  assert.equal(h.items[0].props.style.height,44);
 }
 const tablet=harness(800,false,true,'ios',20,1024);
 assert.equal(tablet.items[0].props.style.height,44);assert.equal(tablet.body.props.children[2],false);
});
test('Android menus leave room for system navigation even after rotation',()=>{
 for(const [width,height] of [[360,640],[640,360],[360,200]]){
  const {style}=harness(height,true,false,'android',20,width).menu.props;
  assert.ok(style.top>=32 && style.top+style.height<=height-56);
 }
});
test('zero radius applies to the menu and hover surfaces without negative inner radii',()=>{
 for(const radius of [0,4,12,24]) {
  const h=harness(800,false,true,'web',radius);
  assert.equal(h.menu.props.style.borderRadius,radius);
  assert.equal(h.items[0].props.cornerRadius,Math.max(0,radius-7));
 }
});
test('a portrait anchor cannot put a menu below the new landscape viewport',()=>{
 for(const platform of ['ios','android','web']) {
  const h=harness(390,false,true,platform,20,844,201);
  const {top,height}=h.menu.props.style;
  assert.ok(top>=8 && top+height<=382);
 }
});
test('desktop flyout keeps the parent visible, flips at the edge, and collapses on small screens',()=>{
 for(const [width,x,left] of [[1147,78,false],[800,715,true],[500,160,false]]) {
  const h=harness(800,false,true,'web',20,width,x);
  const child=h.body.props.children[2];
  const a=h.menu.props.style, b=child.props.style;
  assert.equal(h.menu.props.accessibilityLabel,'Server');
  assert.equal(child.props.accessibilityLabel,'Tabs');
  assert.equal(a.borderRadius,b.borderRadius);
  assert.ok(left ? b.left+b.width<a.left : a.left+a.width<b.left);
  for(const panel of [a,b]) assert.ok(panel.left>=8 && panel.left+panel.width<=width-8 && panel.top+panel.height<=792);
 }
 for (const compact of [true,false]) {
  const h=harness(670,compact,true,'web',20,320,175);
  assert.equal(h.menu.props.accessibilityLabel,'Tabs');
  assert.equal(h.body.props.children[2],false);
 }
});
test('selecting a context action closes menu before executing action',()=>{
 const h=harness();h.items[0].props.onPress();assert.equal(h.closed(),1);assert.equal(h.chosen(),1);assert.equal(h.items[1].props.disabled,true);
});
