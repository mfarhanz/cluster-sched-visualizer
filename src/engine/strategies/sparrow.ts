
import type {
  ClusterNode,
  DecisionLog,
  SchedulerOptions,
  SchedulerStrategy,
  ScheduleDecision,
  Task,
} from '../../types/scheduler';

type QueueEntry =
  | {
      kind: 'task';
      taskId: string;
      endTime: number;
    }
  | {
      kind: 'probe';
      taskId: string;
    };

interface SparrowProbe {
  taskId: string;
  candidateNodeIds: [string, string];
  issuedAt: number;
}

interface SparrowState {
  probes?: Record<string, SparrowProbe>;
  nodeQueues?: Record<string, QueueEntry[]>;
  randomSeed?: number;
}

function canFitTask(node: ClusterNode, task: Task): boolean {
  return (
    node.availableCpu >= task.cpuRequired &&
    node.availableRam >= task.ramRequired
  );
}

/**
 * Deterministic pseudo-random generator.
 */
function nextRandom(state: SparrowState): number {
  let seed = state.randomSeed ?? 123456789;

  seed = (seed * 1664525 + 1013904223) % 4294967296;

  state.randomSeed = seed;

  return seed / 4294967296;
}

/**
 * Selects two distinct worker nodes.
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
 * Removes completed task entries from the head of a worker queue.
 */
function removeCompletedQueueEntries(
  queue: QueueEntry[],
  tick: number
): void {
  while (
    queue.length > 0 &&
    queue[0].kind === 'task' &&
    queue[0].endTime <= tick
  ) {
    queue.shift();
  }
}

/**
 * Removes a task's probe from all worker queues.
 * This cancels the losing probe after a task is assigned.
 */
function removeTaskProbes(
  taskId: string,
  nodeQueues: Record<string, QueueEntry[]>
): void {
  for (const queue of Object.values(nodeQueues)) {
    for (let i = queue.length - 1; i >= 0; i--) {
      if (
        queue[i].kind === 'probe' &&
        queue[i].taskId === taskId
      ) {
        queue.splice(i, 1);
      }
    }
  }
}

class SparrowScheduler implements SchedulerStrategy {
  id = 'sparrow';

  name = 'Sparrow';

  description =
    'Distributed scheduling using persistent worker queue probes and late binding.';

  schedule(
    tick: number,
    tasks: Task[],
    nodes: ClusterNode[],
    _options?: SchedulerOptions,
    state?: Record<string, unknown>
  ): ScheduleDecision {
    const dispatched: ScheduleDecision['dispatched'] = [];
    const logs: DecisionLog[] = [];

    if (!state) {
      return { dispatched, logs };
    }

    const sparrowState = state as SparrowState;

    sparrowState.probes ??= {};
    sparrowState.nodeQueues ??= {};
    sparrowState.randomSeed ??= 123456789;

    const probes = sparrowState.probes;
    const nodeQueues = sparrowState.nodeQueues;

    // Ensure each node has a persistent FIFO queue.
    for (const node of nodes) {
      nodeQueues[node.id] ??= [];
    }

    // Remove completed tasks from queue heads.
    for (const queue of Object.values(nodeQueues)) {
      removeCompletedQueueEntries(queue, tick);
    }

    const pendingTaskIds = new Set(tasks.map((task) => task.id));

    // Clean up stale probes for tasks no longer pending.
    for (const taskId of Object.keys(probes)) {
      if (!pendingTaskIds.has(taskId)) {
        removeTaskProbes(taskId, nodeQueues);
        delete probes[taskId];
      }
    }

    /*
     * PHASE 1: Enqueue each task's probes exactly once.
     *
     * A probe is appended to both selected worker queues.
     * It remains there until it reaches a queue head or loses.
     */
    for (const task of tasks) {
      if (probes[task.id]) {
        continue;
      }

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

      const probe: SparrowProbe = {
        taskId: task.id,
        candidateNodeIds: [workerA.id, workerB.id],
        issuedAt: tick,
      };

      probes[task.id] = probe;

      nodeQueues[workerA.id].push({
        kind: 'probe',
        taskId: task.id,
      });

      nodeQueues[workerB.id].push({
        kind: 'probe',
        taskId: task.id,
      });

      logs.push({
        tick,
        eventType: 'SPARROW_PROBE',
        taskId: task.id,
        message:
          `Sparrow enqueued probe(${task.id}) on ` +
          `${workerA.name} and ${workerB.name}. ` +
          `The probe will remain in both queues until it wins.`,
      });
    }

    /*
     * PHASE 2: Resolve queue-head probes.
     *
     * A task is assigned when its probe reaches the head of
     * one worker queue and that worker can accommodate it.
     */
    const taskById = new Map(tasks.map((task) => [task.id, task]));

    // Prevent a task from being dispatched more than once.
    const dispatchedTaskIds = new Set<string>();

    for (const node of nodes) {
      const queue = nodeQueues[node.id];

      removeCompletedQueueEntries(queue, tick);

      if (queue.length === 0) {
        continue;
      }

      const head = queue[0];

      // A running task at the queue head blocks later probes.
      if (head.kind === 'task') {
        continue;
      }

      const task = taskById.get(head.taskId);

      if (!task) {
        continue;
      }

      if (dispatchedTaskIds.has(task.id)) {
        continue;
      }

      // If resources are unavailable, keep the probe at the head.
      if (!canFitTask(node, task)) {
        continue;
      }

      /*
       * The probe has reached the head of this worker's queue.
       * This worker wins the race for the task.
       */
      dispatched.push({
        task,
        nodeId: node.id,
      });

      dispatchedTaskIds.add(task.id);

      logs.push({
        tick,
        eventType: 'SCHEDULED',
        taskId: task.id,
        nodeId: node.id,
        message:
          `Probe(${task.id}) reached the head of ${node.name}'s queue. ` +
          `Task ${task.id} is assigned to ${node.name}.`,
      });

      // Remove both the winning and losing probes.
      removeTaskProbes(task.id, nodeQueues);
      delete probes[task.id];

      /*
       * Insert the running task at the head of the winning queue.
       * Its execution blocks subsequent probes until endTime.
       */
      queue.unshift({
        kind: 'task',
        taskId: task.id,
        endTime: tick + task.duration,
      });

      // Update the node snapshot to prevent over-allocation
      // during this scheduling call.
      node.availableCpu -= task.cpuRequired;
      node.availableRam -= task.ramRequired;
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
