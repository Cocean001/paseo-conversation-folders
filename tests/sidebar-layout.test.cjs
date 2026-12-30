const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');

function load(file, imports) {
  const code = ts.transpileModule(fs.readFileSync(require.resolve(file), 'utf8'), { compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX } }).outputText;
  const mod = { exports: {} };
  new Function('require', 'exports', code)(name => { assert.ok(name in imports, name); return imports[name]; }, mod.exports);
  return mod.exports;
}

const style = load('../shared/relationship-style.ts', {});
const settings = load('../shared/settings.ts', {
  '@getpaseo/plugin': {defineSettings: s => s}, zod: require('zod'), './relationship-style':style,
});
const {schema} = settings.sidebarLayout;

test('sidebar type follows Paseo interface size and respects fixed conversation sizes', () => {
  const {groupType,sectionType,conversationType}=load('../client/layout-context.ts',{
    react:{createContext:()=>({})},'react-native':{},'../shared/settings':settings,
  });
  const web={layout:{platform:'web'},theme:{}};
  assert.deepEqual(groupType(web),{fontSize:13,lineHeight:16,fontWeight:'500'});
  assert.deepEqual(sectionType(web),{fontSize:12,lineHeight:16,fontWeight:'400'});
  assert.deepEqual(conversationType(web,14),{fontSize:14,lineHeight:20});
  const phone={layout:{platform:'android'},theme:{fontSize:{base:15,sm:13}}};
  assert.equal(groupType(phone).fontSize,13);
  assert.equal(conversationType(phone,14).fontSize,15);
  web.theme.fontSize={base:17,sm:15};
  assert.equal(groupType(web).fontSize,16);
  assert.equal(sectionType(web).fontSize,15);
  assert.deepEqual(conversationType(web,14),{fontSize:17,lineHeight:24});
  assert.equal(conversationType(web,13).fontSize,13);
  assert.equal(conversationType(web,16).fontSize,16);
});
const colors = {surface0:'#181818', foregroundMuted:'#888'};

test('device settings keep old presets and accept whole-pixel indentation within bounds', () => {
  assert.equal(schema.parse({}).indent, 18);
  for (const indent of [8,12,17,18,24,37,40]) {
    const next = schema.parse({indent, lines:'muted'});
    assert.equal(next.lineColor,'auto');
    assert.equal(next.indent,style.parseIndent(String(indent)));
    assert.equal(style.relationshipColor(next,colors,'pink'),colors.foregroundMuted);
  }
  for (const invalid of [7,41,10.5,'','1e1','-8','NaN','16px']) {
    assert.equal(schema.safeParse({indent:invalid}).success,false);
    assert.equal(style.parseIndent(String(invalid)),null);
  }
  assert.deepEqual(Array.from({length:5},(_,i)=>style.depthStep(27,i)),[27,27,26,0,0]);
});

test('group colors stay stable when reordered and fixed swatches adapt to light and dark themes', () => {
  const ids = ['local:a','remote:b','remote:c'];
  assert.deepEqual(ids.map(style.familyHue),[...ids].reverse().map(style.familyHue).reverse());
  for (const hue of style.hues) {
    const fixed = schema.parse({lineColor:hue});
    assert.equal(style.relationshipColor(fixed,colors,'amber'),style.linePalette[hue].dark);
    assert.equal(style.relationshipColor(schema.parse({}),colors,hue),style.linePalette[hue].dark);
    assert.equal(style.relationshipColor(fixed,{...colors,surface0:'rgb(250, 250, 250)'},'mint'),style.linePalette[hue].light);
  }
});

