const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const mod = {exports:{}};
new Function('exports',ts.transpileModule(fs.readFileSync(require.resolve('../client/layout-motion.tsx'),'utf8'),{
  compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020},
}).outputText)(mod.exports);
const {createLayoutMotion,conversationMotionKey,folderMotionKey} = mod.exports;
function harness() {
  let next=0;
  const frames=new Map(), calls=[], media={matches:false};
  const motion=createLayoutMotion({
    matchMedia:()=>media,
    requestAnimationFrame(fn){frames.set(++next,fn);return next},
    cancelAnimationFrame(id){frames.delete(id)},
  });
  const row=(top,left=0)=>({
    top,left,
    getBoundingClientRect(){return {left:this.left,top:this.top,width:250,height:36}},
    animate(keyframes,options){
      const call={keyframes,options,cancelled:false,cancel(){this.cancelled=true},pause(){this.paused=true}};
      calls.push(call);return call;
    },
  });
  return {motion,row,calls,frames,media,flush(){for(const [id,fn] of [...frames]){frames.delete(id);fn()}}};
}
const success = async () => true;

test('one pre-paint commit moves the full distance and shifts siblings on the same clock',async()=>{
  const h=harness(),lead=h.row(100),other=h.row(136),still=h.row(600);
  h.motion.register('lead',lead);h.motion.register('other',other);h.motion.register('still',still);
  const saving=h.motion.move('lead',success,'#222',14);
  lead.top=500;lead.left=14;other.top=100;h.motion.commit();
  assert.equal(h.calls.length,2);
  assert.equal(h.calls[0].keyframes[0].transform,'translate3d(-14px, -400px, 0)');
  assert.equal(h.calls[0].keyframes[0].backgroundColor,'#222');
  assert.equal(h.calls[0].keyframes[0].borderRadius,'14px');
  assert.equal(h.calls[1].keyframes[0].transform,'translate3d(0px, 36px, 0)');
  assert.equal(h.calls[0].keyframes.at(-1).transform,'translate3d(0px, 0px, 0)');
  assert.deepEqual(h.calls[0].options,h.calls[1].options);
  assert.ok(h.calls[0].options.duration>=300 && h.calls[0].options.duration<=400);
  assert.ok(await saving);assert.equal(h.frames.size,0);h.motion.commit();assert.equal(h.calls.length,2);
  h.motion.cancel();assert.ok(h.calls.every(c=>c.cancelled));
});

test('same host project identity survives a new folder id, and a remounted row starts at its source',async()=>{
  const h=harness();
  const key=folderMotionKey({hostId:'a',groupId:'native',project:{projectKey:'p'}});
  assert.equal(key,folderMotionKey({hostId:'a',groupId:'saved',project:{projectKey:'p'}}));
  assert.notEqual(key,folderMotionKey({hostId:'b',groupId:'saved',project:{projectKey:'p'}}));
  assert.notEqual(key,conversationMotionKey('a','p'));
  const remove=h.motion.register(key,h.row(180));await h.motion.move(key,success,'#111');
  h.flush();assert.equal(h.calls.length,0);
  h.motion.register(key,h.row(60));remove();h.flush();
  assert.equal(h.calls[0].keyframes[0].transform,'translate3d(0px, 120px, 0)');
  assert.equal(h.frames.size,0);
});

test('quick reversal starts from the visible position rather than the old destination',async()=>{
  const h=harness(),row=h.row(50);h.motion.register('x',row);
  await h.motion.move('x',success,'#111');row.top=400;h.motion.commit();
  row.top=140;await h.motion.move('x',success,'#111');row.top=50;h.motion.commit();
  assert.ok(h.calls[0].cancelled);assert.ok(h.calls[0].paused);
  assert.equal(h.calls[1].keyframes[0].transform,'translate3d(0px, 90px, 0)');
  assert.ok(h.calls[1].options.duration < h.calls[0].options.duration);
  h.calls[1].onfinish();h.motion.cancel();assert.equal(h.calls[1].cancelled,false);
});

test('unsaved, cancelled and reduced-motion moves do not play, wait forever or lose the save',async()=>{
  const h=harness(),row=h.row(0);h.motion.register('x',row);
  assert.equal(await h.motion.move('x',async()=>false,'#111'),false);
  await assert.rejects(h.motion.move('x',async()=>{throw Error('offline')},'#111'));
  await h.motion.move('x',success,'#111');for(let i=0;i<10;i++)h.flush();assert.equal(h.frames.size,0);
  await h.motion.move('x',success,'#111');h.motion.cancel();row.top=100;h.flush();
  h.media.matches=true;let saves=0;
  await h.motion.move('x',async()=>{saves++;return true},'#111');row.top=200;h.motion.commit();
  assert.equal(saves,1);assert.equal(h.frames.size,0);assert.equal(h.calls.length,0);
  assert.notEqual(conversationMotionKey('local','same'),conversationMotionKey('remote','same'));
});

test('an expanded branch travels as one surface and never double-translates its children',async()=>{
  const h=harness(),header=h.row(200),child=h.row(236),branch=h.row(200),sibling=h.row(100);
  let mounted=false;
  branch.contains=element=>element===child||element===header;
  h.motion.register('project',header,()=>mounted?branch:header);
  h.motion.register('child',child);h.motion.register('other',sibling);
  mounted=true;
  await h.motion.move('project',success,'#111');
  header.top=100;branch.top=100;child.top=136;sibling.top=172;h.motion.commit();
  assert.equal(h.calls.length,2);
  assert.equal(h.calls[0].keyframes[0].transform,'translate3d(0px, 100px, 0)');
  assert.equal(h.calls[0].keyframes[1].backgroundColor,'#111');
  assert.equal(h.calls[1].keyframes[0].transform,'translate3d(0px, -72px, 0)');
});
