import { useRef } from 'react';
import type { View } from 'react-native';
import type { PluginSidebarViewProps } from '@getpaseo/plugin/client';
import type { MenuPoint } from './context-menu';

/** A context gesture must not trigger the normal tab selection or section toggle. */
export function useMenuTrigger<K>(view:PluginSidebarViewProps, open:(id:K, point:MenuPoint)=>void) {
  const refs = useRef(new Map<K, View>());
  const held = useRef<{id:K} | null>(null);
  return function events(id: K) {
    function below() {
      refs.current.get(id)?.measureInWindow((x,y,_,height) => open(id,{x, y:y+height+3, above:y-3}));
    }
    return {
      focusRef: (node: View | null) => { if (node) refs.current.set(id,node); else refs.current.delete(id); },
      onLongPress: () => { held.current = {id}; below(); },
      ...(view.layout.platform === 'web' ? {
        // Mobile browsers synthesize a click on the new backdrop when the finger lifts.
        onTouchStart: () => { held.current = null; },
        onTouchEndCapture(event: { preventDefault():void }) {
          if (held.current?.id === id) event.preventDefault();
          held.current = null;
        },
        onContextMenu(event:{preventDefault():void; stopPropagation():void}) {
          event.preventDefault(); event.stopPropagation(); below();
        },
        onKeyDown(event:{key:string; shiftKey:boolean; preventDefault():void; stopPropagation():void}) {
          if (event.key !== 'ContextMenu' && !(event.shiftKey && event.key === 'F10')) return;
          event.preventDefault(); event.stopPropagation(); below();
        },
      } : {}),
    };
  };
}