function editor() {
  const slots = [], saves = [];
  let cursor = 0;
  const jsx = (type,props) => ({type,props});
  const react = {
    createContext:()=>({}),
    useState(initial) {const i=cursor++; if (!(i in slots)) slots[i]=initial; return [slots[i],v=>{slots[i]=typeof v==='function'?v(slots[i]):v}];},
    useRef(value) {return slots[cursor++] ??= {current:value};},
  };
  const {LayoutEditor,defaults} = load('../client/sidebar-layout.tsx',{
    react, 'react/jsx-runtime':{jsx,jsxs:jsx, Fragment:'Fragment'},
    'react-native':{Text:'Text',View:'View'},'@getpaseo/plugin/client/ui':{TextInput:'Input'},
    '../shared/relationship-style':style, './layout-context':load('../client/layout-context.ts',{react,'react-native':{},'../shared/settings':settings}),
    './i18n':{t:s=>s}, './action-dialog':{ActionDialog:'Dialog'},
    './visuals':{FeedbackPressable:'Button',Glyph:'Glyph',StatusMark:'Status'},
  });
  const props = {view:{theme:{colors},layout:{compact:true}},initial:defaults,revision:'1',close(){},async save(next){saves.push(schema.parse(next));return true;}};
  function render() {
    cursor=0;
    const controls={};
    function visit(node) {
      if (Array.isArray(node)) return node.forEach(visit);
      if (!node?.props) return;
      const {children,footer,preview,accessibilityLabel}=node.props;
      if (accessibilityLabel) controls[accessibilityLabel]=node.props;
      else if (node.type==='Button') controls[children.props.children]=node.props;
      [children,footer,preview].forEach(visit);
    }
    visit(LayoutEditor(props));
    return controls;
  }
  return {render,saves};
}

test('swatches, line presets and custom steps preview together and only save on confirmation', () => {
  const {render,saves}=editor();
  assert.equal(Object.keys(render()).filter(k=>k.startsWith('Line color · ')).length,7);
  render()['Line color · Violet'].onPress();
  render()['Line width · 3'].onPress();
  render()['Relationship lines'].onPress();
  assert.equal(render()['Line color · Violet'],undefined);
  render()['Relationship lines'].onPress();
  assert.equal(render()['Line color · Violet'].accessibilityState.checked,true);
  render()['Indent in pixels'].onChangeText('41');
  assert.equal(render().Save.disabled,true);
  render().Save.onPress();
  assert.equal(saves.length,0);
  render()['Indent in pixels'].onChangeText('22');
  render()['Decrease indent'].onPress();
  const draft=render();
  assert.equal(draft['Indent in pixels'].value,'21');
  const child=draft['Live preview'].children[1][1];
  assert.equal(child.props.style.marginLeft,21);
  const line=child.props.children[0].props.style;
  assert.equal(line.width,3);
  assert.equal(line.backgroundColor,style.linePalette.violet.dark);
  assert.equal(saves.length,0);
  draft.Save.onPress();
  assert.deepEqual(saves,[schema.parse({lineColor:'violet',weight:3,indent:21})]);
});

test('square and rounded corners preview without saving and reject out-of-range input',()=>{
  const {render,saves}=editor();
  assert.equal(render()['Radius in pixels'].value,'20');
  for (const value of ['25','1.5','','-1']) {
    render()['Radius in pixels'].onChangeText(value);
    assert.equal(render().Save.disabled,true);
    render().Save.onPress();assert.equal(saves.length,0);
  }
  render()['Radius in pixels'].onChangeText('24');
  assert.equal(render()['Increase radius'].disabled,true);
  render()['Decrease radius'].onPress();
  assert.equal(render()['Live preview'].style.borderRadius,23);
  render()['Radius in pixels'].onChangeText('0');
  assert.equal(render()['Decrease radius'].disabled,true);
  assert.equal(render()['Live preview'].style.borderRadius,0);
  assert.equal(render().Save.cornerRadius,0);
  assert.equal(render().Cancel.cornerRadius,0);
  render().Save.onPress();assert.equal(saves[0].cornerRadius,0);
});

test('step buttons respect endpoints; reset clears invalid input and restores default swatch',()=>{
  const {render}=editor();
  render()['Indent in pixels'].onChangeText('40');
  assert.equal(render()['Increase indent'].disabled,true);
  render()['Indent in pixels'].onChangeText('8');
  assert.equal(render()['Decrease indent'].disabled,true);
  render()['Line color · Muted'].onPress();
  render()['Indent in pixels'].onChangeText('');
  render().Reset.onPress();
  assert.equal(render()['Indent in pixels'].value,'18');
  assert.equal(render()['Line color · By task'].accessibilityState.checked,true);
  assert.equal(render().Save.disabled,false);
});
