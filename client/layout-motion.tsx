/** One FLIP transaction covers headings, conversations and the rows making room for them. */
interface Bounds { left: number; top: number; width: number; height: number }
interface Playback { cancel(): void; pause?(): void; onfinish?: () => void }
interface Frame { transform?: string; offset?: number; zIndex?: number; backgroundColor?: string; borderRadius?: string; boxShadow?: string }
export interface MotionElement {
  ownerDocument?: { defaultView?: MotionEnvironment | null };
  parentElement?: MotionElement | null;
  contains?(child: MotionElement): boolean;
  getBoundingClientRect(): Bounds;
  animate?(frames: Frame[], options: { duration: number; easing: string; fill: 'backwards' }): Playback;
}
interface MotionEnvironment {
  requestAnimationFrame?(callback: () => void): number;
  cancelAnimationFrame?(id: number): void;
  matchMedia?(query: string): { matches: boolean };
}
interface Move { before: Map<string, Bounds>; key: string; surface: string; radius:number }
export const conversationMotionKey = (hostId: string, agentId: string) => JSON.stringify(['conversation', hostId, agentId]);
export const folderMotionKey = (source: { hostId: string; groupId: string; project?: { projectKey?: string } }) =>
  JSON.stringify([source.project?.projectKey ? 'project' : 'folder', source.hostId, source.project?.projectKey ?? source.groupId]);

export function createLayoutMotion(environment: MotionEnvironment = globalThis as unknown as MotionEnvironment) {
  const rows = new Map<string, { header: MotionElement; branch?: () => MotionElement }>();
  const playing = new Set<Playback>();
  let pending: Move | undefined;
  let frame: number | undefined;
  const reduced = () => environment.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? true;
  function cancel() {
    pending = undefined;
    if (frame !== undefined) environment.cancelAnimationFrame?.(frame);
    frame = undefined;
    for (const animation of playing) animation.cancel();
    playing.clear();
  }
  function target(key: string, moved: string) {
    const row = rows.get(key)!;
    return key === moved && row.branch ? row.branch() : row.header;
  }
  function measure(moved: string) {
    const snapshot = new Map<string, Bounds>();
    for (const key of rows.keys()) {
      const bounds = target(key, moved).getBoundingClientRect();
      if (bounds.width && bounds.height) snapshot.set(key, bounds);
    }
    return snapshot;
  }

  // Called by the parent layout effect after child refs are current, before the first paint.
  function commit() {
    if (!pending) return;
    if (reduced()) { cancel(); return; }
    const { before, key: moved, surface, radius } = pending;
    // Ignore the saving indicator's render when a previous flight is paused mid-way.
    if (playing.size) {
      const current = measure(moved);
      if (current.size === before.size && [...current].every(([key, box]) => {
        const first = before.get(key);
        return first && Math.abs(first.top - box.top) < 0.5 && Math.abs(first.left - box.left) < 0.5;
      })) return;
    }
    // An interrupted flight was captured at its visual position. Read the new layout untransformed.
    for (const animation of playing) animation.cancel();
    playing.clear();
    const lifted = rows.has(moved) ? target(moved, moved) : undefined;
    const changes: { key: string; element: MotionElement; dx: number; dy: number }[] = [];
    let distance = 0;
    for (const [key, next] of measure(moved)) {
      const element = target(key, moved);
      if (key !== moved && lifted?.contains?.(element)) continue;
      const first = before.get(key);
      if (!first) continue;
      const dx = first.left - next.left, dy = first.top - next.top;
      if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5) continue;
      distance = Math.max(distance, Math.hypot(dx, dy));
      changes.push({ key, element, dx, dy });
    }
    if (!changes.length) return;
    cancel();
    // Use one clock for the entire move, so children travel with their heading.
    const duration = Math.round(Math.min(390, 190 + 9 * Math.sqrt(distance)));
    const timing = { duration, easing: 'cubic-bezier(0.32, 0, 0.18, 1)', fill: 'backwards' as const };
    const play = (element: MotionElement, frames: Frame[]) => {
      const animation = element.animate?.(frames, timing);
      if (!animation) return;
      playing.add(animation);
      animation.onfinish = () => playing.delete(animation);
    };
    for (const { key, element, dx, dy } of changes) {
      const first = { transform: `translate3d(${dx}px, ${dy}px, 0)` };
      const last = { transform: 'translate3d(0px, 0px, 0)' };
      if (key !== moved) { play(element, [first, last]); continue; }
      // RN Web creates stacking contexts at each level. Lift only up to the common
      // container, leaving the sidebar scroll viewport and the rest of the app alone.
      for (let parent = element.parentElement; parent?.contains; parent = parent.parentElement) {
        if (changes.every(change => parent!.contains!(change.element))) break;
        play(parent, [{ zIndex: 2 }, { zIndex: 2 }]);
      }
      const card = { zIndex: 2, borderRadius: radius + 'px', backgroundColor: surface };
      play(element, [
        { ...first, ...card, boxShadow: '0 3px 12px rgba(0,0,0,0.16)' },
        { ...card, offset: 0.9 },
        { ...last, zIndex: 2, borderRadius: radius + 'px', backgroundColor: 'transparent', boxShadow: '0 0 0 rgba(0,0,0,0)' },
      ]);
    }
  }

  async function move(key: string, save: () => Promise<boolean>, surface: string, radius = 6) {
    if (reduced() || !rows.has(key)) { cancel(); return save(); }
    const transaction = { key, before: measure(key), surface, radius };
    if (frame !== undefined) environment.cancelAnimationFrame?.(frame);
    frame = undefined;
    for (const animation of playing) animation.pause?.();
    pending = transaction;
    let saved = false;
    try {
      saved = await save();
      return saved;
    } finally {
      // A stale completion cannot restart or cancel the next drag. Some hosts publish
      // the new settings on a later tick; never wait two paints after the rows moved.
      if (pending === transaction) {
        if (!saved || !environment.requestAnimationFrame) cancel();
        else {
          let remaining = 6;
          const check = () => {
            if (pending !== transaction) return;
            frame = undefined;
            commit();
            if (pending !== transaction) return;
            if (--remaining) frame = environment.requestAnimationFrame!(check);
            else cancel();
          };
          frame = environment.requestAnimationFrame(check);
        }
      }
    }
  }
  return {
    register(key: string, element: MotionElement, branch?: () => MotionElement) {
      if (element.ownerDocument?.defaultView) environment = element.ownerDocument.defaultView;
      rows.set(key, { header: element, branch });
      return () => { if (rows.get(key)?.header === element) rows.delete(key); };
    },
    move, commit, cancel,
  };
}
