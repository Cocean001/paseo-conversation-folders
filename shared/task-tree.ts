import type { IndexedAgent } from './conversations';

export const taskStates = ['permission', 'error', 'updated', 'running', 'idle', 'closed'] as const;
export type TaskState = typeof taskStates[number];

export function taskState(agent: IndexedAgent): TaskState {
  switch (agent.state) {
    case 'permission': case 'error': case 'updated': case 'running': return agent.state;
    default: return agent.status === 'closed' ? 'closed' : 'idle';
  }
}

export function statusGroups(agents: readonly IndexedAgent[]) {
  const groups = taskStates.map(state => ({ state, items: [] as IndexedAgent[] }));
  for (const agent of agents) groups[taskStates.indexOf(taskState(agent))].items.push(agent);
  return groups.filter(group => group.items.length);
}

export interface TaskNode {
  agent: IndexedAgent;
  parent?: TaskNode;
  children: TaskNode[];
  descendants: number;
  urgent: TaskState;
}

/** Build a forest from already scoped rows. Missing parents stay outside this view.
 * Never infer relationships from titles or unqualified agent IDs. */
export function taskForest(agents: readonly IndexedAgent[]) {
  const nodes = new Map<string, TaskNode>();
  for (const agent of agents) nodes.set(agent.key, { agent, children: [], descendants: 0, urgent: taskState(agent) });
  for (const node of nodes.values()) {
    const key = node.agent.parentAgentKey;
    if (key) node.parent = nodes.get(key);
  }
  // Resolve each chain once. Break bad cycles deterministically, independent of list sort.
  const done = new Set<TaskNode>();
  for (const node of nodes.values()) {
    const path = new Set<TaskNode>();
    let cursor: TaskNode | undefined = node;
    while (cursor && !done.has(cursor) && !path.has(cursor)) {
      path.add(cursor);
      cursor = cursor.parent;
    }
    if (cursor && path.has(cursor)) {
      let cut = cursor;
      for (let next = cursor.parent; next && next !== cursor; next = next.parent) {
        if (next.agent.key < cut.agent.key) cut = next;
      }
      cut.parent = undefined;
    }
    for (const seen of path) done.add(seen);
  }
  const roots: TaskNode[] = [];
  for (const node of nodes.values()) (node.parent?.children ?? roots).push(node);
  const queue = [...roots];
  for (const node of queue) for (const child of node.children) queue.push(child);
  for (const node of queue.reverse()) {
    if (!node.parent) continue;
    node.parent.descendants += node.descendants + 1;
    if (taskStates.indexOf(node.urgent) < taskStates.indexOf(node.parent.urgent)) node.parent.urgent = node.urgent;
  }
  return { nodes, families: roots.filter(r => r.children.length), singles: roots.filter(r => !r.children.length) };
}
