/** Names are persisted instead of RGB values, so theme changes keep the chosen color. */
export const linePalette = {
  mint:   { label:'Mint',   dark:'#43CEA1', light:'#058363' },
  blue:   { label:'Blue',   dark:'#69A4FF', light:'#206BD4' },
  violet: { label:'Violet', dark:'#AE95FF', light:'#7848CB' },
  pink:   { label:'Pink',   dark:'#F581B0', light:'#C33572' },
  amber:  { label:'Amber',  dark:'#F8B759', light:'#B46107' },
} as const;
export type Hue = keyof typeof linePalette;
export const hues = Object.keys(linePalette) as Hue[];
export type LineColor = Hue | 'auto';
export const minIndent = 8;
export const maxIndent = 40;
export function parseIndent(value: string): number | null {
  if (!/^[0-9]{1,2}$/.test(value)) return null;
  const n=Number(value);
  return n >= minIndent && n <= maxIndent ? n : null;
}

// Keep related tasks the same color through sorting, filtering and folding.
export function familyHue(key: string): Hue {
  let hash = 0;
  for (let i = 0; i < key.length; i++) hash = (hash * 31 + key.charCodeAt(i)) >>> 0;
  return hues[hash % hues.length];
}

export function relationshipColor(layout: {lines:'off'|'muted'|'color'; lineColor:LineColor},
  colors:{surface0:string;foregroundMuted:string}, automatic:Hue) {
  if (layout.lines !== 'color') return colors.foregroundMuted;
  const hue = layout.lineColor === 'auto' ? automatic : layout.lineColor;
  const value = colors.surface0.trim();
  const hex = value.match(/^#([0-9a-f]{6})/i)?.[1];
  const rgb = hex ? [0,2,4].map(i=>parseInt(hex.slice(i,i+2),16)) : value.match(/[0-9.]+/g)?.map(Number);
  const light = rgb && rgb.length >= 3 && 0.2126*rgb[0] + 0.7152*rgb[1] + 0.0722*rgb[2] > 150;
  return linePalette[hue][light?'light':'dark'];
}

// Beyond the indentation budget keep the full tree usable, even in a 240px dock.
export function depthStep(indent:number,depth:number) {
  return Math.min(indent, Math.max(0, 80-depth*indent));
}
