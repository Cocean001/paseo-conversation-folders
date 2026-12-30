import { createContext, useContext } from 'react';
import { StatusBar } from 'react-native';
import { sidebarLayout } from '../shared/settings';
import type { PluginSidebarViewProps } from '@getpaseo/plugin/client';

// Paseo 0.23 exposes scaled theme sizes; older SDKs only expose colors.
function sidebarType(view: PluginSidebarViewProps) {
  const { fontSize } = view.theme as { fontSize?: { base: number; sm: number } };
  const standard = view.layout.platform === 'web' ? 14 : 15;
  const base = fontSize?.base ?? standard;
  return { base, small: fontSize?.sm ?? 12, scale: Math.max(1, base / standard) };
}

export function groupType(view: PluginSidebarViewProps) {
  const { scale } = sidebarType(view);
  return { fontSize: Math.round(13 * scale), lineHeight: Math.round(16 * scale), fontWeight: '500' as const };
}

export function sectionType(view: PluginSidebarViewProps) {
  const { small, scale } = sidebarType(view);
  return { fontSize: small, lineHeight: Math.round(16 * scale), fontWeight: '400' as const };
}

export function conversationType(view: PluginSidebarViewProps, size: number, nested = false) {
  // The original middle preset is the default. Keep explicit small and large sizes.
  const { base, scale } = sidebarType(view);
  const fontSize = size === 14 ? base : size;
  const lineHeight = size === 14 ? Math.round(20 * scale) : size + 6;
  return { fontSize: fontSize - (nested ? 1 : 0), lineHeight: lineHeight - (nested ? 2 : 0) };
}

export const defaults = sidebarLayout.schema.parse({});
export const LayoutContext = createContext(defaults);

// Custom menus use an edge-to-edge RN Modal, not the host's inset-aware sheet.
// Leave room for gesture navigation or the taller three-button Android bar.
export function menuBounds(platform: string, height: number) {
  const top = platform === 'android' ? (StatusBar?.currentHeight ?? 24) + 8 : platform === 'ios' ? 60 : 8;
  const bottom = platform === 'android' ? 56 : platform === 'ios' ? 42 : 8;
  return {top, bottom, available:Math.max(0,height-top-bottom)};
}

// Keep controls proportional to the panel, including the square-corner setting.
export const controlRadius = (radius: number) => Math.round(radius * 0.7);
export const useControlRadius = () => controlRadius(useContext(LayoutContext).cornerRadius);
