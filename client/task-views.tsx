import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Text, View } from 'react-native';
import type { AgentRef, PluginSidebarViewProps } from '@getpaseo/plugin/client';
import { queryTasks, type AgentIndex, type ConversationOptions, type IndexedAgent, type ProjectGroupEntry } from '../shared/conversations';
import type { SidebarLayout } from '../shared/settings';
import { depthStep, familyHue, relationshipColor } from '../shared/relationship-style';
import { statusGroups, taskForest, type TaskNode, type TaskState } from '../shared/task-tree';
import { t } from './i18n';
import { groupType } from './layout-context';
import { touchMenu } from './web';
import { useBranchOpen } from './view-state';
import { Disclosure, FeedbackPressable as Button, Glyph, Reveal } from './visuals';

const names: Record<TaskState, string> = {
  permission: 'Needs approval', error: 'Failed', updated: 'To review', running: 'Running', idle: 'Idle', closed: 'Ended',
};
type Props = {
  view: PluginSidebarViewProps;
  mode: 'status' | 'relations';
  layout: SidebarLayout;
  index: AgentIndex;
  options: ConversationOptions;
  hosts: readonly {serverId:string;label:string}[];
  hostId: string | null;
  projects: readonly ProjectGroupEntry[];
  row(ref: AgentRef, context?: string): ReactNode;
};
type Render = (agent: IndexedAgent) => ReactNode;

function tint(view: Props['view'], state: TaskState) {
  const c = view.theme.colors;
  return state === 'permission' ? c.statusWarning : state === 'error' ? c.statusDanger : state === 'updated' ? c.accent
    : state === 'running' ? c.statusSuccess : c.foregroundMuted;
}

function Section({ id, title, count, view, state, reveal, children }: {
  id:string; title:string; count:number; view:Props['view']; state?:TaskState; reveal?:string; children:ReactNode;
}) {
  const [open, setOpen] = useBranchOpen(id);
  const c = view.theme.colors;
  // Follow only a change in selection, never reopen a branch the user just folded.
  useEffect(() => { if (reveal && !open) setOpen(true); }, [reveal]);
  return <View style={{marginBottom:6}}>
    <Button theme={view.theme} accessibilityRole="button" accessibilityLabel={title + ' · ' + count}
      accessibilityState={{expanded:open}} onPress={() => setOpen(!open)}
      style={{flexDirection:'row',alignItems:'center',minHeight:touchMenu(view)?44:32,paddingHorizontal:7,gap:8}}>
      {state ? <View style={{width:7,height:7,borderRadius:4,backgroundColor:tint(view,state)}}/> : <Glyph name="subtask" size={14} color={c.foregroundMuted}/>}
      <Text numberOfLines={1} style={{flex:1,color:c.foreground,...groupType(view)}}>{title}</Text>
      <Text style={{fontSize:12,color:c.foregroundMuted}}>{count}</Text>
      <Disclosure open={open} color={c.foregroundMuted}/>
    </Button>
    <Reveal open={open}>{open && children}</Reveal>
  </View>;
}

function Family({ node, view, layout, depth, activePath, render, highlighted, line }: {
  line: string;
  node:TaskNode; view:Props['view']; layout:SidebarLayout; depth:number;
  activePath:ReadonlySet<string>; render:Render; highlighted:boolean;
}) {
  const [open,setOpen] = useBranchOpen('relation:' + node.agent.key);
  const c=view.theme.colors;
  const active = activePath.has(node.agent.key);
  const reveal = active && layout.followActive ? view.active.agent?.key : undefined;
  useEffect(() => { if (reveal && !open && node.children.length) setOpen(true); }, [reveal]);
  const urgent = node.urgent === 'permission' || node.urgent === 'error';
  const step = depthStep(layout.indent,depth);
  return <View style={{minWidth:0}}>
    <View style={{flexDirection:'row',alignItems:'center',minWidth:0}}>
      {node.children.length > 0 ? <Button theme={view.theme} accessibilityRole="button" accessibilityState={{expanded:open}}
        accessibilityLabel={t('Subtasks of {0}',node.agent.title || t('Untitled conversation'))}
        style={{width:touchMenu(view)?44:26,minHeight:touchMenu(view)?44:34,justifyContent:'center',alignItems:'center'}}
        onPress={()=>setOpen(!open)}><Disclosure open={open} color={urgent?tint(view,node.urgent):c.foregroundMuted}/></Button>
        : <View style={{width:touchMenu(view)?44:26,alignItems:'center'}}><Glyph name="subtask" size={13} color={line}/></View>}
      <View style={{flex:1,minWidth:0}}>{render(node.agent)}</View>
      {!!node.descendants && <Button theme={view.theme} accessibilityRole="button" accessibilityLabel={t('{0} subtasks',node.descendants)}
        accessibilityState={{expanded:open}} style={{minWidth:touchMenu(view)?44:26,minHeight:touchMenu(view)?44:32,alignItems:'center',justifyContent:'center'}} onPress={()=>setOpen(!open)}>
        <Text style={{color:urgent?tint(view,node.urgent):c.foregroundMuted,fontSize:12,fontWeight:'600'}}>{node.descendants}</Text>
      </Button>}
    </View>
    {node.children.length > 0 && <Reveal open={open}>
      {open && <View style={{marginLeft:step, minWidth:0}}>
        {layout.lines !== 'off' && step>0 && <View pointerEvents="none" style={{position:'absolute',left:-step/2,top:0,bottom:10,width:layout.weight,borderRadius:2,backgroundColor:line,opacity:highlighted?1:0.85}}/>}
        {node.children.map(child=><Family key={child.agent.key} node={child} line={line} depth={depth+1} view={view} layout={layout} render={render} highlighted={highlighted} activePath={activePath}/>)}
      </View>}
    </Reveal>}
  </View>;
}

