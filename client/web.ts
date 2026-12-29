import { Linking, Platform } from 'react-native';

// Phones in landscape and wide tablets can have a full-width layout but no mouse.
type PointerQuery = {
  matches: boolean;
  addEventListener?(name:'change', fn:()=>void):void;
  removeEventListener?(name:'change', fn:()=>void):void;
};
const pointer = Platform.OS === 'web'
  ? (globalThis as unknown as { matchMedia?(query:string):PointerQuery }).matchMedia?.('(pointer: coarse)')
  : undefined;
export const hasCoarsePointer = () => pointer?.matches ?? false;
export function watchPointer(change:()=>void) {
  pointer?.addEventListener?.('change',change);
  return () => pointer?.removeEventListener?.('change',change);
}

// Mobile browsers can shrink and pan the visual viewport without resizing the page.
interface VisualViewport {
  height: number;
  offsetTop: number;
  addEventListener(type:'resize'|'scroll',listener:()=>void): void;
  removeEventListener(type:'resize'|'scroll',listener:()=>void): void;
}
const browserWindow = globalThis as unknown as { innerHeight:number; visualViewport?:VisualViewport };
export function watchViewport(change:()=>void) {
  const viewport = browserWindow.visualViewport;
  viewport?.addEventListener('resize',change);
  viewport?.addEventListener('scroll',change);
  return () => {
    viewport?.removeEventListener('resize',change);
    viewport?.removeEventListener('scroll',change);
  };
}
export function keyboardInset() {
  const viewport = browserWindow.visualViewport;
  return viewport ? Math.max(0, Math.round(browserWindow.innerHeight - viewport.height - viewport.offsetTop)) : 0;
}
export const viewportTop = () => Math.max(0, Math.round(browserWindow.visualViewport?.offsetTop ?? 0));

/** Non-interactive host-document tooltip; never captures pointer or keyboard input. */
export function showConversationTooltip(element: unknown, data: {title:string; host:string; path?:string; labels?:string}, colors: {surface1:string; border:string; foreground:string; foregroundMuted:string}, cornerRadius:number) {
  if (Platform.OS !== 'web') return () => {};
  const source = element as {ownerDocument?:any; getBoundingClientRect?():any};
  const document = source?.ownerDocument;
  const browser = document?.defaultView;
  if (!document || !browser || !source.getBoundingClientRect || document.querySelector('[role="menu"], [role="dialog"]')) return () => {};
  if (isSidebarDragging(source)) return () => {};
  const box = source.getBoundingClientRect();
  const card = document.createElement('div');
  card.setAttribute('role','tooltip');
  card.setAttribute('aria-label','Conversation details');
  const width = Math.min(360,browser.innerWidth-16);
  Object.assign(card.style,{position:'fixed',zIndex:'10000',pointerEvents:'none',boxSizing:'border-box',width:`${width}px`,padding:'12px 14px',borderRadius:cornerRadius+'px',maxHeight:(browser.innerHeight-16)+'px',overflow:'hidden',border:`1px solid ${colors.border}`,background:colors.surface1,color:colors.foreground,fontFamily:'inherit',fontSize:'12px',lineHeight:'20px',boxShadow:'0 4px 16px rgba(0,0,0,.14)'});
  const heading = document.createElement('div'); heading.textContent=data.title;
  Object.assign(heading.style,{fontSize:'13px',marginBottom:'4px',overflowWrap:'anywhere'});card.appendChild(heading);
  const icons = {tag:'M3 3h8l10 10-8 8L3 11Zm5 5h.01',server:'M3 3h18v7H3ZM3 14h18v7H3ZM7 6h.01M7 17h.01',folder:'M3 7V5h6l2 2h10v13H3Z'};
  for (const [icon,text] of [['server',data.host],['tag',data.labels],['folder',data.path]] as const) {
    if(!text) continue;
    const line=document.createElement('div'); Object.assign(line.style,{display:'flex',gap:'8px',alignItems:'center',color:colors.foregroundMuted});
    const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('width','14');svg.setAttribute('height','14');svg.setAttribute('fill','none');svg.setAttribute('stroke','currentColor');svg.setAttribute('stroke-width','1.6');svg.style.flexShrink='0';
    const path=document.createElementNS('http://www.w3.org/2000/svg','path');path.setAttribute('d',icons[icon]);svg.appendChild(path);line.appendChild(svg);
    const label=document.createElement('span');label.textContent=text;Object.assign(label.style,{overflowWrap:'anywhere',minWidth:'0'});line.appendChild(label);card.appendChild(line);
  }
  document.body.appendChild(card);
  const height=card.getBoundingClientRect().height;
  const beside=box.right+8+width<=browser.innerWidth-8;
  Object.assign(card.style,{left:`${beside?box.right+8:Math.max(8,Math.min(box.left,browser.innerWidth-width-8))}px`,top:`${Math.max(8,Math.min(beside?box.top:box.bottom+8,browser.innerHeight-height-8))}px`});
  const reduced = () => browser.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const offset = beside ? 'translateX(-4px)' : 'translateY(-4px)';
  const enter = reduced() ? null : card.animate?.([
    {opacity:0,transform:offset}, {opacity:1,transform:'none'},
  ],{duration:140,easing:'cubic-bezier(.2,.7,.3,1)'});
  let closed = false;
  const observer = new browser.MutationObserver(() => {
    if (document.querySelector('[role="menu"], [role="dialog"]') || !card.isConnected) dismiss();
  });
  function dismiss() { dispose(false); }
  function dispose(fade:boolean) {
    if (closed) return;
    closed = true;
    observer.disconnect();
    browser.removeEventListener('scroll',dismiss,true);
    browser.removeEventListener('resize',dismiss);
    browser.removeEventListener('blur',dismiss);
    browser.removeEventListener('pointerdown',dismiss,true);
    const animateOut = fade && card.isConnected && !reduced() && typeof card.animate === 'function';
    const current = animateOut ? browser.getComputedStyle(card) : null;
    const start = current && {opacity:current.opacity,transform:current.transform};
    enter?.cancel();
    if (!start) { card.remove(); return; }
    const exit = card.animate([start,{opacity:0,transform:offset}],{duration:100,easing:'ease-out',fill:'forwards'});
    exit.finished.then(()=>card.remove(),()=>card.remove());
  }
  observer.observe(document.body,{childList:true,subtree:true});
  browser.addEventListener('scroll',dismiss,true);browser.addEventListener('resize',dismiss);
  browser.addEventListener('blur',dismiss);browser.addEventListener('pointerdown',dismiss,true);
  return () => dispose(true);
}

