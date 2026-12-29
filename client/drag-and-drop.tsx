import { useFolderMotion } from './folder-drag';
import { type createLayoutMotion, conversationMotionKey, type MotionElement } from './layout-motion';
import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Platform, View } from 'react-native';
import type { PluginSidebarViewProps } from '@getpaseo/plugin/client';
import { TouchDropPreview, useTouchDrag } from './touch-drag';
import { useSteadyControl } from './steady';
/** `from` is the list the row sits in, so a drop back into that list can be told apart from a move. */
export interface DragConversation { hostId: string; agentId: string; from?: { hostId: string; groupId: string | null; projectKey?: string } }
export interface ConversationDestination { hostId: string; groupId: string | null; beforeId?: string; beforeHostId?: string; after?: boolean; list?: import('../shared/conversations').RowList; projectKey?: string; projectTitle?: string }
const MIME = 'application/x-paseo-conversation-folder';
interface Transfer { types: readonly string[]; effectAllowed: string; dropEffect: string; setData(type: string, data: string): void; getData(type: string): string }
interface DragEvent { dataTransfer: Transfer; clientY: number; relatedTarget?: unknown; preventDefault(): void; stopPropagation(): void }
interface Element { ownerDocument?: Element; style: { opacity: string }; setAttribute?(name:string,value:string): void; removeAttribute?(name:string): void; draggable: boolean; addEventListener(type: string, handler: (event: DragEvent) => void): void; removeEventListener(type: string, handler: (event: DragEvent) => void): void; contains(node: unknown): boolean; parentElement: Element | null; scrollHeight: number; clientHeight: number; scrollTop: number; getBoundingClientRect(): { top: number; bottom: number } }
const DragContext = createContext<{ current: { current: DragConversation | null }; lit: { current: (() => void) | null }; move(source: DragConversation, destination: ConversationDestination): Promise<boolean>; motion?: ReturnType<typeof createLayoutMotion> } | null>(null);
export function ConversationDragProvider({ children, move }: { children: ReactNode; move(source: DragConversation, destination: ConversationDestination): Promise<boolean> }) {
  const current = useRef<DragConversation | null>(null);
  // The one drop marker currently shown; lighting another switches it off.
  const lit = useRef<(() => void) | null>(null);
  const moveRef = useRef(move); moveRef.current = move;
  const layout = useFolderMotion();
  const contextValue = useRef<{ current: { current: DragConversation | null }; lit: { current: (() => void) | null }; move(source: DragConversation, destination: ConversationDestination): Promise<boolean>; motion?: ReturnType<typeof createLayoutMotion> } | null>(null);
  if (!contextValue.current) {
    contextValue.current = {
      current,
      lit,
      motion: layout?.motion,
      move: (source, destination) => {
        const save = () => moveRef.current(source, destination);
        return layout ? layout.motion.move(conversationMotionKey(source.hostId, source.agentId), save, layout.surface, layout.radius) : save();
      },
    };
  }
  return <DragContext.Provider value={contextValue.current}>{children}</DragContext.Provider>;
}
export function DragConversationRow({ source, children }: { source: DragConversation; children: ReactNode }) {
  const context = useContext(DragContext);
  const node = useRef<View>(null);
  const touch = useTouchDrag();
  const [dragging, setDragging] = useState(false);
  useEffect(() => touch?.registerSource({kind:'conversation',value:source},setDragging),
    [touch,source.hostId,source.agentId]);
  const steady = useSteadyControl();
  const motion = context?.motion;
  useLayoutEffect(() => {
    if (Platform.OS === 'web' && node.current) {
      return motion?.register(conversationMotionKey(source.hostId, source.agentId), node.current as unknown as MotionElement);
    }
  }, [motion, source.hostId, source.agentId]);
  useEffect(() => {
    if (Platform.OS !== 'web' || !context) return;
    const element = node.current as unknown as Element | null;
    if (!element?.addEventListener) return;
    if (touch) return;
    element.draggable = true;
    const start = (event: DragEvent) => { context.current.current = source; event.stopPropagation(); event.dataTransfer.effectAllowed = 'move'; event.dataTransfer.setData(MIME, JSON.stringify(source)); setDragging(true); steady?.(true); element.setAttribute?.('data-paseo-sidebar-dragging','true'); };
    const end = () => { context.current.current = null; setDragging(false); steady?.(false); element.removeAttribute?.('data-paseo-sidebar-dragging'); };
    element.addEventListener('dragstart', start); element.addEventListener('dragend', end);
    return () => { element.removeEventListener('dragstart', start); element.removeEventListener('dragend', end); element.draggable = false; element.removeAttribute?.('data-paseo-sidebar-dragging'); };
  }, [context, source.hostId, source.agentId, touch, steady]);
  return <View ref={node} accessibilityHint="Drop on a folder or the upper or lower half of a conversation" style={{ minWidth: 0, ...(dragging ? { opacity: 0.5 } : {}) }}>{children}</View>;
}
export function ConversationDropTarget({ destination, children, view, activate }: { destination: ConversationDestination; children: ReactNode; view: PluginSidebarViewProps; activate?(): void }) {
  const context = useContext(DragContext);
  const node = useRef<View>(null);
  const [over, setOver] = useState<'before' | 'after' | 'inside' | null>(null);
  const [saving, setSaving] = useState(false);
  const activateRef = useRef(activate); activateRef.current = activate;
  const takes = (source: DragConversation | null) => !saving && !!source && !!(destination.projectKey || destination.groupId !== null || source.hostId === destination.hostId) && !(source.agentId === destination.beforeId && source.hostId === (destination.beforeHostId ?? destination.hostId));
  const latest = useRef({ takes, destination }); latest.current = { takes, destination };
  const touch = useTouchDrag();
  useEffect(() => touch && context ? touch.register({
    node,
    isSource: source => {
      const target=latest.current.destination;
      return source.kind==='conversation' && source.value.agentId===target.beforeId && source.value.hostId===(target.beforeHostId??target.hostId);
    },
    show: setOver,
    resolve: (source, y, rect) => {
      if (source.kind !== 'conversation' || !latest.current.takes(source.value)) return null;
      const target = latest.current.destination;
      const position = !target.beforeId ? 'inside' : y < rect.top + rect.height / 2 ? 'before' : 'after';
      return { position, commit: async () => {
        setSaving(true);
        try {
          const saved = await context.move(source.value, position === 'after' ? { ...target, after: true } : target);
          if (saved && position === 'inside') activateRef.current?.();
          return saved;
        } finally { setSaving(false); }
      } };
    },
  }) : undefined, [touch, context]);
  useEffect(() => {
    if (Platform.OS !== 'web' || !context) return;
    const element = node.current as unknown as Element | null;
    if (!element?.addEventListener) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const clear = () => { if (timer) clearTimeout(timer); timer = undefined; if (context.lit.current === clear) context.lit.current = null; setOver(null); };
    // A row inside a branch stops the event, so the branch never hears it leave: switch it off here.
    const placement = (event: DragEvent) => {
      const source = context.current.current;
      if (!source || !Array.from(event.dataTransfer.types).includes(MIME)) return null;
      // A rejected row must not fall through to its enclosing folder or project.
      event.stopPropagation();
      if (!takes(source)) {
        event.dataTransfer.dropEffect = 'none';
        return null;
      }
      event.preventDefault();
      event.dataTransfer.dropEffect = 'move';
      if (!destination.beforeId) return 'inside';
      const rect = element.getBoundingClientRect();
      return event.clientY < (rect.top + rect.bottom) / 2 ? 'before' : 'after';
    };
    const enter = (event: DragEvent) => {
      const side = placement(event);
      if (!side) { clear(); return false; }
      if (context.lit.current !== clear) { context.lit.current?.(); context.lit.current = clear; }
      setOver(side);
      if (side === 'inside' && !timer) timer = setTimeout(() => activateRef.current?.(), 500);
      return true;
    };
    const over = (event: DragEvent) => {
      if (!enter(event)) return;
      let scroll = element.parentElement;
      while (scroll) { if (scroll.scrollHeight > scroll.clientHeight + 2) { const rect = scroll.getBoundingClientRect(); if (event.clientY < rect.top + 32) scroll.scrollTop -= 12; if (event.clientY > rect.bottom - 32) scroll.scrollTop += 12; break; } scroll = scroll.parentElement; }
    };
    const leave = (event: DragEvent) => { if (!element.contains(event.relatedTarget)) clear(); };
    const drop = (event: DragEvent) => {
      const side = placement(event);
      clear();
      if (!side) return;
      try {
        const value = JSON.parse(event.dataTransfer.getData(MIME));
        const source = context.current.current;
        if (!source || value.hostId !== source.hostId || value.agentId !== source.agentId) return;
        context.current.current = null;
        setSaving(true);
        const target = side === 'after' ? { ...destination, after: true } : destination;
        void context.move(source, target).then(saved => {
          if (saved && side === 'inside') activateRef.current?.();
        }).catch(() => false).finally(() => setSaving(false));
      } catch { context.current.current = null; }
    };
    const document = element.ownerDocument ?? (globalThis as unknown as { document?: Element }).document;
    document?.addEventListener('dragend', clear); document?.addEventListener('drop', clear);
    for (const [name, handler] of [['dragenter', enter], ['dragover', over], ['dragleave', leave], ['drop', drop], ['dragend', clear]] as const) element.addEventListener(name, handler);
    return () => { if (timer) clearTimeout(timer); if (context.lit.current === clear) context.lit.current = null; document?.removeEventListener('dragend', clear); document?.removeEventListener('drop', clear); for (const [name, handler] of [['dragenter', enter], ['dragover', over], ['dragleave', leave], ['drop', drop], ['dragend', clear]] as const) element.removeEventListener(name, handler); };
  }, [context, destination.hostId, destination.groupId, destination.beforeId, destination.beforeHostId, destination.projectKey, destination.projectTitle, destination.list, saving]);
  return <View ref={node} collapsable={false} accessibilityState={{ busy: saving }} style={{ minWidth: 0, position: 'relative', borderRadius: 5 }}>
    {touch ? <TouchDropPreview position={over} accent={view.theme.colors.accent || view.theme.colors.foregroundMuted}>{children}</TouchDropPreview> : children}
    {!touch && over && <View pointerEvents="none" style={{ position: 'absolute', left: 2, right: 2, ...(destination.beforeId ? { ...(over === 'after' ? { bottom: 0 } : { top: 0 }), height: 2, backgroundColor: view.theme.colors.accent || view.theme.colors.foregroundMuted } : { top: 0, bottom: 0, borderWidth: 1, borderRadius: 5, borderColor: view.theme.colors.accent || view.theme.colors.foregroundMuted }) }} />}
  </View>;
}
