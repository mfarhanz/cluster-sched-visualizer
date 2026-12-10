import type { ClusterNode, ComputeType, Task } from '../types/scheduler';

export interface GeneratorConfig {
  nodeCount: number;
  heterogeneousNodes: boolean;
  taskCount: number;
  arrivalPattern: 'uniform' | 'bursty';
  gangRatio: number; // 0 to 0.6 (fraction of tasks grouped into gangs)
  localityRatio: number; // 0 to 1.0 (fraction of tasks with a preferredNodeId)
  rackCount?: number; // Optional; 0 = standalone nodes, 1..3 racks when nodeCount > 2 (min 3 nodes in racks)
  gpuRatio?: number; // Optional; 0 to 0.6 fraction of GPU nodes/tasks when heterogeneous
  randomizeNodes?: boolean; // Optional; randomizes node tier selection instead of fixed cycle
}

export const DEFAULT_GENERATOR_CONFIG: GeneratorConfig = {
  nodeCount: 6,
  heterogeneousNodes: true,
  taskCount: 8,
  arrivalPattern: 'bursty',
  gangRatio: 0.25,
  localityRatio: 0.4,
  rackCount: 2,
  gpuRatio: 0.3,
  randomizeNodes: false,
};

interface NodeTier {
  label: string;
  cpu: number;
  ram: number;
  nodeType: ComputeType;
}

const NODE_TIERS: NodeTier[] = [
  { label: 'GPU-Node', cpu: 16, ram: 64, nodeType: 'gpu' },
  { label: 'Large-CPU', cpu: 16, ram: 32, nodeType: 'cpu' },
  { label: 'Medium-CPU', cpu: 12, ram: 24, nodeType: 'cpu' },
  { label: 'Small-CPU', cpu: 8, ram: 16, nodeType: 'cpu' },
];

const CPU_TASK_PREFIXES = [
  'Spark-Map',
  'ETL-Batch',
  'Query-Exec',
  'Stream-Proc',
  'Index-Build',
  'Sim-Step',
];

const GPU_TASK_PREFIXES = [
  'Vision-Train',
  'LLM-Infer',
  'Render-Tile',
  'Tensor-Opt',
];

function randInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

/**
 * Builds a cluster topology with bounded node count (1..12), optional racks (when count > 2),
 * and assorted CPU/GPU hardware tiers.
 */
export function generateCluster(
  nodeCount: number,
  heterogeneous: boolean,
  options?: {
    rackCount?: number;
    gpuRatio?: number;
    randomizeNodes?: boolean;
  }
): ClusterNode[] {
  const count = Math.max(1, Math.min(50, nodeCount));
  const nodes: ClusterNode[] = [];

  // Racks are only valid when total nodes > 2, and racked nodes must total at least 3
  const requestedRacks = options?.rackCount ?? (count >= 3 ? Math.min(2, Math.floor(count / 3)) : 0);
  const validRackCount =
    count > 2 && requestedRacks > 0
      ? Math.max(1, Math.min(8, Math.min(requestedRacks, Math.floor(count / 2))))
      : 0;

  // Decide how many nodes sit inside racks (at least 3 if racks are active; leave some standalone nodes on larger clusters)
  let rackedNodeTotal = 0;
  if (validRackCount > 0) {
    const minRacked = Math.max(3, validRackCount * 2);
    if (count >= minRacked + 4) {
      // Reserve ~15-20% (2 to 6 nodes) as standalone nodes so mixed topologies appear naturally
      const standaloneReserve = Math.min(6, Math.max(2, Math.floor(count * 0.15)));
      rackedNodeTotal = count - standaloneReserve;
    } else if (count >= minRacked + 1 && count % 3 === 1) {
      rackedNodeTotal = count - 1;
    } else {
      rackedNodeTotal = Math.min(count, Math.max(minRacked, count));
    }
  }

  const gpuRatio = options?.gpuRatio ?? 0.3;

  for (let i = 0; i < count; i++) {
    let tier: NodeTier;

    if (!heterogeneous) {
      tier = { label: 'Worker', cpu: 8, ram: 16, nodeType: 'cpu' };
    } else if (options?.randomizeNodes) {
      const isGpu = Math.random() < gpuRatio;
      const pool = isGpu
        ? NODE_TIERS.filter((t) => t.nodeType === 'gpu')
        : NODE_TIERS.filter((t) => t.nodeType === 'cpu');
      tier = pool[randInt(0, pool.length - 1)];
    } else {
      tier = NODE_TIERS[i % NODE_TIERS.length];
    }

    const rackId =
      i < rackedNodeTotal && validRackCount > 0
        ? `rack-${(i % validRackCount) + 1}`
        : undefined;

    nodes.push({
      id: `node-${i + 1}`,
      name: `${tier.label}-${i + 1} (${tier.cpu}C)`,
      totalCpu: tier.cpu,
      totalRam: tier.ram,
      availableCpu: tier.cpu,
      availableRam: tier.ram,
      nodeType: tier.nodeType,
      rackId,
    });
  }

  return nodes;
}

