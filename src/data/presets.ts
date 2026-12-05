import type { PresetScenario } from '../types/scheduler';

export const PRESET_SCENARIOS: PresetScenario[] = [
  // EDUCATIONAL SCENARIOS
  {
    id: 'all-in-one-showcase',
    name: 'Mixed-Constraint Stress Test',
    category: 'educational',
    description:
      'Asymmetric 3-node cluster with burst arrivals, a 2-worker MPI gang, and data-local tasks—designed so every scheduling policy produces a distinct execution path.',
    nodes: [
      { id: 'node-1', name: 'Large-Node (16C)', totalCpu: 16, totalRam: 32, availableCpu: 16, availableRam: 32 },
      { id: 'node-2', name: 'Medium-Node (12C)', totalCpu: 12, totalRam: 24, availableCpu: 12, availableRam: 24 },
      { id: 'node-3', name: 'Small-Node (8C)', totalCpu: 8, totalRam: 16, availableCpu: 8, availableRam: 16 },
    ],
    tasks: [
      { id: 'T1', name: 'Setup-A', arrivalTime: 0, duration: 4, cpuRequired: 2, ramRequired: 4, priority: 2 },
      { id: 'T2', name: 'Setup-B', arrivalTime: 0, duration: 4, cpuRequired: 4, ramRequired: 8, priority: 2 },
      { id: 'T3', name: 'Setup-C', arrivalTime: 0, duration: 4, cpuRequired: 10, ramRequired: 20, priority: 2 },
      { id: 'T4', name: 'Setup-D', arrivalTime: 0, duration: 4, cpuRequired: 8, ramRequired: 16, priority: 2 },
      { id: 'T5', name: 'Big-ML-Train', arrivalTime: 1, duration: 5, cpuRequired: 12, ramRequired: 24, priority: 9 },
      { id: 'T6', name: 'MPI-Worker-1', arrivalTime: 1, duration: 4, cpuRequired: 8, ramRequired: 16, priority: 4, gangId: 'MPI-Gang' },
      { id: 'T7', name: 'MPI-Worker-2', arrivalTime: 1, duration: 4, cpuRequired: 8, ramRequired: 16, priority: 4, gangId: 'MPI-Gang' },
      { id: 'T8', name: 'Urgent-Ping', arrivalTime: 1, duration: 1, cpuRequired: 2, ramRequired: 4, priority: 10, preferredNodeId: 'node-3' },
    ],
  },
  {
    id: 'hol-blocking',
    name: 'Head-of-Line (HoL) Blocking',
    category: 'educational',
    recommendedStrategyId: 'sjf',
    description:
      'A massive 16-CPU job arrives behind initial load and stalls the FCFS queue, starving quick 1-tick tasks behind it. Compare FCFS vs. SJF to see backfilling eliminate HoL blocking.',
    nodes: [
      { id: 'node-1', name: 'Compute-1 (16C)', totalCpu: 16, totalRam: 32, availableCpu: 16, availableRam: 32 },
    ],
    tasks: [
      { id: 'T1', name: 'Init-Service', arrivalTime: 0, duration: 4, cpuRequired: 8, ramRequired: 16, priority: 2 },
      { id: 'T2', name: 'Monolith-Build', arrivalTime: 1, duration: 6, cpuRequired: 16, ramRequired: 32, priority: 1 },
      { id: 'T3', name: 'Health-Check-1', arrivalTime: 1, duration: 1, cpuRequired: 2, ramRequired: 4, priority: 5 },
      { id: 'T4', name: 'Health-Check-2', arrivalTime: 2, duration: 1, cpuRequired: 2, ramRequired: 4, priority: 5 },
      { id: 'T5', name: 'Cache-Warmup', arrivalTime: 2, duration: 2, cpuRequired: 4, ramRequired: 8, priority: 4 },
    ],
  },
  {
    id: 'bin-packing-fragmentation',
    name: 'Bin-Packing & Fragmentation',
    category: 'educational',
    recommendedStrategyId: 'greedy-best-fit',
    description:
      'Demonstrates why Best-Fit outperforms Worst-Fit when large jobs arrive later: Worst-Fit splits small tasks across every node, fragmenting capacity needed for a 16-CPU ML job.',
    nodes: [
      { id: 'node-1', name: 'Node-A (16C)', totalCpu: 16, totalRam: 32, availableCpu: 16, availableRam: 32 },
      { id: 'node-2', name: 'Node-B (8C)', totalCpu: 8, totalRam: 16, availableCpu: 8, availableRam: 16 },
    ],
    tasks: [
      { id: 'T1', name: 'Microservice-1', arrivalTime: 0, duration: 5, cpuRequired: 4, ramRequired: 8, priority: 3 },
      { id: 'T2', name: 'Microservice-2', arrivalTime: 0, duration: 5, cpuRequired: 4, ramRequired: 8, priority: 3 },
      { id: 'T3', name: 'Distributed-Train', arrivalTime: 1, duration: 4, cpuRequired: 16, ramRequired: 32, priority: 8 },
    ],
  },
  {
    id: 'hpc-gang-coscheduling',
    name: 'Parallel HPC Gang Job',
    category: 'educational',
    recommendedStrategyId: 'gang',
    description:
      'A 3-worker MPI simulation requires simultaneous execution across nodes. Independent schedulers launch partial workers early (causing skew), while Gang Scheduling enforces atomic co-scheduling.',
    nodes: [
      { id: 'node-1', name: 'HPC-Node-1 (8C)', totalCpu: 8, totalRam: 16, availableCpu: 8, availableRam: 16 },
      { id: 'node-2', name: 'HPC-Node-2 (8C)', totalCpu: 8, totalRam: 16, availableCpu: 8, availableRam: 16 },
      { id: 'node-3', name: 'HPC-Node-3 (8C)', totalCpu: 8, totalRam: 16, availableCpu: 8, availableRam: 16 },
    ],
    tasks: [
      { id: 'T1', name: 'Background-ETL', arrivalTime: 0, duration: 3, cpuRequired: 6, ramRequired: 12, priority: 2 },
      { id: 'T2', name: 'MPI-Rank-0', arrivalTime: 1, duration: 4, cpuRequired: 6, ramRequired: 12, priority: 7, gangId: 'CFD-Sim' },
      { id: 'T3', name: 'MPI-Rank-1', arrivalTime: 1, duration: 4, cpuRequired: 6, ramRequired: 12, priority: 7, gangId: 'CFD-Sim' },
      { id: 'T4', name: 'MPI-Rank-2', arrivalTime: 1, duration: 4, cpuRequired: 6, ramRequired: 12, priority: 7, gangId: 'CFD-Sim' },
    ],
  },
  {
    id: 'data-locality-bottleneck',
    name: 'Data Locality Bottleneck',
    category: 'educational',
    recommendedStrategyId: 'delay',
    description:
      'HDFS map tasks carry strong node affinity (preferredNodeId). Delay Scheduling briefly holds tasks when their data-local node is busy, achieving high locality without starving.',
    nodes: [
      { id: 'node-1', name: 'DataNode-1 (8C)', totalCpu: 8, totalRam: 16, availableCpu: 8, availableRam: 16 },
      { id: 'node-2', name: 'DataNode-2 (8C)', totalCpu: 8, totalRam: 16, availableCpu: 8, availableRam: 16 },
    ],
    tasks: [
      { id: 'T1', name: 'Ingest-Stream', arrivalTime: 0, duration: 2, cpuRequired: 8, ramRequired: 16, priority: 3, preferredNodeId: 'node-1' },
      { id: 'T2', name: 'Map-Block-A', arrivalTime: 1, duration: 3, cpuRequired: 4, ramRequired: 8, priority: 5, preferredNodeId: 'node-1' },
      { id: 'T3', name: 'Map-Block-B', arrivalTime: 1, duration: 3, cpuRequired: 4, ramRequired: 8, priority: 5, preferredNodeId: 'node-1' },
      { id: 'T4', name: 'Stuck-Local-Task', arrivalTime: 1, duration: 2, cpuRequired: 4, ramRequired: 8, priority: 5, preferredNodeId: 'node-1' },
    ],
  },

  // GOLDEN VERIFICATION BENCHMARKS (Ground Truth)
  {
    id: 'golden-fcfs-exact',
    name: 'Benchmark #1: FCFS Exact Trace',
    category: 'golden-benchmark',
    recommendedStrategyId: 'fcfs',
    description:
      'Deterministic 4-task workload on 2 homogeneous nodes. Hand-verified ground truth: T1(0->3), T2(0->4), T3(3->5), T4(4->8) => Makespan = 8, Avg Wait = 1.75t.',
    nodes: [
      { id: 'node-1', name: 'Node-1 (8C)', totalCpu: 8, totalRam: 16, availableCpu: 8, availableRam: 16 },
      { id: 'node-2', name: 'Node-2 (8C)', totalCpu: 8, totalRam: 16, availableCpu: 8, availableRam: 16 },
    ],
    tasks: [
      { id: 'T1', name: 'Job-1', arrivalTime: 0, duration: 3, cpuRequired: 8, ramRequired: 16, priority: 1 },
      { id: 'T2', name: 'Job-2', arrivalTime: 0, duration: 4, cpuRequired: 8, ramRequired: 16, priority: 1 },
      { id: 'T3', name: 'Job-3', arrivalTime: 1, duration: 2, cpuRequired: 8, ramRequired: 16, priority: 1 },
      { id: 'T4', name: 'Job-4', arrivalTime: 2, duration: 4, cpuRequired: 8, ramRequired: 16, priority: 1 },
    ],
    expectedBenchmark: {
      strategyId: 'fcfs',
      expectedMakespan: 8,
      expectedAvgWaitTime: 1.75,
      expectedLocalityHitRate: 100,
    },
  },
  {
    id: 'golden-delay-locality',
    name: 'Benchmark #2: Delay Locality Hit',
    category: 'golden-benchmark',
    recommendedStrategyId: 'delay',
    description:
      'Verifies bounded locality waiting: T1 holds Node-1 for 1 tick; T2 arrives at t=1 preferring Node-1, waits 1 tick (within threshold=2), and executes locally at t=2 (100% locality, Makespan = 5).',
    nodes: [
      { id: 'node-1', name: 'Node-1 (8C)', totalCpu: 8, totalRam: 16, availableCpu: 8, availableRam: 16 },
      { id: 'node-2', name: 'Node-2 (8C)', totalCpu: 8, totalRam: 16, availableCpu: 8, availableRam: 16 },
    ],
    tasks: [
      { id: 'T1', name: 'Holder', arrivalTime: 0, duration: 2, cpuRequired: 8, ramRequired: 16, priority: 1, preferredNodeId: 'node-1' },
      { id: 'T2', name: 'Local-Reader', arrivalTime: 1, duration: 3, cpuRequired: 4, ramRequired: 8, priority: 5, preferredNodeId: 'node-1' },
    ],
    expectedBenchmark: {
      strategyId: 'delay',
      expectedMakespan: 5,
      expectedAvgWaitTime: 0.5,
      expectedLocalityHitRate: 100,
    },
  },
];
