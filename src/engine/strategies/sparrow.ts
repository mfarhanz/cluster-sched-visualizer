import type {
  ClusterNode,
  DecisionLog,
  SchedulerStrategy,
  ScheduleDecision,
  Task,
} from '../../types/scheduler';

interface SparrowProbe {
  taskId: string;
  candidateNodeIds: [string, string];
  issuedAt: number;
}

interface SparrowState {
  probes?: Record<string, SparrowProbe>;
  randomSeed?: number;
}

interface RunningTaskSnapshot {
  nodeId: string;
  endTime: number;
}

function canFitTask(node: ClusterNode, task: Task): boolean {
  return (
    node.availableCpu >= task.cpuRequired &&
    node.availableRam >= task.ramRequired
  );
}

/**
 * Deterministic pseudo-random generator.
 * This avoids Math.random() so simulation results remain reproducible.
 */
function nextRandom(state: SparrowState): number {
  let seed = state.randomSeed ?? 123456789;

  seed = (seed * 1664525 + 1013904223) % 4294967296;

  state.randomSeed = seed;

  return seed / 4294967296;
}

/**
 * Samples two distinct workers using Sparrow's randomized probing concept.
 */
function sampleTwoWorkers(
  nodes: ClusterNode[],
  state: SparrowState
): [ClusterNode, ClusterNode] | null {
  if (nodes.length < 2) return null;

  const firstIndex = Math.floor(nextRandom(state) * nodes.length);

  let secondIndex = Math.floor(nextRandom(state) * nodes.length);

  while (secondIndex === firstIndex) {
    secondIndex = Math.floor(nextRandom(state) * nodes.length);
  }

  return [nodes[firstIndex], nodes[secondIndex]];
}

/**
 * Estimates the load of a worker.
 *
 * The estimate includes:
 * - current CPU utilization
 * - current RAM utilization
 * - number of currently running tasks
 *
 * This is a simulator approximation of worker queue information.
 */
function estimateWorkerLoad(
  node: ClusterNode,
  runningTasks: RunningTaskSnapshot[],
  tick: number
): number {
  const cpuUsed = node.totalCpu - node.availableCpu;
  const ramUsed = node.totalRam - node.availableRam;

  const cpuUtilization =
    node.totalCpu > 0 ? cpuUsed / node.totalCpu : 1;

  const ramUtilization =
    node.totalRam > 0 ? ramUsed / node.totalRam : 1;

  const runningCount = runningTasks.filter(
    (task) => task.nodeId === node.id && task.endTime > tick
  ).length;

  return (
    cpuUtilization * 0.45 +
    ramUtilization * 0.45 +
    runningCount * 0.1
  );
}

class SparrowScheduler implements SchedulerStrategy {
  id = 'sparrow';

  name = 'Sparrow';

  description =
    'Distributed scheduling using randomized two-worker probing and late binding.';

  schedule(
    tick: number,
    tasks: Task[],
    nodes: ClusterNode[],
    _options?: Record<string, unknown>,
    state?: Record<string, unknown>
  ): ScheduleDecision {
    const dispatched: ScheduleDecision['dispatched'] = [];
    const logs: DecisionLog[] = [];

    if (!state) {
      return { dispatched, logs };
    }

    const sparrowState = state as SparrowState;

    sparrowState.probes ??= {};
    sparrowState.randomSeed ??= 123456789;

    const probes = sparrowState.probes;

    const runningTasks =
      (state['runningAllocations'] as RunningTaskSnapshot[] | undefined) ?? [];

    const taskIds = new Set(tasks.map((task) => task.id));

    // Remove stale probes for tasks no longer waiting in the queue.
    for (const taskId of Object.keys(probes)) {
      if (!taskIds.has(taskId)) {
        delete probes[taskId];
      }
    }

    const availableTasks = [...tasks];

    for (const task of availableTasks) {
      const existingProbe = probes[task.id];

      /*
       * Phase 1: Late binding.
       *
       * A probe issued during an earlier tick is now evaluated using
       * the current worker state, rather than the state when probed.
       */
      if (existingProbe && existingProbe.issuedAt < tick) {
        const candidates = existingProbe.candidateNodeIds
          .map((nodeId) => nodes.find((node) => node.id === nodeId))
          .filter((node): node is ClusterNode => node !== undefined)
          .filter((node) => canFitTask(node, task));

        if (candidates.length > 0) {
          candidates.sort(
            (a, b) =>
              estimateWorkerLoad(a, runningTasks, tick) -
              estimateWorkerLoad(b, runningTasks, tick)
          );

          const selectedNode = candidates[0];

          dispatched.push({
            task,
            nodeId: selectedNode.id,
          });

          logs.push({
            tick,
            eventType: 'SCHEDULED',
            taskId: task.id,
            nodeId: selectedNode.id,
            message:
              `Sparrow late-bound task ${task.id} to ` +
              `${selectedNode.name} after probing two workers.`,
          });

          delete probes[task.id];

          // Update a local resource snapshot to prevent overcommit
          // when this strategy dispatches multiple tasks in one tick.
          selectedNode.availableCpu -= task.cpuRequired;
          selectedNode.availableRam -= task.ramRequired;

          continue;
        }

        // Neither worker can currently fit the task.
        // Remove the old probe and issue a fresh probe below.
        delete probes[task.id];
      }

      /*
       * Phase 2: Randomized probing.
       *
       * The scheduler agent selects two workers and waits until
       * the following simulation tick to evaluate their state.
       */
      if (!probes[task.id]) {
        const sampledWorkers = sampleTwoWorkers(nodes, sparrowState);

        if (!sampledWorkers) {
          logs.push({
            tick,
            eventType: 'GANG_BLOCKED',
            taskId: task.id,
            message:
              `Sparrow requires at least two workers to probe task ${task.id}.`,
          });

          continue;
        }

        const [workerA, workerB] = sampledWorkers;

        probes[task.id] = {
          taskId: task.id,
          candidateNodeIds: [workerA.id, workerB.id],
          issuedAt: tick,
        };

        logs.push({
          tick,
          eventType: 'SPARROW_PROBE',
          taskId: task.id,
          message:
            `Sparrow agent probed ${workerA.name} and ${workerB.name} ` +
            `for task ${task.id}. Late binding will occur next tick.`,
        });
      }
    }

    return {
      dispatched,
      logs,
    };
  }
}

export const sparrowSchedulers: SchedulerStrategy[] = [
  new SparrowScheduler(),
];