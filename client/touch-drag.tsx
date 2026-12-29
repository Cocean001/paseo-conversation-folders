import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { Animated, Platform, ScrollView, Text, View, type GestureResponderEvent, type ScrollViewProps } from 'react-native';
import type { PluginSidebarViewProps } from '@getpaseo/plugin/client';
import type { DragFolder } from './folder-drag';
import type { DragConversation } from './drag-and-drop';
import { useSteadyControl } from './steady';
import { Glyph, useMotion } from './visuals';
import { useControlRadius } from './layout-context';

/**
 * Touch drag for phones, where the browser drag API is missing (native app) or unusable (mobile Safari).
 * Long-press lifts a row; moving drags it, releasing in place runs the row's own long-press menu instead.
 * Drop targets reuse their desktop placement rules through resolve().
 */
export type TouchSource = { kind: 'folder'; value: DragFolder } | { kind: 'conversation'; value: DragConversation };
export type TouchPosition = 'before' | 'after' | 'inside';
export interface Rect { top: number; height: number }
export interface TouchDrop { position: TouchPosition; commit(): Promise<unknown> }
export interface TouchTarget {
  node: { current: unknown };
  isSource?(source:TouchSource):boolean;
  resolve(source: TouchSource, y: number, rect: Rect): TouchDrop | null;
  show(position: TouchPosition | null): void;
}
interface ScrollHandle { node: { current: { scrollTo?(options: { y: number; animated: boolean }): void } | null }; metrics: { current: { offset: number; content: number } }; setLocked(locked: boolean): void }
export interface TouchDragEngine {
  register(target: TouchTarget): () => void;
  registerSource(source:TouchSource, dim:(active:boolean)=>void):()=>void;
  attachScroll(handle: ScrollHandle): () => void;
  lift(source: TouchSource, label: string, fallback?: () => void): void;
  holdMenu(open: () => void): void;
}

/** Targets under the finger, innermost first, like DOM bubbling: the first one that accepts wins. */
export function underFinger<T extends { rect: Rect }>(entries: readonly T[], y: number): T[] {
  return entries.filter(entry => entry.rect.height > 0 && y >= entry.rect.top && y < entry.rect.top + entry.rect.height).sort((a, b) => a.rect.height - b.rect.height);
}

/** Auto-scroll speed in px per frame: zero in the middle, faster the deeper the finger is in an edge band.
 *  The band scales with the list, since phones may leave the sidebar only a few rows of height. */
export function edgeSpeed(y: number, viewport: Rect, band = Math.min(48, viewport.height / 8), max = 8) {
  const top = viewport.top + band, bottom = viewport.top + viewport.height - band;
  const depth = y < top ? y - top : y > bottom ? y - bottom : 0;
  return Math.round(max * Math.max(-1, Math.min(1, depth / band)));
}

type Measurable = { measure?(callback: (x: number, y: number, width: number, height: number, pageX: number, pageY: number) => void): void };
const measure = (node: unknown) => new Promise<Rect | null>(resolve => {
  const target = node as Measurable | null;
  if (!target?.measure) { resolve(null); return; }
  target.measure((_x, _y, _width, height, _pageX, pageY) => resolve(Number.isFinite(pageY) && Number.isFinite(height) ? { top: pageY, height } : null));
});
const touchY = (event: GestureResponderEvent) => {
  const native = event.nativeEvent as unknown as { pageY?: number; touches?: ArrayLike<{ pageY: number }>; changedTouches?: ArrayLike<{ pageY: number }> };
  return native.touches?.[0]?.pageY ?? native.changedTouches?.[0]?.pageY ?? native.pageY ?? 0;
};

const Context = createContext<TouchDragEngine | null>(null);
/** The touch engine when this layout drags by touch; null on desktop, where rows use the browser drag API. */
export const useTouchDrag = () => useContext(Context);

// Only animate the visual content. Drop geometry stays fixed even when the finger
// crosses the same row repeatedly or the list is auto-scrolling.
export function TouchDropPreview({position,accent,children}:{position:TouchPosition|null;accent:string;children:ReactNode}) {
  const radius=useControlRadius();
  const edge=useMotion(position==='before'?1:position==='after'?-1:0);
  const visible=useMotion(position?1:0);
  const last=useRef<TouchPosition>('inside');
  if (position) last.current=position;
  return <>
    <Animated.View style={{minWidth:0,transform:[
      {translateY:edge.interpolate({inputRange:[-1,1],outputRange:[-3,3]})},
      {scaleY:edge.interpolate({inputRange:[-1,0,1],outputRange:[0.94,1,0.94]})},
    ]}}>{children}</Animated.View>
    <Animated.View pointerEvents="none" style={{position:'absolute',left:2,right:2,opacity:visible,
      ...(last.current==='inside' ? {top:0,bottom:0,borderWidth:2,borderColor:accent,borderRadius:radius}
        : {height:3,borderRadius:Math.min(radius,2),backgroundColor:accent,...(last.current==='before'?{top:0}:{bottom:0})})}}/>
  </>;
}

