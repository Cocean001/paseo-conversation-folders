import { useFolderMotion } from './folder-drag';
import { type createLayoutMotion, conversationMotionKey, type MotionElement } from './layout-motion';
import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Platform, View } from 'react-native';
import type { PluginSidebarViewProps } from '@getpaseo/plugin/client';
export interface DragConversation { hostId: string; agentId: string }
export interface ConversationDestination { hostId: string; groupId: string | null; beforeId?: string; beforeHostId?: string; after?: boolean; list?: import('../shared/conversations').RowList; projectKey?: string; projectTitle?: string }
const MIME = 'application/x-paseo-conversation-folder';
interface Transfer { types: readonly string[]; effectAllowed: string; dropEffect: string; setData(type: string, data: string): void; getData(type: string): string }
interface DragEvent { dataTransfer: Transfer; clientY: number; relatedTarget?: unknown; preventDefault(): void; stopPropagation(): void }
interface Element { ownerDocument?: Element; style: { opacity: string }; setAttribute?(name:string,value:string): void; removeAttribute?(name:string): void; draggable: boolean; addEventListener(type: string, handler: (event: DragEvent) => void): void; removeEventListener(type: string, handler: (event: DragEvent) => void): void; contains(node: unknown): boolean; parentElement: Element | null; scrollHeight: number; clientHeight: number; scrollTop: number; getBoundingClientRect(): { top: number; bottom: number } }
const DragContext = createContext<{ current: { current: DragConversation | null }; move(source: DragConversation, destination: ConversationDestination): Promise<boolean>; motion?: ReturnType<typeof createLayoutMotion> } | null>(null);
export function ConversationDragProvider({ children, move }: { children: ReactNode; move(source: DragConversation, destination: ConversationDestination): Promise<boolean> }) {
  const current = useRef<DragConversation | null>(null);
  const layout = useFolderMotion();
  const animatedMove = (source: DragConversation, destination: ConversationDestination) => {
    const save = () => move(source, destination);
    return layout ? layout.motion.move(conversationMotionKey(source.hostId, source.agentId), save, layout.surface) : save();
  };
  return <DragContext.Provider value={{ current, move: animatedMove, motion: layout?.motion }}>{children}</DragContext.Provider>;
}
export function DragConversationRow({ source, children }: { source: DragConversation; children: ReactNode }) {
  const context = useContext(DragContext);
  const node = useRef<View>(null);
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
    element.draggable = true;
    const start = (event: DragEvent) => { context.current.current = source; event.stopPropagation(); event.dataTransfer.effectAllowed = 'move'; event.dataTransfer.setData(MIME, JSON.stringify(source)); element.style.opacity = '0.5'; element.setAttribute?.('data-paseo-sidebar-dragging','true'); };
    const end = () => { context.current.current = null; element.style.opacity = ''; element.removeAttribute?.('data-paseo-sidebar-dragging'); };
    element.addEventListener('dragstart', start); element.addEventListener('dragend', end);
    return () => { element.removeEventListener('dragstart', start); element.removeEventListener('dragend', end); element.draggable = false; element.style.opacity = ''; element.removeAttribute?.('data-paseo-sidebar-dragging'); };
  }, [context, source.hostId, source.agentId]);
  return <View ref={node} accessibilityHint="Drop in a folder or on the upper or lower half of a conversation to insert before or after it" style={{ minWidth: 0 }}>{children}</View>;
}
export function ConversationDropTarget({ destination, children, view, activate }: { destination: ConversationDestination; children: ReactNode; view: PluginSidebarViewProps; activate?(): void }) {
  const context = useContext(DragContext);
  const node = useRef<View>(null);
  const [over, setOver] = useState<'before' | 'after' | 'inside' | null>(null);
  const [saving, setSaving] = useState(false);
  const activateRef = useRef(activate); activateRef.current = activate;
  useEffect(() => {
    if (Platform.OS !== 'web' || !context) return;
    const element = node.current as unknown as Element | null;
    if (!element?.addEventListener) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const clear = () => { if (timer) clearTimeout(timer); timer = undefined; setOver(null); };
    const placement = (event: DragEvent) => {
      const source = context.current.current;
      if (!source || !Array.from(event.dataTransfer.types).includes(MIME)) return null;
      // A rejected row must not fall through to its enclosing folder or project.
      event.stopPropagation();
      if (saving || (!destination.projectKey && destination.groupId === null && source.hostId !== destination.hostId)
        || (source.agentId === destination.beforeId && source.hostId === (destination.beforeHostId ?? destination.hostId))) {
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
    return () => { if (timer) clearTimeout(timer); document?.removeEventListener('dragend', clear); document?.removeEventListener('drop', clear); for (const [name, handler] of [['dragenter', enter], ['dragover', over], ['dragleave', leave], ['drop', drop], ['dragend', clear]] as const) element.removeEventListener(name, handler); };
  }, [context, destination.hostId, destination.groupId, destination.beforeId, destination.beforeHostId, destination.projectKey, destination.projectTitle, destination.list, saving]);
  return <View ref={node} accessibilityState={{ busy: saving }} style={{ minWidth: 0, position: 'relative', borderRadius: 5, backgroundColor: over && !destination.beforeId ? view.theme.colors.surface2 : undefined }}>
    {children}
    {over && <View pointerEvents="none" style={{ position: 'absolute', left: 2, right: 2, ...(destination.beforeId ? { ...(over === 'after' ? { bottom: 0 } : { top: 0 }), height: 2, backgroundColor: view.theme.colors.accent || view.theme.colors.foregroundMuted } : { top: 0, bottom: 0, borderWidth: 1, borderRadius: 5, borderColor: view.theme.colors.accent || view.theme.colors.foregroundMuted }) }} />}
  </View>;
}
