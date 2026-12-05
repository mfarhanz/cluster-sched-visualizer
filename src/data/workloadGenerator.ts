import type { ClusterNode, Task } from '../types/scheduler';

export interface GeneratorConfig {
  nodeCount: number;
  heterogeneousNodes: boolean;
  taskCount: number;
  arrivalPattern: 'uniform' | 'bursty';
  gangRatio: number; // 0 to 0.6 (fraction of tasks grouped into gangs)
  localityRatio: number; // 0 to 1.0 (fraction of tasks with a preferredNodeId)
}

export const DEFAULT_GENERATOR_CONFIG: GeneratorConfig = {
  nodeCount: 3,
  heterogeneousNodes: true,
  taskCount: 8,
  arrivalPattern: 'bursty',
  gangRatio: 0.25,
  localityRatio: 0.4,
};

const NODE_TIERS = [
  { label: 'Large', cpu: 16, ram: 32 },
  { label: 'Medium', cpu: 12, ram: 24 },
  { label: 'Small', cpu: 8, ram: 16 },
];

const TASK_PREFIXES = [
  'Spark-Map',
  'ML-Worker',
  'ETL-Batch',
  'Query-Exec',
  'Stream-Proc',
  'Index-Build',
  'Render-Tile',
  'Sim-Step',
];

function randInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

/**
 * Builds a cluster topology based on user-configured node count and heterogeneity.
 */
export function generateCluster(
  nodeCount: number,
  heterogeneous: boolean
): ClusterNode[] {
  const count = Math.max(1, Math.min(8, nodeCount));
  const nodes: ClusterNode[] = [];

  for (let i = 0; i < count; i++) {
    const tier = heterogeneous
      ? NODE_TIERS[i % NODE_TIERS.length]
      : { label: 'Worker', cpu: 8, ram: 16 };

    nodes.push({
      id: `node-${i + 1}`,
      name: `${tier.label}-${i + 1} (${tier.cpu}C)`,
      totalCpu: tier.cpu,
      totalRam: tier.ram,
      availableCpu: tier.cpu,
      availableRam: tier.ram,
    });
  }

  return nodes;
}

/**
 * Generates a realistic synthetic workload tailored to the target cluster's max node capacity.
 */
export function generateWorkload(
  nodes: ClusterNode[],
  config: GeneratorConfig
): Task[] {
  const maxNodeCpu = Math.max(...nodes.map((n) => n.totalCpu), 8);
  const cpuChoices = [2, 4, 6, 8, 12, 16].filter((c) => c <= maxNodeCpu);

  const tasks: Task[] = [];
  let gangCounter = 1;
  let remainingGangMembers = 0;
  let activeGangId: string | undefined;
  let activeGangArrival = 0;
  let activeGangDuration = 3;
  let activeGangCpu = 4;

  for (let i = 0; i < config.taskCount; i++) {
    const id = `T${i + 1}`;
    const prefix = TASK_PREFIXES[i % TASK_PREFIXES.length];

    // Check if continuing an active multi-task gang
    if (remainingGangMembers > 0 && activeGangId) {
      remainingGangMembers--;
      tasks.push({
        id,
        name: `MPI-${activeGangId}-W${2 - remainingGangMembers}`,
        arrivalTime: activeGangArrival,
        duration: activeGangDuration,
        cpuRequired: activeGangCpu,
        ramRequired: activeGangCpu * 2,
        priority: randInt(3, 8),
        gangId: activeGangId,
      });
      continue;
    }

    // Decide whether to start a new 2-task gang (requires at least 2 nodes)
    const canStartGang =
      nodes.length >= 2 &&
      i < config.taskCount - 1 &&
      Math.random() < config.gangRatio;

    const arrivalTime =
      config.arrivalPattern === 'bursty'
        ? i < 2
          ? 0
          : randInt(1, Math.max(2, Math.floor(config.taskCount / 3)))
        : Math.floor(i * 1.2);

    if (canStartGang) {
      activeGangId = `Gang-${gangCounter++}`;
      remainingGangMembers = 1; // 1 more member after this one (total 2)
      activeGangArrival = arrivalTime;
      activeGangDuration = randInt(3, 5);
      // Pick a CPU size that fits on at least two nodes in the cluster
      const sortedCapacities = [...nodes]
        .map((n) => n.totalCpu)
        .sort((a, b) => b - a);
      const secondLargestCpu = sortedCapacities[1] ?? 4;
      const gangCpuChoices = cpuChoices.filter((c) => c <= secondLargestCpu);
      activeGangCpu =
        gangCpuChoices[randInt(0, gangCpuChoices.length - 1)] ?? 2;

      tasks.push({
        id,
        name: `MPI-${activeGangId}-W1`,
        arrivalTime: activeGangArrival,
        duration: activeGangDuration,
        cpuRequired: activeGangCpu,
        ramRequired: activeGangCpu * 2,
        priority: randInt(3, 8),
        gangId: activeGangId,
      });
      continue;
    }

    // Standard independent task
    const cpuRequired = cpuChoices[randInt(0, cpuChoices.length - 1)];
    const preferredNodeId =
      Math.random() < config.localityRatio
        ? nodes[randInt(0, nodes.length - 1)].id
        : undefined;

    tasks.push({
      id,
      name: `${prefix}-${i + 1}`,
      arrivalTime,
      duration: randInt(1, 6),
      cpuRequired,
      ramRequired: cpuRequired * 2,
      priority: randInt(1, 10),
      preferredNodeId,
    });
  }

  return tasks;
}
