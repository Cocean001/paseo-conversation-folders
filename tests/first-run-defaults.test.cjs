const {test}=require('node:test');
const assert=require('node:assert/strict');
const ts=require('typescript');
const z=require('zod');
const m={exports:{}};
const code=ts.transpileModule(require('node:fs').readFileSync(require.resolve('../shared/settings.ts'),'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2020,module:ts.ModuleKind.CommonJS}}).outputText;
new Function('require','exports',code)(name=>name==='@getpaseo/plugin'?{defineSettings:value=>value}:name==='zod'?{z}:name==='./relationship-style'?{minIndent:8,maxIndent:40}:undefined,m.exports);

test('structure syncs through the host while navigation and local appearance stay on each device',()=>{
 const {organization,hostOrganizations,displayPreferences,projectAppearance,pinnedConversations,sidebarTabs,viewState,serverTabs,sidebarLayout}=m.exports;
 for(const setting of [organization,hostOrganizations,displayPreferences,projectAppearance,pinnedConversations,sidebarTabs])assert.equal(setting.scope,'host',setting.id);
 for(const setting of [viewState,serverTabs,sidebarLayout])assert.equal(setting.scope,'device',setting.id);
});

test('new users start in project folders with server filter tabs hidden and no custom tabs',()=>{
 const display=m.exports.displayPreferences.schema.parse({});
 const tabs=m.exports.sidebarTabs.schema.parse({});
 assert.equal(display.grouping,'project');
 assert.equal(display.showTabs,false);
 assert.equal(display.showTimeGroups,false);
 assert.equal(m.exports.displayPreferences.schema.parse({showTimeGroups:true}).showTimeGroups,true);
 assert.deepEqual(tabs.tabs,[]);
 assert.equal(tabs.activeId,'all');
});

test('existing explicit grouping and tab preferences are never rewritten by new defaults',()=>{
 const old=m.exports.displayPreferences.schema.parse({grouping:'manual',showTabs:true});
 assert.equal(old.grouping,'manual');
 assert.equal(old.showTabs,true);
 const project=m.exports.displayPreferences.schema.parse({grouping:'server-project',showTabs:true});
 assert.equal(project.grouping,'server-project');
 assert.equal(project.showTabs,true);
});