/**
 * Generates a synthetic workload tailored to the target cluster's CPU and GPU node capacities.
 */
export function generateWorkload(
  nodes: ClusterNode[],
  config: GeneratorConfig
): Task[] {
  const cpuNodes = nodes.filter((n) => (n.nodeType ?? 'cpu') === 'cpu');
  const gpuNodes = nodes.filter((n) => n.nodeType === 'gpu');

  const maxCpuNodeCap = Math.max(
    ...(cpuNodes.length > 0 ? cpuNodes : nodes).map((n) => n.totalCpu),
    8
  );
  const maxGpuNodeCap = Math.max(
    ...(gpuNodes.length > 0 ? gpuNodes : nodes).map((n) => n.totalCpu),
    8
  );

  const cpuChoices = [2, 4, 6, 8, 12, 16].filter((c) => c <= maxCpuNodeCap);
  const gpuCpuChoices = [4, 8, 12, 16].filter((c) => c <= maxGpuNodeCap);

  const hasGpuNodes = gpuNodes.length > 0;
  const effectiveGpuRatio = hasGpuNodes ? (config.gpuRatio ?? 0.3) : 0;

  const tasks: Task[] = [];
  let gangCounter = 1;
  let remainingGangMembers = 0;
  let activeGangId: string | undefined;
  let activeGangArrival = 0;
  let activeGangDuration = 3;
  let activeGangCpu = 4;

  for (let i = 0; i < config.taskCount; i++) {
    const id = `T${i + 1}`;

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
        taskType: 'cpu',
        gangId: activeGangId,
      });
      continue;
    }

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
      remainingGangMembers = 1;
      activeGangArrival = arrivalTime;
      activeGangDuration = randInt(3, 5);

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
        taskType: 'cpu',
        gangId: activeGangId,
      });
      continue;
    }

    const isGpuTask = hasGpuNodes && Math.random() < effectiveGpuRatio;
    const taskType: ComputeType = isGpuTask ? 'gpu' : 'cpu';
    const candidateNodes = isGpuTask ? gpuNodes : nodes;
    const prefixPool = isGpuTask ? GPU_TASK_PREFIXES : CPU_TASK_PREFIXES;
    const prefix = prefixPool[i % prefixPool.length];

    const sizePool = isGpuTask && gpuCpuChoices.length > 0 ? gpuCpuChoices : cpuChoices;
    const cpuRequired = sizePool[randInt(0, sizePool.length - 1)] ?? 4;

    const preferredNodeId =
      Math.random() < config.localityRatio
        ? candidateNodes[randInt(0, candidateNodes.length - 1)].id
        : undefined;

    tasks.push({
      id,
      name: `${prefix}-${i + 1}`,
      arrivalTime,
      duration: randInt(1, 6),
      cpuRequired,
      ramRequired: cpuRequired * 2,
      priority: randInt(1, 10),
      taskType,
      preferredNodeId,
    });
  }

  return tasks;
}

/**
 * Generates a complete randomized cluster + workload pair across the full supported ranges.
 */
export function generateRandomizedScenario(): {
  nodes: ClusterNode[];
  tasks: Task[];
  config: GeneratorConfig;
} {
  const nodeCount = randInt(2, 50);
  const maxRacks = nodeCount > 2 ? Math.min(8, Math.floor(nodeCount / 2)) : 0;
  const rackCount = maxRacks > 0 ? randInt(0, maxRacks) : 0;
  const heterogeneousNodes = Math.random() < 0.85;

  const config: GeneratorConfig = {
    nodeCount,
    heterogeneousNodes,
    taskCount: randInt(4, 60),
    arrivalPattern: Math.random() < 0.6 ? 'bursty' : 'uniform',
    gangRatio: Number((randInt(0, 6) * 0.1).toFixed(2)),
    localityRatio: Number((randInt(0, 10) * 0.1).toFixed(2)),
    rackCount,
    gpuRatio: heterogeneousNodes ? Number((randInt(1, 6) * 0.1).toFixed(2)) : 0,
    randomizeNodes: true,
  };

  const nodes = generateCluster(config.nodeCount, config.heterogeneousNodes, {
    rackCount: config.rackCount,
    gpuRatio: config.gpuRatio,
    randomizeNodes: true,
  });
  const tasks = generateWorkload(nodes, config);

  return { nodes, tasks, config };
}