function FamilyGroup({root,view,layout,render,activePath}:{root:TaskNode;view:Props['view'];layout:SidebarLayout;render:Render;activePath:ReadonlySet<string>}) {
  const [hover,setHover]=useState(false);
  const highlighted = hover || activePath.has(root.agent.key);
  return <View onPointerEnter={e=>{if(e.nativeEvent.pointerType==='mouse')setHover(true)}} onPointerLeave={()=>setHover(false)}
    style={{borderRadius:Math.round(layout.cornerRadius*0.7),backgroundColor:highlighted?view.theme.colors.surface1:'transparent',marginBottom:4}}>
    <Family node={root} line={relationshipColor(layout,view.theme.colors,familyHue(root.agent.key))} depth={0} view={view} layout={layout} render={render} highlighted={highlighted} activePath={activePath}/>
  </View>;
}

export function TaskViews({view,mode,layout,index,options,hosts,hostId,projects,row}:Props) {
  const agents = useMemo(()=>queryTasks(index,options,hostId),[index,options,hostId]);
  const projectNames = useMemo(()=>new Map(projects.flatMap(p=>p.items.map(w=>[w.key,p.title] as const))),[projects]);
  const hostNames = useMemo(()=>new Map(hosts.map(h=>[h.serverId,h.label])),[hosts]);
  const active = view.active.agent?.key;
  const render:Render = agent => {
    const context = layout.showContext ? [projectNames.get(agent.workspaceKey),hosts.length>1 && hostNames.get(agent.hostId)].filter(Boolean).join(' · ') : '';
    return row(agent.ref,context || undefined);
  };
  const forest=useMemo(()=>mode==='relations'?taskForest(agents):null,[mode,agents]);
  const path=useMemo(()=>{
    const keys=new Set<string>();
    let cursor=active?forest?.nodes.get(active):undefined;
    while(cursor){keys.add(cursor.agent.key);cursor=cursor.parent;}
    return keys;
  },[forest,active]);
  if (!agents.length) return <Text style={{padding:14,color:view.theme.colors.foregroundMuted,fontSize:13}}>{t('No matching conversations')}</Text>;
  if (!forest) return <>{statusGroups(agents).map(({state,items})=><Section key={state} id={'status:'+state} view={view}
    title={t(names[state])} count={items.length} state={state} reveal={layout.followActive && items.some(a=>a.key===active)?active:undefined}>
    {items.map(render)}
  </Section>)}</>;
  return <>
    {forest.families.length>0 && <Section id="relations:families" title={t('Linked tasks')} count={agents.length-forest.singles.length} view={view}
      reveal={layout.followActive && forest.families.some(root=>path.has(root.agent.key))?active:undefined}>
      {forest.families.map(root=><FamilyGroup key={root.agent.key} root={root} view={view} layout={layout} render={render} activePath={path}/>)}
    </Section>}
    {forest.singles.length>0 && <Section id="relations:single" title={t('Independent tasks')} count={forest.singles.length} view={view}
      reveal={layout.followActive && forest.singles.some(n=>n.agent.key===active)?active:undefined}>
      {forest.singles.map(node=>render(node.agent))}
    </Section>}
  </>;
}
