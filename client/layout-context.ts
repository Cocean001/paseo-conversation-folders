import { createContext, useContext } from 'react';
import { StatusBar } from 'react-native';
import { sidebarLayout } from '../shared/settings';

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