type Ghost = {label:string;top:number};
const sourceId = (s:TouchSource) => JSON.stringify([s.kind,s.value.hostId,
  s.kind==='folder' ? s.value.groupId : s.value.agentId]);

export function TouchDragProvider({ enabled, view, children }: { enabled: boolean; view: PluginSidebarViewProps; children: ReactNode }) {
  const root = useRef<View>(null);
  const [label, setLabel] = useState<string | null>(null);
  const [visible, setVisible] = useState(false);
  const distance = useRef(new Animated.Value(0)).current;
  const reveal = useMotion(visible ? 1 : 0);
  const radius = useControlRadius();
  // Keep the card mounted through its fade. Pointer tracking itself must never lag
  // behind a finger or re-render the whole sidebar on every touchmove.
  useEffect(() => {
    if (!label || visible) return;
    const timer = setTimeout(() => setLabel(null),160);
    return () => clearTimeout(timer);
  },[label,visible]);
  const setGhost = (next:Ghost|null) => {
    if (next) {
      distance.setValue(Math.max(0,next.top-56));
      setLabel(next.label);
    }
    setVisible(!!next);
  };
  const steady = useSteadyControl();
  const steadyRef = useRef(steady); steadyRef.current = steady;
  const engine = useRef<ReturnType<typeof createEngine> | null>(null);
  if (!engine.current) engine.current = createEngine(root, setGhost, dragging => steadyRef.current?.(dragging));
  useEffect(() => () => engine.current?.cancel(), [enabled]);
  // Mobile Safari scrolls on touchmove unless a non-passive listener cancels it; React's touch listeners are passive.
  useEffect(() => {
    const element = root.current as unknown as { addEventListener?(type: string, handler: (event: { preventDefault(): void }) => void, options: { passive: boolean }): void; removeEventListener?(type: string, handler: (event: { preventDefault(): void }) => void): void } | null;
    if (Platform.OS !== 'web' || !enabled || !element?.addEventListener) return;
    const block = (event: { preventDefault(): void }) => { if (engine.current?.holding()) event.preventDefault(); };
    // A release after a long press must not synthesize a tap on the menu or the row under it.
    element.addEventListener('touchmove', block, { passive: false });
    element.addEventListener('touchend', block, { passive: false });
    return () => {
      element.removeEventListener?.('touchmove', block);
      element.removeEventListener?.('touchend', block);
    };
  }, [enabled]);
  const run = engine.current;
  const c = view.theme.colors;
  return <Context.Provider value={enabled ? run : null}>
    <View ref={root} collapsable={false} style={{ flex: 1, minWidth: 0, width: '100%' }}
      {...(enabled ? { onTouchStart: (event: GestureResponderEvent) => run.touchStart(touchY(event)), onTouchMove: (event: GestureResponderEvent) => run.touchMove(touchY(event)), onTouchEnd: () => run.touchEnd(), onTouchCancel: () => run.cancel() } : {})}>
      {children}
      {label && <Animated.View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
        style={{position:'absolute',top:0,left:12,right:12,minHeight:42,flexDirection:'row',alignItems:'center',gap:9,
          paddingHorizontal:13,borderRadius:radius,borderWidth:1,borderColor:c.accent,backgroundColor:c.surface1,
          opacity:reveal,transform:[{translateY:distance},{scale:reveal.interpolate({inputRange:[0,1],outputRange:[0.97,1]})}],
          shadowColor:'#000',shadowOpacity:0.16,shadowRadius:9,shadowOffset:{width:0,height:4},elevation:6}}>
        <Glyph name="GripVertical" size={15} color={c.foregroundMuted}/>
        <Text selectable={false} numberOfLines={1} style={{flex:1,color:c.foreground,fontSize:14,fontWeight:'500'}}>{label}</Text>
      </Animated.View>}
    </View>
  </Context.Provider>;
}

