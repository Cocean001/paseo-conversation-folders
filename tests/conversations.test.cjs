const { test }=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const ts=require('typescript');
const mod={exports:{}};new Function('exports',ts.transpileModule(fs.readFileSync(require.resolve('../shared/conversations.ts'),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText)(mod.exports);
const {conversationOrder,matchesConversation,defaultConversationOptions:defaults}=mod.exports;
const agent=(id,title,createdAt,lastActivityAt,status='idle',requiresAttention=false,attentionReason=null)=>({id,hostId:'local',title,createdAt,lastActivityAt,status,requiresAttention,attentionReason});
const a=agent('a','Zeta','2026-01-01','2026-02-02');const b=agent('b','Alpha','2026-01-02','2026-02-01','running',true,'permission');
test('all sort modes honor direction and manual order',()=>{
 for(const [sortBy,sortDirection,expected] of [['activity','desc',['a','b']],['activity','asc',['b','a']],['created','desc',['b','a']],['title','asc',['b','a']],['title','desc',['a','b']],['manual','desc',['b','a']]])assert.deepEqual([a,b].sort(conversationOrder({...defaults,sortBy,sortDirection},['b','a'])).map(a=>a.id),expected);
});
test('status filters combine with case-insensitive title search',()=>{
 assert.equal(matchesConversation(a,{...defaults,search:' zEtA '}),true);assert.equal(matchesConversation(b,{...defaults,search:'Zeta'}),false);
 assert.equal(matchesConversation(a,{...defaults,filter:'running'}),false);assert.equal(matchesConversation(b,{...defaults,filter:'running'}),true);
 assert.equal(matchesConversation(b,{...defaults,filter:'attention',search:'ALP'}),true);assert.equal(matchesConversation(a,{...defaults,filter:'attention'}),false);
 assert.equal(matchesConversation({...a,status:'error'},{...defaults,filter:'errors'}),true);assert.equal(matchesConversation({...a,attentionReason:'error'},{...defaults,filter:'errors'}),true);
 assert.equal(matchesConversation({...a,status:'initializing'},{...defaults,filter:'running'}),true);
});

test('reorder survives filters and reload without changing another project or host', () => {
  const {conversationList, reorderList, rowId} = mod.exports;
  const refs = ['a','b','c','d'].map(id=>({hostId:'local',id}));
  const base = conversationList(refs,defaults,'local',null,'project');
  const id = x => rowId('local',x);
  const first = reorderList(base.list,[],id('d'),id('b'),false);
  const filtered = {key:base.list.key,ids:[id('d'),id('c')]};
  const second = reorderList(filtered,first,id('c'),id('d'),false);
  assert.deepEqual(second,['a','c','b','d'].map(id));
  const opts = JSON.parse(JSON.stringify({...defaults,rowOrders:{[base.list.key]:second}}));
  assert.deepEqual(conversationList(refs,opts,'local','new-metadata','project').rows.map(r=>r.id),['a','c','b','d']);
  assert.deepEqual(conversationList(refs,opts,'local',null,'other').rows,refs);
  assert.deepEqual(conversationList(refs,{...opts,sortBy:'title'},'local',null,'project').rows,refs);
  assert.deepEqual(reorderList(base.list,[],rowId('remote','b'),id('b'),true),[id('a'),id('b'),rowId('remote','b'),id('c'),id('d')]);
  assert.equal(reorderList(base.list,[],id('b'),id('c'),false),null);
});
