import { useRef, useState } from 'react';
import { Text, View } from 'react-native';
import { TextInput } from '@getpaseo/plugin/client/ui';
import { hues, linePalette, maxIndent, minIndent, parseIndent, relationshipColor } from '../shared/relationship-style';
import type { PluginSidebarViewProps } from '@getpaseo/plugin/client';
import type { SidebarLayout } from '../shared/settings';
import { controlRadius, conversationType, defaults } from './layout-context';
import { ActionDialog } from './action-dialog';
import { t } from './i18n';
import { FeedbackPressable as Button, Glyph, StatusMark } from './visuals';
import type { SidebarMode } from './view-state';

export { defaults, LayoutContext } from './layout-context';
const names = { organize:'Organize', status:'Status', relations:'Relations' };
export function ModeBar({view,mode,layout,change,settings,disabled,editing}: {
  view:PluginSidebarViewProps;mode:SidebarMode;layout:SidebarLayout;change(mode:SidebarMode):void;settings():void;disabled:boolean;editing:boolean;
}) {
  const c=view.theme.colors;
  const radius = controlRadius(layout.cornerRadius);
  const modes:SidebarMode[]=['organize'];
  if(layout.showStatus)modes.push('status');
  if(layout.showRelations)modes.push('relations');
  const height=view.layout.compact || view.layout.platform !== 'web' ? 44 : 30;
  return <View style={{flexDirection:'row',alignItems:'center',gap:4,marginBottom:5,minWidth:0}}>
    <View style={{flex:1,flexDirection:'row',gap:2,padding:2,borderWidth:1,borderColor:c.border,borderRadius:radius,minWidth:0}}>
      {modes.map(value=><Button key={value} theme={view.theme} cornerRadius={Math.max(0,radius-3)} accessibilityRole="tab" accessibilityLabel={t(names[value])}
        disabled={editing} accessibilityState={{selected:mode===value,disabled:editing}} onPress={()=>change(value)} hoverBackground={mode===value?c.border:c.surface1}
        style={{flex:1,minHeight:height,minWidth:0,alignItems:'center',justifyContent:'center',backgroundColor:mode===value?c.border:'transparent'}}>
        <Text selectable={false} numberOfLines={1} style={{fontSize:12,fontWeight:mode===value?'600':'400',color:mode===value?c.foreground:c.foregroundMuted}}>{t(names[value])}</Text>
      </Button>)}
    </View>
    <Button theme={view.theme} accessibilityRole="button" accessibilityLabel={t('Sidebar settings')} disabled={disabled} onPress={settings}
      style={{width:height+4,height:height+4,alignItems:'center',justifyContent:'center',opacity:disabled?0.5:1}}>
      <Glyph name="settings" size={16} color={c.foregroundMuted}/>
    </Button>
  </View>;
}