export function createEngine(root: { current: unknown }, setGhost: (ghost: { label: string; top: number } | null) => void, onDrag?: (dragging: boolean) => void) {
  const targets = new Set<TouchTarget>();
  const sources = new Map<string,(dim:boolean)=>void>();
  let entries: Array<{ target: TouchTarget; rect: Rect }> = [];
  let lift: { source: TouchSource; label: string; fallback?: () => void; startY: number; dragging: boolean } | null = null;
  let menu: { startY:number; open():void } | null = null;
  let current: { target: TouchTarget; drop: TouchDrop } | null = null;
  let scroll: ScrollHandle | null = null;
  let viewport: Rect | null = null;
  let rootTop = 0, rootReady = false, lastY = 0, speed = 0, generation = 0;
  let timer: ReturnType<typeof setInterval> | undefined;

  const hover = () => {
    if (!lift?.dragging) return;
    let next: typeof current = null;
    for (const entry of underFinger(entries, lastY)) {
      // The folder promotion strip is above the scroller. Conversations must stay inside it.
      if (lift.source.kind==='conversation' && viewport && (lastY < viewport.top || lastY >= viewport.top + viewport.height)) continue;
      if (!targets.has(entry.target)) continue;
      // A rejected self-drop must not reach an ancestor which accepts the same chat.
      if (entry.target.isSource?.(lift.source)) break;
      const drop = entry.target.resolve(lift.source, lastY, entry.rect);
      if (drop) { next = { target: entry.target, drop }; break; }
    }
    if (current && current.target !== next?.target) current.target.show(null);
    if (next && (current?.target !== next.target || current.drop.position !== next.drop.position)) next.target.show(next.drop.position);
    current = next;
  };
  const step = () => {
    const handle = scroll;
    if (!handle || !viewport || !speed) return;
    const metrics = handle.metrics.current;
    const next = Math.max(0, Math.min(Math.max(0, metrics.content - viewport.height), metrics.offset + speed));
    const delta = next - metrics.offset;
    if (!delta) return;
    handle.node.current?.scrollTo?.({ y: next, animated: false });
    metrics.offset = next;
    entries = entries.map(entry => ({ ...entry, rect: { ...entry.rect, top: entry.rect.top - delta } }));
    hover();
  };
  const stopScroll = () => { speed = 0; if (timer) clearInterval(timer); timer = undefined; };
  const finish = () => {
    generation++;
    stopScroll();
    current?.target.show(null);
    if (lift?.dragging) sources.get(sourceId(lift.source))?.(false);
    if (lift) onDrag?.(false);
    menu = null; current = null; entries = []; viewport = null; lift = null;
    scroll?.setLocked(false);
    setGhost(null);
  };
  const updateScroll = () => {
    speed = viewport ? edgeSpeed(lastY,viewport) : 0;
    if (speed && !timer) timer = setInterval(step,16);
    if (!speed) stopScroll();
  };
  const begin = async () => {
    const run = ++generation;
    const list = Array.from(targets);
    const [rects, frame] = await Promise.all([Promise.all(list.map(target => measure(target.node.current))), scroll ? measure(scroll.node.current) : Promise.resolve(null)]);
    if (run !== generation || !lift) return;
    entries = list.flatMap((target, index) => rects[index] ? [{ target, rect: rects[index]! }] : []);
    viewport = frame;
    hover();
    updateScroll();
  };
  return {
    registerSource(source:TouchSource, dim:(active:boolean)=>void) {
      const key=sourceId(source); sources.set(key,dim);
      return () => { if (sources.get(key)===dim) sources.delete(key); };
    },
    register(target: TouchTarget) { targets.add(target); return () => { targets.delete(target); if (current?.target === target) current = null; }; },
    attachScroll(handle: ScrollHandle) { scroll = handle; return () => { if (scroll === handle) scroll = null; }; },
    lifted: () => !!lift,
    holding: () => !!lift || !!menu,
    // Read-only rows (status, relations, pinned) have no drop target. A long press
    // must finish before presenting actions or the release can hit the first item.
    holdMenu(open: () => void) { menu = { startY:lastY, open }; },
    lift(source: TouchSource, label: string, fallback?: () => void) {
      lift = { source, label, fallback, startY: lastY, dragging: false };
      onDrag?.(true);
      scroll?.setLocked(true);
      rootReady = false;
      const session = lift;
      void measure(root.current).then(rect => {
        if (lift !== session) return;
        rootTop = rect?.top ?? 0; rootReady = true;
        if (lift.dragging) setGhost({ label, top: lastY - rootTop });
      });
    },
    touchStart(y: number) { if (lift || menu) finish(); lastY = y; },
    touchMove(y: number) {
      lastY = y;
      if (menu && Math.abs(menu.startY-y)>8) menu=null;
      if (!lift) return;
      if (!lift.dragging && Math.abs(y - lift.startY) > 8) {
        lift.dragging = true;
        sources.get(sourceId(lift.source))?.(true);
        void begin();
      }
      if (!lift.dragging) return;
      if (rootReady) setGhost({ label: lift.label, top: y - rootTop });
      hover();
      updateScroll();
    },
    touchEnd() {
      if (menu) { const open=menu.open; menu=null; open(); return; }
      if (!lift) return;
      const { dragging, fallback } = lift;
      if (dragging) hover();
      const drop = current?.drop;
      finish();
      if (!dragging) fallback?.();
      else if (drop) void drop.commit().catch(() => false);
    },
    cancel: finish,
  };
}

/** The sidebar scroller: locked while a row is lifted, and scrolled by the engine near its edges. */
export function TouchScrollView({ onScroll, onContentSizeChange, ...props }: ScrollViewProps & { children?: ReactNode }) {
  const engine = useTouchDrag();
  const node = useRef<ScrollView>(null);
  const metrics = useRef({ offset: 0, content: 0 });
  const [locked, setLocked] = useState(false);
  useEffect(() => engine?.attachScroll({ node: node as unknown as ScrollHandle['node'], metrics, setLocked }), [engine]);
  return <ScrollView {...props} ref={node} scrollEnabled={!locked && props.scrollEnabled !== false} scrollEventThrottle={16}
    onScroll={event => { metrics.current.offset = event.nativeEvent.contentOffset.y; onScroll?.(event); }}
    onContentSizeChange={(width, height) => { metrics.current.content = height; onContentSizeChange?.(width, height); }} />;
}
