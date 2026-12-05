export interface TooltipEntry {
  title: string;
  body: string;
}

export const TOOLTIP_CONTENT = {
  'gantt-local': {
    title: 'LOCAL Execution',
    body: 'Task ran on its preferred node where input data already resides—avoiding cross-node network transfer overhead.',
  },
  'gantt-remote': {
    title: 'REMOTE Fallback',
    body: 'Preferred node was saturated, so the scheduler placed the task on another node and fetched data over the network.',
  },
  'gantt-gang': {
    title: 'GANG Co-Scheduled',
    body: 'Member of a tightly coupled parallel job (e.g., MPI). All gang workers start at the exact same tick to prevent barrier stalls.',
  },
  'gen-arrivals': {
    title: 'Task Arrival Pattern',
    body: 'Bursty Spikes clusters tasks in early ticks to test queue contention; Uniform Stream spaces arrivals evenly over time.',
  },
  'gen-gang-ratio': {
    title: 'Gang Task Ratio',
    body: 'Percentage of generated tasks paired into 2-worker parallel gangs requiring simultaneous multi-node dispatch.',
  },
  'gen-locality': {
    title: 'Locality Affinity Ratio',
    body: 'Probability that an independent task prefers a specific data-local node rather than accepting any node.',
  },
  'param-delay-threshold': {
    title: 'Delay Threshold (D)',
    body: 'Max ticks Delay Scheduling holds a task waiting for its preferred node to free up before relaxing locality and running remotely.',
  },
  'table-gang-group': {
    title: 'Gang Group (gangId)',
    body: 'Tasks sharing a Gang ID form an atomic parallel group that must be scheduled together in the same tick.',
  },
  'table-preferred-node': {
    title: 'Preferred Node Affinity',
    body: 'Target node holding cached input data for this task. Used to measure Locality Hit Rate and guide Delay Scheduling.',
  },
} as const satisfies Record<string, TooltipEntry>;

export type TooltipId = keyof typeof TOOLTIP_CONTENT;
