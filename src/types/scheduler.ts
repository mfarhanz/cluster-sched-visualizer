export interface Task {
  id: string;
  arrivalTime: number;
  duration: number;
  cpuRequired: number;
  ramRequired: number;
  priority: number;
  gangId?: string;
  preferredNodeId?: string;
}


export interface ClusterNode {
  id: string;
  totalCPU: number;
  totalRAM: number;
  availableCPU: number;
  availableRAM: number;
}

// A task-to-node assignment produced by a scheduling strategy.
// The simulation engine can use startTime and endTime to build the execution timeline and release resources when the task completes
export interface Allocation {
  taskId: string;
  nodeId: string;
  startTime: number;
  endTime: number;
}

// Common contract implemented by every scheduling strategy.
export interface SchedulerStrategy {
  id: string;
  name: string;

  /**
   * @param tasks Tasks currently eligible to be considered for scheduling.
   * @param nodes Cluster nodes and their current available capacities.
   * @param currentTime Current simulation time.
   * @returns Proposed task-to-node allocations.
   */
  
  schedule(
    tasks: readonly Task[],
    nodes: readonly ClusterNode[],
    currentTime: number
  ): Allocation[];
}
