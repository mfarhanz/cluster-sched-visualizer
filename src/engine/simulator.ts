import type {
    Allocation,
    ClusterNode,
    DecisionLog,
    SchedulerOptions,
    SchedulerStrategy,
    SimulationMetrics,
    SimulationResult,
    Task,
} from '../types/scheduler';
import { canFit } from './heuristics';

const MAX_SIMULATION_TICKS = 10000;

/**
 * Runs a complete discrete-time cluster scheduling simulation for a given strategy.
 */
export function runSimulation(
  strategy: SchedulerStrategy,
  initialTasks: Task[],
  initialNodes: ClusterNode[],
  options: SchedulerOptions = {}
): SimulationResult {
  // Deep-clone inputs so original workload & cluster configs remain untouched
  const nodes: ClusterNode[] = initialNodes.map((n) => ({
    ...n,
    availableCpu: n.totalCpu,
    availableRam: n.totalRam,
  }));

  const unarrivedTasks: Task[] = initialTasks
    .map((t) => ({ ...t }))
    .sort((a, b) => a.arrivalTime - b.arrivalTime);

  const pendingTasks: Task[] = [];
  const runningAllocations: Allocation[] = [];
  const completedAllocations: Allocation[] = [];
  const logs: DecisionLog[] = [];

  // Persistent state object passed across ticks for stateful strategies (e.g., Delay Scheduling)
  const strategyState: Record<string, unknown> = {};

  // Track cumulative resource usage per tick for accurate utilization metrics
  let totalCpuTicksUsed = 0;
  let totalRamTicksUsed = 0;

  let tick = 0;

  while (
    (unarrivedTasks.length > 0 ||
      pendingTasks.length > 0 ||
      runningAllocations.length > 0) &&
    tick < MAX_SIMULATION_TICKS
  ) {
    // 1. Release resources for tasks completing at this tick
    for (let i = runningAllocations.length - 1; i >= 0; i--) {
      const alloc = runningAllocations[i];
      if (alloc.endTime <= tick) {
        const node = nodes.find((n) => n.id === alloc.nodeId);
        const task = initialTasks.find((t) => t.id === alloc.taskId);
        if (node && task) {
          node.availableCpu += task.cpuRequired;
          node.availableRam += task.ramRequired;
        }
        completedAllocations.push(alloc);
        runningAllocations.splice(i, 1);

        logs.push({
          tick,
          eventType: 'COMPLETED',
          taskId: alloc.taskId,
          nodeId: alloc.nodeId,
          message: `Task ${alloc.taskName} (${alloc.taskId}) finished on ${alloc.nodeId}.`,
        });
      }
    }

    // 2. Move newly arrived tasks into the pending queue
    while (
      unarrivedTasks.length > 0 &&
      unarrivedTasks[0].arrivalTime <= tick
    ) {
      const arrived = unarrivedTasks.shift()!;
      pendingTasks.push(arrived);
      logs.push({
        tick,
        eventType: 'ARRIVED',
        taskId: arrived.id,
        message: `Task ${arrived.name} (${arrived.id}) arrived [CPU: ${arrived.cpuRequired}, RAM: ${arrived.ramRequired}GB, Dur: ${arrived.duration}].`,
      });
    }

    // 3. Ask the scheduling strategy for placements at this tick
    if (pendingTasks.length > 0) {
      // Pass shallow clones of nodes & pending queue so strategies can simulate placements safely
      const nodeSnapshots = nodes.map((n) => ({ ...n }));
      const pendingSnapshot = [...pendingTasks];

      // Provide runtime information to stateful schedulers such as Sparrow.
      // This allows them to estimate worker load and implement late binding.
      strategyState['simulationTick'] = tick;

      strategyState['runningAllocations'] = runningAllocations.map((allocation) => ({
        nodeId: allocation.nodeId,
        endTime: allocation.endTime,
      }));

      const decision = strategy.schedule(
        tick,
        pendingSnapshot,
        nodeSnapshots,
        options,
        strategyState
      );

      // Record any strategy-specific logs (e.g., DELAYED_LOCALITY, GANG_BLOCKED)
      logs.push(...decision.logs);

      // Apply authoritative resource allocation for each dispatched task
      for (const placement of decision.dispatched) {
        const node = nodes.find((n) => n.id === placement.nodeId);
        const pendingIndex = pendingTasks.findIndex(
          (t) => t.id === placement.task.id
        );

        if (!node || pendingIndex === -1) continue;

        const task = pendingTasks[pendingIndex];

        // Guard against over-allocation
        if (!canFit(node, task)) {
          logs.push({
            tick,
            eventType: 'GANG_BLOCKED',
            taskId: task.id,
            nodeId: node.id,
            message: `Engine rejected invalid placement of ${task.id} on ${node.id} (insufficient resources).`,
          });
          continue;
        }

        // Deduct resources
        node.availableCpu -= task.cpuRequired;
        node.availableRam -= task.ramRequired;

        // Remove from pending queue
        pendingTasks.splice(pendingIndex, 1);

        const isLocal =
          !task.preferredNodeId || task.preferredNodeId === node.id;

        const allocation: Allocation = {
          taskId: task.id,
          taskName: task.name,
          nodeId: node.id,
          startTime: tick,
          endTime: tick + task.duration,
          waitTime: tick - task.arrivalTime,
          isLocal,
          gangId: task.gangId,
        };

        runningAllocations.push(allocation);

        logs.push({
          tick,
          eventType: 'SCHEDULED',
          taskId: task.id,
          nodeId: node.id,
          message: `Scheduled ${task.name} (${task.id}) -> ${node.name} (wait: ${allocation.waitTime}t, local: ${isLocal ? 'yes' : 'no'}).`,
        });
      }
    }

    // 4. Accumulate active resource usage if work is still ongoing
    if (
      unarrivedTasks.length > 0 ||
      pendingTasks.length > 0 ||
      runningAllocations.length > 0
    ) {
      for (const node of nodes) {
        totalCpuTicksUsed += node.totalCpu - node.availableCpu;
        totalRamTicksUsed += node.totalRam - node.availableRam;
      }
      tick++;
    }
  }

  const metrics = calculateMetrics(
    completedAllocations,
    initialTasks,
    initialNodes,
    tick,
    totalCpuTicksUsed,
    totalRamTicksUsed
  );

  return {
    strategyId: strategy.id,
    strategyName: strategy.name,
    allocations: completedAllocations,
    logs,
    metrics,
  };
}

