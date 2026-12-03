import type {
  ClusterNode,
  DecisionLog,
  ScheduleDecision,
  SchedulerOptions,
  SchedulerStrategy,
  Task,
  TaskPlacement,
} from '../../types/scheduler';
import { canFit, selectNodeForTask } from '../heuristics';

// to indicate how long each task is currently waiting for 
type DelayState = {
  waitTicksByTaskId: Record<string, number>;
};

const DEFAULT_DELAY_THRESHOLD = 2;

export class DelayScheduler implements SchedulerStrategy {
  readonly id = 'delay';
  readonly name = 'Delay Scheduling';
  readonly description =
    "Prioritizes data locality by waiting for a task's preferred node before allowing non-local placement after a configurable delay threshold.";

  schedule(
    tick: number,
    tasks: Task[],
    nodes: ClusterNode[],
    options?: SchedulerOptions,
    state?: Record<string, unknown>
  ): ScheduleDecision {
    const workingNodes: ClusterNode[] = nodes.map((node) => ({ ...node }));

    const heuristic = options?.fitHeuristic ?? 'first-fit';
    const delayThreshold = Math.max(0, options?.delayThreshold ?? DEFAULT_DELAY_THRESHOLD);

    // Safely initialize persistent per-task waiting counters in simulator state
    const delayState = (state ?? {}) as DelayState;
    if (!delayState.waitTicksByTaskId) {
      delayState.waitTicksByTaskId = {};
    }
    const waitTicksByTaskId = delayState.waitTicksByTaskId;

    const dispatched: TaskPlacement[] = [];
    const logs: DecisionLog[] = [];

    const orderedTasks = [...tasks].sort(
      (a, b) => a.arrivalTime - b.arrivalTime
    );

    for (const task of orderedTasks) {
      let selectedNode: ClusterNode | null;

      // Tasks without a preferred node do not need to wait for locality
      if (!task.preferredNodeId) {
        selectedNode = selectNodeForTask(task, workingNodes, heuristic);
      } else {
        const preferredNode = workingNodes.find(
          (node) => node.id === task.preferredNodeId
        );

        // Schedule immediately if the preferred node can fit the task
        if (preferredNode && canFit(preferredNode, task)) {
          selectedNode = preferredNode;
        } else {
          const currentWait = waitTicksByTaskId[task.id] ?? 0;

          // Hold task until delayThreshold is reached
          if (currentWait < delayThreshold) {
            waitTicksByTaskId[task.id] = currentWait + 1;

            logs.push({
              tick,
              eventType: 'DELAYED_LOCALITY',
              taskId: task.id,
              nodeId: task.preferredNodeId,
              message: `Delayed ${task.name} (${task.id}) for data locality on ${task.preferredNodeId} (skip ${currentWait + 1}/${delayThreshold}).`,
            });

            continue;
          }

          // Only in case threshold reached, fall back to non-local placement
          selectedNode = selectNodeForTask(task, workingNodes, heuristic);
        }
      }

      // When no suitable node currently has sufficient resources
      if (!selectedNode) {
        continue;
      }

      dispatched.push({
        task,
        nodeId: selectedNode.id,
      });

      selectedNode.availableCpu -= task.cpuRequired;
      selectedNode.availableRam -= task.ramRequired;

      // Clear the waiting counter once task is dispatched
      delete waitTicksByTaskId[task.id];
    }

    return { dispatched, logs };
  }
}

export const delaySchedulers: SchedulerStrategy[] = [new DelayScheduler()];
