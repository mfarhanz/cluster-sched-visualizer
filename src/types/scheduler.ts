export type ComputeType = 'cpu' | 'gpu';

export type FitHeuristic = 'first-fit' | 'best-fit' | 'worst-fit';

export interface Task {
  id: string;
  name: string;
  arrivalTime: number;
  duration: number; // execution time in ticks
  cpuRequired: number;
  ramRequired: number; // in GB
  priority: number;
  taskType?: ComputeType; // optional; defaults to 'cpu'
  gangId?: string; // optional; tasks sharing a gangId start together
  preferredNodeId?: string; // optional; target node for data locality
}

export interface TaskPlacement {
  task: Task;
  nodeId: string;
}

export interface ClusterNode {
  id: string;
  name: string;
  totalCpu: number;
  totalRam: number; // in GB
  availableCpu: number;
  availableRam: number;
  nodeType?: ComputeType; // optional; defaults to 'cpu'
  rackId?: string; // optional; assigns node to a rack when cluster has > 2 nodes
}

export type DecisionEventType =
  | 'ARRIVED'
  | 'SCHEDULED'
  | 'DELAYED_LOCALITY'
  | 'GANG_BLOCKED'
  | 'COMPLETED';

export interface DecisionLog {
  tick: number;
  eventType: DecisionEventType;
  taskId: string;
  nodeId?: string;
  message: string;
}

// A task-to-node assignment produced by a scheduling strategy.
export interface Allocation {
  taskId: string;
  taskName: string;
  nodeId: string;
  startTime: number;
  endTime: number;
  waitTime: number;
  isLocal: boolean;    // True if nodeId === preferredNodeId (or no preference)
  gangId?: string;
}

export interface SchedulerOptions {
  delayThreshold?: number;    // Max ticks to wait for locality in case of delay scheduling;  keep for now, not sure what this means
  fitHeuristic?: FitHeuristic;
}

export interface ScheduleDecision {
  dispatched: TaskPlacement[];
  logs: DecisionLog[];
}

/**
 * Strategy Interface:
 * Every scheduling algorithm implements this single contract.
 * Given the current simulation tick, pending queue, and cluster state, it returns the list of tasks 
 * to dispatch at this exact tick (plus decision logs).
 */
export interface SchedulerStrategy {
  id: string;
  name: string;
  description: string;
  schedule(
    tick: number,
    tasks: Task[],
    nodes: ClusterNode[],
    options?: SchedulerOptions,
    state?: Record<string, unknown> // Optional per-strategy state (e.g., delay counters);  keep for now, not sure what this means
  ): ScheduleDecision;
}

export interface SimulationMetrics {
  makespan: number;
  avgWaitTime: number;
  avgTurnaroundTime: number;
  cpuUtilization: number;   // Percentage (0-100)
  ramUtilization: number;   // Percentage (0-100)
  localityHitRate: number;  // Percentage (0-100)
  efficiencyScore: number;  // Theoretical lower-bound ratio (0-100)
}

export interface SimulationResult {
  strategyId: string;
  strategyName: string;
  allocations: Allocation[];
  logs: DecisionLog[];
  metrics: SimulationMetrics;
}

export interface PresetScenario {
  id: string;
  name: string;
  category: 'educational' | 'golden-benchmark';
  description: string;
  recommendedStrategyId?: string;
  hasRacks?: boolean; // Optional flag indicating preset uses rack organization (requires >= 3 racked nodes)
  nodes: ClusterNode[];
  tasks: Task[];
  /** for verifying simulation accuracy against ground truth */
  expectedBenchmark?: {
    strategyId: string;
    expectedMakespan: number;
    expectedAvgWaitTime: number;
    expectedLocalityHitRate?: number;
  };
}