/**
 * Computes makespan, queue wait times, resource utilization, locality rate,
 * and the theoretical lower-bound efficiency score.
 */
function calculateMetrics(
  allocations: Allocation[],
  tasks: Task[],
  nodes: ClusterNode[],
  makespan: number,
  totalCpuTicksUsed: number,
  totalRamTicksUsed: number
): SimulationMetrics {
  if (allocations.length === 0 || makespan === 0) {
    return {
      makespan: 0,
      avgWaitTime: 0,
      avgTurnaroundTime: 0,
      cpuUtilization: 0,
      ramUtilization: 0,
      localityHitRate: 0,
      efficiencyScore: 0,
    };
  }

  const totalWait = allocations.reduce((sum, a) => sum + a.waitTime, 0);
  const totalTurnaround = allocations.reduce(
    (sum, a) => sum + (a.endTime - (a.startTime - a.waitTime)),
    0
  );
  const localHits = allocations.filter((a) => a.isLocal).length;

  const totalClusterCpu = nodes.reduce((sum, n) => sum + n.totalCpu, 0);
  const totalClusterRam = nodes.reduce((sum, n) => sum + n.totalRam, 0);

  const cpuUtilization =
    totalClusterCpu > 0
      ? (totalCpuTicksUsed / (totalClusterCpu * makespan)) * 100
      : 0;

  const ramUtilization =
    totalClusterRam > 0
      ? (totalRamTicksUsed / (totalClusterRam * makespan)) * 100
      : 0;

  // Theoretical makespan lower bound (critical path vs. total resource volume)
  const maxSingleDuration = Math.max(...tasks.map((t) => t.duration), 0);
  const totalCpuDemand = tasks.reduce(
    (sum, t) => sum + t.cpuRequired * t.duration,
    0
  );
  const totalRamDemand = tasks.reduce(
    (sum, t) => sum + t.ramRequired * t.duration,
    0
  );

  const idealMakespan = Math.max(
    maxSingleDuration,
    totalClusterCpu > 0 ? totalCpuDemand / totalClusterCpu : 0,
    totalClusterRam > 0 ? totalRamDemand / totalClusterRam : 0
  );

  const rawEfficiency =
    makespan > 0 ? Math.min(100, (idealMakespan / makespan) * 100) : 0;

  return {
    makespan,
    avgWaitTime: Number((totalWait / allocations.length).toFixed(2)),
    avgTurnaroundTime: Number((totalTurnaround / allocations.length).toFixed(2)),
    cpuUtilization: Number(cpuUtilization.toFixed(1)),
    ramUtilization: Number(ramUtilization.toFixed(1)),
    localityHitRate: Number(
      ((localHits / allocations.length) * 100).toFixed(1)
    ),
    efficiencyScore: Number(rawEfficiency.toFixed(1)),
  };
}