export function LayoutEditor({view,initial,revision,save,close}:{
  view:PluginSidebarViewProps;initial:SidebarLayout;revision:string;
  save(next:SidebarLayout,revision:string):Promise<boolean>;close():void;
}) {
  const [draft,setDraft] = useState(initial);
  const [indentText,setIndentText] = useState(String(initial.indent));
  const [radiusText,setRadiusText] = useState(String(initial.cornerRadius));
  const [focused,setFocused] = useState<'indent'|'cornerRadius'|null>(null);
  const original = useRef(revision);
  const pending = useRef(false);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState(false);
  const c = view.theme.colors;
  const height = view.layout.compact || view.layout.platform !== 'web' ? 44 : 32;
  const radius = /^[0-9]{1,2}$/.test(radiusText) && Number(radiusText)<=24 ? Number(radiusText) : null;
  const indent = parseIndent(indentText);
  const control = controlRadius(draft.cornerRadius);
  const valid = indent !== null && radius !== null;
  const patch = (change:Partial<SidebarLayout>) => setDraft(previous=>({...previous,...change}));
  const apply = async () => {
    if (pending.current || !valid) return;
    pending.current=true;setBusy(true);setError(false);
    try {
      if (revision!==original.current || !await save(draft,original.current)) {setError(true);return;}
      close();
    } catch {setError(true);} finally {pending.current=false;setBusy(false);}
  };
  const enabled = draft.lines !== 'off';
  const lastLines = useRef<SidebarLayout['lines']>(enabled ? draft.lines : 'color');
  const selectedColor = draft.lines === 'muted' ? 'muted' : draft.lineColor;
  const line = relationshipColor(draft,c,'mint');
  const labelStyle = {color:c.foreground,fontSize:13};
  const rowStyle = {flexDirection:'row',alignItems:'center',gap:8,minHeight:height} as const;
  const section = (title:string) => <Text style={{color:c.foregroundMuted,fontSize:12,fontWeight:'600'}}>{t(title)}</Text>;
  function choices<K extends 'fontSize'|'spacing'|'weight'>(label:string,key:K,values:readonly SidebarLayout[K][],labels?:string[]) {
    return <View style={rowStyle}>
      <Text style={{...labelStyle,flex:1}}>{t(label)}</Text>
      <View style={{flexDirection:'row',width:'65%',padding:3,gap:2,borderRadius:control,backgroundColor:c.surface1}}>
        {values.map((value,i)=>{
          const selected=draft[key]===value;
          const text=labels?t(labels[i]):String(value);
          return <Button key={String(value)} cornerRadius={Math.max(0,control-3)} theme={view.theme} accessibilityLabel={t(label)+' · '+text} accessibilityRole="radio" aria-checked={selected} accessibilityState={{checked:selected}}
            disabled={busy} onPress={()=>patch({[key]:value})} hoverBackground={c.border}
            style={{flex:1,flexDirection:'row',gap:5,minHeight:height===44?44:height-4,justifyContent:'center',alignItems:'center',backgroundColor:selected?c.border:'transparent'}}>
            {key==='weight' && <View style={{width:15,height:Number(value),borderRadius:2,backgroundColor:selected?line:c.foregroundMuted}}/>}
            <Text numberOfLines={1} style={{color:selected?c.foreground:c.foregroundMuted,fontWeight:selected?'600':'400',fontSize:13}}>{text}</Text>
          </Button>;
        })}
      </View>
    </View>;
  }
  function toggle(label:string,checked:boolean,change:()=>void) {
    return <Button theme={view.theme} accessibilityRole="switch" accessibilityLabel={t(label)} aria-checked={checked} accessibilityState={{checked}}
      disabled={busy} onPress={change} style={{...rowStyle,paddingHorizontal:3}}>
      <Text style={{flex:1,...labelStyle}}>{t(label)}</Text>
      <View style={{width:34,borderRadius:11,padding:3,alignItems:checked?'flex-end':'flex-start',backgroundColor:checked?c.accent:c.border}}>
        <View style={{width:15,height:15,borderRadius:8,backgroundColor:checked?c.accentForeground:c.foregroundMuted}}/>
      </View>
    </Button>;
  }
  const swatches = (['auto','muted',...hues] as const).map(value=>{
    const label = value==='auto'?'By task':value==='muted'?'Muted':linePalette[value].label;
    const color = value==='auto'||value==='muted' ? c.foregroundMuted : relationshipColor({lines:'color',lineColor:value},c,value);
    const checked = selectedColor===value;
    return <Button key={value} theme={view.theme} accessibilityLabel={t('Line color')+' · '+t(label)} accessibilityRole="radio" aria-checked={checked} accessibilityState={{checked}}
      disabled={busy} hoverBackground={c.surface1} onPress={()=>patch(value==='muted'?{lines:'muted'}:{lines:'color',lineColor:value})}
      style={{minWidth:32,minHeight:height+4,flex:1,alignItems:'center',justifyContent:'center'}}>
      <View style={{padding:3,borderWidth:2,borderRadius:17,borderColor:checked?c.foreground:'transparent'}}>
        <View style={{width:22,height:22,borderRadius:11,backgroundColor:color,flexDirection:'row',overflow:'hidden'}}>
          {value==='auto' && hues.map(hue=><View key={hue} style={{flex:1,backgroundColor:relationshipColor({lines:'color',lineColor:hue},c,hue)}}/>)}
        </View>
      </View>
    </Button>;
  });
  function pixels(key:'indent'|'cornerRadius') {
    const isRadius = key === 'cornerRadius';
    const min = isRadius ? 0 : minIndent;
    const max = isRadius ? 24 : maxIndent;
    const value = isRadius ? radius : indent;
    const update = (text:string) => {
      if(isRadius) setRadiusText(text); else setIndentText(text);
      const n = Number(text);
      if (/^[0-9]{1,2}$/.test(text) && n>=min && n<=max) patch({[key]:n});
    };
    function step(by:number) {
      const disabled=busy||(value!==null && (value+by<min||value+by>max));
      const label=isRadius?(by<0?'Decrease radius':'Increase radius'):(by<0?'Decrease indent':'Increase indent');
      return <Button theme={view.theme} cornerRadius={control} accessibilityRole="button" accessibilityLabel={t(label)} disabled={disabled}
        onPress={()=>update(String(Math.min(max,Math.max(min,(value??draft[key])+by))))}
        style={{minHeight:height,width:height+2,alignItems:'center',justifyContent:'center',opacity:disabled?0.35:1}}>
        <Glyph name={by<0?'Minus':'plus'} size={14} color={c.foreground}/>
      </Button>;
    }
    return <View style={{gap:4}}>
      <View style={rowStyle}>
        <View style={{flex:1,gap:2}}>
          <Text style={labelStyle}>{t(isRadius?'Corner radius':'Tree indentation')}</Text>
          {isRadius && <Text style={{fontSize:11,color:c.foregroundMuted}}>{t('0 = square · 24 = max')}</Text>}
        </View>
        <View style={{...rowStyle,gap:0,borderWidth:1,borderRadius:control,borderColor:value===null?c.statusDanger:focused===key?c.accent:c.border}}>
          {step(-1)}
          <TextInput accessibilityLabel={t(isRadius?'Radius in pixels':'Indent in pixels')} value={isRadius?radiusText:indentText} editable={!busy} selectTextOnFocus
            keyboardType="number-pad" onChangeText={update} onFocus={()=>setFocused(key)} onBlur={()=>setFocused(null)}
            style={{width:36,minWidth:0,minHeight:height,textAlign:'center',color:c.foreground,fontSize:14,paddingHorizontal:0,paddingVertical:3}}/>
          <Text style={{fontSize:11,color:c.foregroundMuted,paddingRight:5}}>px</Text>
          {step(1)}
        </View>
      </View>
      {value===null && <Text accessibilityRole="alert" style={{fontSize:12,color:c.statusDanger}}>{t('Enter a whole number from {0} to {1}.',min,max)}</Text>}
    </View>;
  }
  const preview = <View accessibilityLabel={t('Live preview')} style={{padding:10,marginBottom:view.layout.compact?0:12,borderRadius:draft.cornerRadius,borderWidth:1,borderColor:c.border,backgroundColor:c.surface1,gap:4}}>
    <Text style={{fontSize:11,color:c.foregroundMuted}}>{t('Live preview')} · {t('This device')}</Text>
    {['Review dashboard','Check mobile layout'].map((title,i)=><View key={title} style={{marginLeft:i*draft.indent,borderRadius:control,backgroundColor:i?'transparent':c.border,paddingHorizontal:7,flexDirection:'row',alignItems:'center',gap:8,paddingVertical:3+draft.spacing/2}}>
      {i===1 && enabled && <View style={{position:'absolute',left:-draft.indent/2,top:-6,bottom:6,width:draft.weight,borderRadius:2,backgroundColor:line,opacity:0.85}}/>}
      <StatusMark theme={view.theme} state={i?'permission':'running'}/>
      <View style={{flex:1}}><Text numberOfLines={1} style={{color:c.foreground,...conversationType(view,draft.fontSize)}}>{t(title)}</Text>
        {draft.showContext && <Text style={{color:c.foregroundMuted,fontSize:11}}>Atlas Web</Text>}
      </View>
    </View>)}
  </View>;
  const footer = <View style={{borderTopWidth:1,borderTopColor:c.border,paddingTop:10,marginTop:8,gap:6}}>
    {error && <Text accessibilityRole="alert" style={{color:c.statusDanger,fontSize:12}}>{t('Could not save. Close settings and try again.')}</Text>}
    <View style={{flexDirection:'row',gap:6,alignItems:'center'}}>
      <Button cornerRadius={control} theme={view.theme} accessibilityRole="button" disabled={busy} onPress={()=>{setDraft(defaults);setRadiusText(String(defaults.cornerRadius));setIndentText(String(defaults.indent));lastLines.current=defaults.lines;setError(false);}} style={{minHeight:height,justifyContent:'center',paddingHorizontal:5}}><Text style={{fontSize:13,color:c.foregroundMuted}}>{t('Reset')}</Text></Button>
      <View style={{flex:1}}/>
      <Button cornerRadius={control} theme={view.theme} accessibilityRole="button" disabled={busy} onPress={close} style={{minHeight:height,justifyContent:'center',paddingHorizontal:10}}><Text style={labelStyle}>{t('Cancel')}</Text></Button>
      <Button cornerRadius={control} theme={view.theme} accessibilityRole="button" accessibilityState={{busy,disabled:busy||!valid}} disabled={busy||!valid} hoverBackground={c.accent} onPress={()=>void apply()} style={{minHeight:height,justifyContent:'center',paddingHorizontal:15,backgroundColor:c.accent,opacity:valid?1:0.45}}><Text style={{fontSize:13,fontWeight:'600',color:c.accentForeground}}>{busy?t('Saving…'):t('Save')}</Text></Button>
    </View>
  </View>;
  const groupStyle = {borderTopWidth:1,borderTopColor:c.border,paddingTop:10,gap:5};
  return <ActionDialog view={view} radius={draft.cornerRadius} title={t('Sidebar settings')} open busy={busy} close={close} preview={preview} footer={footer}>
    <View style={{gap:6}}>
      {section('Appearance')}
      {pixels('cornerRadius')}
      {choices('Text size','fontSize',[13,14,16],['13','Default','16'])}
      {choices('Row spacing','spacing',[0,4,8],['Compact','Regular','Relaxed'])}
    </View>
    <View style={groupStyle}>
      {toggle('Relationship lines',enabled,()=>{
        if (enabled) lastLines.current=draft.lines;
        patch({lines:enabled?'off':lastLines.current});
      })}
      {enabled && <>
        <View style={{flexDirection:'row',alignItems:'center',justifyContent:'space-between'}}>
          <Text style={labelStyle}>{t('Line color')}</Text>
          <Text style={{fontSize:12,color:c.foregroundMuted}}>{t(selectedColor==='auto'?'By task':selectedColor==='muted'?'Muted':linePalette[selectedColor].label)}</Text>
        </View>
        <View style={{flexDirection:'row',flexWrap:'wrap'}}>{swatches}</View>
        {choices('Line width','weight',[1,2,3])}
      </>}
      {pixels('indent')}
    </View>
    <View style={groupStyle}>
      {section('Views')}
      {toggle('Show status view',draft.showStatus,()=>patch({showStatus:!draft.showStatus}))}
      {toggle('Show relations view',draft.showRelations,()=>patch({showRelations:!draft.showRelations}))}
      {toggle('Show task sources',draft.showContext,()=>patch({showContext:!draft.showContext}))}
      {toggle('Follow active conversation',draft.followActive,()=>patch({followActive:!draft.followActive}))}
    </View>
  </ActionDialog>;
}
