import { LayoutContext, menuBounds } from './layout-context';
import { useContext, useEffect, useRef } from 'react';
import { Animated, Modal, Pressable, ScrollView, Text, View, useWindowDimensions } from 'react-native';
import type { PluginSidebarViewProps } from '@getpaseo/plugin/client';
import { FeedbackPressable, Glyph, useMotion } from './visuals';

export type MenuPoint = { x: number; y: number; above?: number };
export interface MenuAction {
  id: string; label: string; icon?: string; separatorBefore?: boolean;
  disabled?: boolean; danger?: boolean; submenu?: boolean; onSelect(): void;
}
const icons: Record<string, string> = {
  'rename-agent':'Pencil', 'open-workspace':'FolderOpen', rename:'Pencil', labels:'tag',
  'copy-path':'Copy', 'copy-branch':'GitBranch', 'archive-agent':'archive',
  'archive-workspace':'FolderArchive', 'delete-agent':'Trash2', delete:'Trash2',
  appearance:'Palette', child:'folderPlus', 'new-folder':'folderPlus', new:'MessageSquarePlus',
};
const dividerHeight = 9;
const menuPadding = 6;
const menuInset = menuPadding + 1; // Include the one-pixel border.
export const MENU_WIDTH = 232;

type MenuHeading = { title:string; detail?:string; icon:string };
export function ContextMenu({ anchor, actions, close, view, heading, back, parent }: {
  heading?: MenuHeading;
  parent?: {heading:MenuHeading; actions:readonly MenuAction[]};
  back?: { label:string; onPress():void };
  anchor: MenuPoint | null; actions: readonly MenuAction[]; close(): void; view: PluginSidebarViewProps;
}) {
  const { width, height } = useWindowDimensions();
  const bounds = menuBounds(view.layout.platform,height);
  const menuRadius = useContext(LayoutContext).cornerRadius;
  const rowRadius = Math.max(0,menuRadius - menuInset);
  const refs = useRef<Array<View | null>>([]);
  const scroll = useRef<ScrollView>(null);
  const index = useRef(0);
  const restore = useRef<{ focus?(): void } | null>(null);
  const progress = useMotion(anchor ? 1 : 0);
  const focus = (next: number) => {
    if (next < 0) return;
    index.current = next;
    refs.current[next]?.focus?.();
  };
  const first = () => focus(actions.findIndex(action => !action.disabled));
  useEffect(() => {
    if (!anchor) return;
    restore.current = (globalThis as unknown as { document?: { activeElement: { focus?(): void } | null } }).document?.activeElement ?? null;
    first();
    return () => { restore.current?.focus?.(); };
  }, [anchor]);
  const nested = !!back;
  const hoverTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  function cancelHover() {
    if (hoverTimer.current !== null) clearTimeout(hoverTimer.current);
    hoverTimer.current = null;
  }
  useEffect(() => cancelHover, [anchor,nested]);
  const previousLevel = useRef(nested);
  const gap = 6;
  const touch = view.layout.compact || view.layout.platform !== 'web';
  const wide = !touch && width >= 2 * MENU_WIDTH + gap + 16;
  const split = !!parent && wide;
  const childProgress = useMotion(split ? 1 : 0);
  useEffect(() => {
    if (previousLevel.current === nested) return;
    previousLevel.current = nested;
    scroll.current?.scrollTo({ y:0, animated:false });
    const parent = actions.findIndex(action => action.submenu && !action.disabled);
    if (!nested && parent >= 0) focus(parent); else first();
  }, [nested]);
  if (!anchor) return null;
  const c = view.theme.colors;
  const rowHeight = touch ? 44 : 32;
  const menuWidth = Math.min(view.layout.compact ? 304 : MENU_WIDTH, width - 16);
  const divided = (i:number) => i > 0 && actions[i].separatorBefore;
  const headingHeight = heading ? (touch ? 44 : 35) : 0;
  const listSize = (entries:readonly MenuAction[]) => entries.length * rowHeight +
    entries.filter((action,i)=>i>0 && action.separatorBefore).length * dividerHeight;
  const panelSize = (entries:readonly MenuAction[]) => Math.min(listSize(entries) + headingHeight + 2*menuInset, bounds.available);
  const contentHeight = listSize(actions);
  const menuHeight = panelSize(actions);
  const listHeight = menuHeight - headingHeight - 2 * menuInset;
  const root = split ? parent.actions : actions;
  const rootHeight = panelSize(root);
  const hasFlyout = wide && root.some(item=>item.submenu);
  const flyLeft = hasFlyout && anchor.x + 2*menuWidth + gap > width-8 && anchor.x >= menuWidth + gap + 8;
  const reserve = hasFlyout && !flyLeft ? menuWidth + gap : 0;
  const left = view.layout.compact ? (width-menuWidth)/2 : Math.max(8, Math.min(anchor.x, width - menuWidth - reserve - 8));
  const bottomLimit = height - rootHeight - bounds.bottom;
  const preferredTop = anchor.above !== undefined && anchor.y > bottomLimit && anchor.above >= rootHeight + bounds.top
    ? anchor.above - rootHeight : anchor.y;
  // A rotation can leave both anchor coordinates outside the new window.
  const top = Math.max(bounds.top,view.layout.compact ? bottomLimit : Math.min(preferredTop,bottomLimit));
  const subLeft = left + (flyLeft ? -1 : 1) * (menuWidth + gap);
  const triggerIndex = root.findIndex(action=>action.submenu);
  const triggerTop = top + listSize(root.slice(0,triggerIndex+1)) - rowHeight;
  const subTop = Math.max(8,Math.min(triggerTop,height - menuHeight - 8));
  function hover(action:MenuAction, child:boolean) {
    cancelHover();
    if (!wide || child || action.disabled) return;
    if (action.submenu && !split) hoverTimer.current = setTimeout(action.onSelect,120);
    if (!action.submenu && split && back) hoverTimer.current = setTimeout(back.onPress,160);
  }
  function keyboard(event: { key: string; preventDefault(): void; stopPropagation(): void }) {
    if (back && (event.key === 'ArrowLeft' || event.key === 'Escape')) {
      event.preventDefault(); event.stopPropagation();
      // RN Web's Modal also requests a close on Escape keyup. Only pop one level.
      if (event.key !== 'Escape' || view.layout.platform !== 'web') back.onPress();
      return;
    }
    if (event.key === 'ArrowRight' && actions[index.current]?.submenu && !actions[index.current].disabled) {
      event.preventDefault(); event.stopPropagation(); actions[index.current].onSelect(); return;
    }
    if (event.key === 'Escape' || event.key === 'Tab') { event.preventDefault(); event.stopPropagation(); close(); return; }
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault(); event.stopPropagation();
    let next = event.key === 'Home' ? -1 : event.key === 'End' ? actions.length : index.current;
    const direction = event.key === 'ArrowUp' || event.key === 'End' ? -1 : 1;
    for (let n = 0; n < actions.length; n++) {
      next = (next + direction + actions.length) % actions.length;
      if (actions[next].disabled) continue;
      if (contentHeight > listHeight) {
        const gaps = actions.slice(0,next+1).filter((_,i) => divided(i)).length;
        scroll.current?.scrollTo({ y: Math.max(0, next * rowHeight + gaps * dividerHeight - (listHeight - rowHeight)/2), animated:false });
      }
      focus(next); break;
    }
  }
  function panel(entries:readonly MenuAction[], heading:MenuHeading | undefined, left:number, top:number, menuHeight:number, child:boolean) {
    const active = child || !split;
    return <Animated.View key={child?'submenu':'main'} accessibilityRole="menu" accessibilityLabel={heading?.title ?? 'Row actions'} style={{ position: 'absolute', left, top, width:menuWidth, height:menuHeight,
        padding:menuPadding, borderRadius:menuRadius, borderWidth:1, borderColor:c.border, backgroundColor:c.surface1, opacity:child ? childProgress : progress,
        shadowColor:'#000', shadowOpacity:0.15, shadowRadius:10, elevation:4 }}>
        {heading && <View style={{height:headingHeight,borderBottomWidth:1,borderBottomColor:c.border,justifyContent:'center'}}>
          {back && !split ? <FeedbackPressable theme={view.theme} cornerRadius={rowRadius} hoverBackground={c.surface2} accessibilityRole="button" accessibilityLabel={back.label} onPress={back.onPress}
            style={{flex:1,flexDirection:'row',alignItems:'center',gap:10,paddingHorizontal:10}}>
            <Glyph name="ChevronLeft" size={15} color={c.foregroundMuted}/>
            <Text numberOfLines={1} style={{flex:1,fontWeight:'600',fontSize:12,color:c.foreground}}>{heading.title}</Text>
          </FeedbackPressable> : <View style={{flexDirection:'row',alignItems:'center',gap:10,paddingHorizontal:10}}>
            <Glyph name={heading.icon} size={15} color={c.foregroundMuted}/>
            <Text numberOfLines={1} style={{flex:1,fontWeight:'600',fontSize:12,color:c.foreground}}>{heading.title}</Text>
            {!!heading.detail && <Text style={{color:c.foregroundMuted,fontSize:11}}>{heading.detail}</Text>}
          </View>}
        </View>}
        <ScrollView ref={active ? scroll : undefined} keyboardShouldPersistTaps="handled" style={{flex:1}}>
          {entries.map((action,i) => <View key={action.id}>
            {i > 0 && action.separatorBefore && <View pointerEvents="none" style={{height:dividerHeight,justifyContent:'center',paddingHorizontal:6}}>
              <View style={{height:1,backgroundColor:c.border}}/>
            </View>}
            <FeedbackPressable theme={view.theme} cornerRadius={rowRadius} hoverBackground={c.surface2} focusRef={active ? node=>{refs.current[i]=node;} : undefined}
              aria-expanded={action.submenu ? split : undefined}
              onHoverIn={()=>hover(action,child)} onHoverOut={cancelHover}
              accessibilityRole="menuitem" accessibilityLabel={action.label} accessibilityState={{disabled:!!action.disabled}}
              disabled={action.disabled} onFocus={()=>{if(active)index.current=i;}} onPress={()=>{if(!action.disabled){cancelHover();if(!action.submenu)close();action.onSelect();}}}
              style={{backgroundColor:split && action.submenu ? c.surface2 : undefined,height:rowHeight,flexDirection:'row',alignItems:'center',paddingHorizontal:10,gap:10,opacity:action.disabled?0.45:1}}>
              <Glyph name={action.icon ?? icons[action.id] ?? 'menu'} size={15} color={action.danger?c.statusDanger:c.foregroundMuted}/>
              <Text selectable={false} numberOfLines={1} style={{flex:1,minWidth:0,fontSize:touch?15:13,color:action.danger?c.statusDanger:c.foreground}}>{action.label}</Text>
              {action.submenu && <Glyph name={flyLeft?'ChevronLeft':'chevron'} size={13} color={c.foregroundMuted}/>}
            </FeedbackPressable>
          </View>)}
        </ScrollView>
    </Animated.View>;
  }
  return <Modal transparent visible animationType="none" onShow={first} onRequestClose={back?.onPress ?? close}>
    <View style={{ flex: 1 }} {...{ onKeyDown: keyboard }}>
      <Pressable accessibilityLabel="Dismiss context menu" onPress={close} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} />
      {panel(root,split ? parent.heading : heading,left,top,rootHeight,false)}
      {split && panel(actions,heading,subLeft,subTop,menuHeight,true)}
    </View>
  </Modal>;
}
