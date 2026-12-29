import { Modal as Sheet } from '@getpaseo/plugin/client/ui';
import { LayoutContext } from './layout-context';
import { useContext, useSyncExternalStore, type ReactNode, type RefObject } from 'react';
import { keyboardInset, viewportTop, watchViewport } from './web';
import { Modal, ScrollView, Text, View, Pressable, type TextInput } from 'react-native';
import type { PluginSidebarViewProps } from '@getpaseo/plugin/client';

/** Keep the editor inside the sidebar's owning view on desktop and compact drawers. */
type DialogProps = {
  initialFocus?: RefObject<TextInput | null>; radius?: number;
  open: boolean; title: string; close(): void; busy: boolean;
  view: PluginSidebarViewProps; children: ReactNode; preview?: ReactNode; footer?: ReactNode;
};
export function ActionDialog(props: DialogProps) {
  const { open, title, close, busy, view, children, preview, footer } = props;
  if (!open) return null;
  // Native sheets coordinate keyboard, safe areas and scrolling with Paseo.
  if (view.layout.platform !== 'web') {
    return <Sheet open title={title} onOpenChange={next => { if (!next && !busy) close(); }}>
      <Sheet.Content contentContainerStyle={{ padding:16, gap:12 }}>
        {preview}
        {children}
        {footer}
      </Sheet.Content>
    </Sheet>;
  }
  return <WebDialog {...props}/>;
}

function WebDialog({open,title,close,busy,view,children,preview,footer,initialFocus,radius}:DialogProps) {
  const bottom = useSyncExternalStore(watchViewport,keyboardInset,()=>0);
  const top = useSyncExternalStore(watchViewport,viewportTop,()=>0);
  // On web, keep a single modal mounted across drawer/desktop breakpoints. Switching
  // host presentations when rotating back to portrait can dismiss an unsaved draft.
  const compact=view.layout.compact;
  const {cornerRadius}=useContext(LayoutContext);
  const c=view.theme.colors;
  // Paseo's focus outline is 2px wide with a 2px offset. Leave it inside the scroll clip.
  const gutter = initialFocus ? 5 : 0;
  return <Modal transparent visible={open} animationType="fade" onShow={()=>initialFocus?.current?.focus()} onRequestClose={()=>{if(!busy)close()}}>
    <View style={{flex:1,justifyContent:compact?'flex-end':'center',alignItems:'center',paddingHorizontal:compact?0:16,paddingTop:top+(compact?0:16),paddingBottom:bottom+(compact?8:16),backgroundColor:'rgba(0,0,0,0.35)'}} {...{onKeyDown:(event:{key:string;stopPropagation():void})=>{if(event.key==='Escape'){event.stopPropagation();if(!busy)close()}}}}>
      <Pressable accessibilityLabel={`Dismiss ${title}`} disabled={busy} onPress={close} style={{position:"absolute",top:0,bottom:0,left:0,right:0}}/>
      <View accessibilityRole="none" role="dialog" accessibilityLabel={title} accessibilityViewIsModal style={{width:'100%',maxWidth:compact?480:420,maxHeight:compact?'95%':'90%',borderRadius:radius ?? cornerRadius,backgroundColor:c.surface0,borderWidth:1,borderColor:c.border,padding:16}}>
        <Text style={{color:c.foreground,fontSize:15,fontWeight:'600',marginBottom:16}}>{title}</Text>
        {!compact && preview}
        <ScrollView keyboardShouldPersistTaps="handled" style={{minHeight:0,flexShrink:1,margin:-gutter}} contentContainerStyle={{gap:12,padding:gutter}}>{compact && preview}{children}</ScrollView>
        {footer}
      </View>
    </View>
  </Modal>;
}
