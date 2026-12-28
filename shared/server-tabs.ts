import type { ServerTabs } from './settings';

export type Server = { serverId: string; label: string };
export function defaultName(host: Server) {
  return /macbook/i.test(host.label) ? 'MacBook' : host.label;
}

// ID is the identity. A display name or a tab position must never change a filter.
export function tabNames<T extends Server>(hosts: readonly T[], prefs: ServerTabs) {
  return hosts.map(host => ({ ...host, label: prefs.aliases[host.serverId] ?? defaultName(host) }));
}

export function tabOrder<T extends Server>(hosts: readonly T[], prefs: ServerTabs) {
  const lookup = new Map(hosts.map(host => [host.serverId, host]));
  const ids = new Set([...prefs.pinned, ...prefs.order, ...lookup.keys()]);
  return Array.from(ids).flatMap(id => lookup.has(id) ? [lookup.get(id)!] : []);
}

export function togglePin(prefs: ServerTabs, id: string): ServerTabs {
  const pinned = prefs.pinned.includes(id) ? prefs.pinned.filter(key => key !== id) : [...prefs.pinned, id];
  return { ...prefs, pinned };
}

// Swap adjacent visible tabs in their own section. Absent servers keep their slots.
export function moveTab(prefs: ServerTabs, tabs: readonly Server[], id: string, by: -1 | 1, original: readonly Server[]): ServerTabs | null {
  const index = tabs.findIndex(tab => tab.serverId === id);
  const neighbor = tabs[index + by]?.serverId;
  const pinned = prefs.pinned.includes(id);
  if (index < 0 || !neighbor || pinned !== prefs.pinned.includes(neighbor)) return null;
  const ids = pinned ? prefs.pinned : Array.from(new Set([...prefs.order, ...original.map(tab => tab.serverId)]));
  const next = ids.map(key => key === id ? neighbor : key === neighbor ? id : key);
  return pinned ? { ...prefs, pinned: next } : { ...prefs, order: next };
}