/** With a mouse, holding a row before moving starts a drag; a long-press menu would open first and cancel it. Right-click and the more button stay. */
export function touchMenu(view: { layout: { platform: string; compact: boolean } }) {
  return view.layout.platform !== 'web' || view.layout.compact;
}

/** Native drag must suppress Pressable's delayed long-press menu. */
export function isSidebarDragging(element: unknown): boolean {
  if (Platform.OS !== 'web') return false;
  return !!(element as {ownerDocument?: {querySelector(selector: string): unknown}} | null)?.ownerDocument?.querySelector('[data-paseo-sidebar-dragging="true"]');
}

/** Transcript Search's screen with `query` filled in; Paseo's plugin routes carry screen params as `param.<name>` query keys. */
export function transcriptSearchPath(hostId: string, query: string) {
  return `/h/${encodeURIComponent(hostId)}/plugin/transcript-search/surface/search?param.q=${encodeURIComponent(query)}`;
}

/**
 * Opens a Paseo route in place. shortcut: the SDK only opens this plugin's own screens, so on web and desktop this drives
 * Paseo's router through browser history, and in the phone app it opens the app's own paseo:// link; switch to the SDK if it gains cross-plugin openScreen.
 */
export function openPaseoPath(path: string) {
  const web = globalThis as unknown as { history?: { pushState(state: null, title: string, url: string): void }; dispatchEvent?(event: unknown): boolean; PopStateEvent?: new (type: string, init: { state: null }) => unknown };
  if (web.history && web.dispatchEvent && web.PopStateEvent) {
    web.history.pushState(null, '', path);
    web.dispatchEvent(new web.PopStateEvent('popstate', { state: null }));
    return;
  }
  void Linking.openURL(`paseo://${path}`).catch(() => {});
}

/** Reveal the active row inside the sidebar only. Never move keyboard focus or the main page. */
export function revealConversation(element: unknown) {
  if (Platform.OS !== 'web') return;
  interface Row {
    parentElement: Row | null;
    scrollHeight: number;
    clientHeight: number;
    scrollTop: number;
    getBoundingClientRect(): { top: number; bottom: number; height: number };
  }
  const row = element as Row & { ownerDocument?: { defaultView?: {
    requestAnimationFrame(fn: () => void): number;
    cancelAnimationFrame(frame: number): void;
    getComputedStyle(el: Row): {overflowY: string};
  } } };
  const win = row.ownerDocument?.defaultView;
  if (!win?.requestAnimationFrame) return;
  const frame = win.requestAnimationFrame(() => {
    const bounds = row.getBoundingClientRect();
    if (!bounds.height) return;
    for (let parent = row.parentElement; parent?.parentElement; parent = parent.parentElement) {
      if (!['auto', 'scroll'].includes(win.getComputedStyle(parent).overflowY)) continue;
      const clip = parent.getBoundingClientRect();
      if (bounds.top < clip.top || bounds.bottom > clip.bottom) {
        parent.scrollTop += (bounds.top + bounds.bottom - clip.top - clip.bottom) / 2;
      }
      break;
    }
  });
  return () => win.cancelAnimationFrame(frame);
}
