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

export class DelayScheduler implements SchedulerStrategy {
  readonly id = 'delay';
  readonly name = 'Delay Scheduling';
  readonly description =
    'Prioritizes data locality by waiting for a task’s preferred node before allowing non-local placement after a configurable delay threshold.';

  schedule(
    tick: number,
    tasks: Task[],
    nodes: ClusterNode[],
    options?: SchedulerOptions,
    state?: Record<string, unknown>
  ): ScheduleDecision {
    const workingNodes: ClusterNode[] = nodes.map((node) => ({ ...node }));

    const heuristic = options?.fitHeuristic ?? 'first-fit';
    const delayThreshold = Math.max(0, options?.delayThreshold ?? 3);

    // Retrieve persistent per-task waiting counters from simulator state.
    const delayState = state as DelayState | undefined;

    if (!delayState) {
      throw new Error(
        'DelayScheduler requires persistent strategy state from the simulator.'
      );
    }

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
      let selectedNode: ClusterNode | null = null;

      // Tasks without a preferred node do not need to wait for locality.
      if (!task.preferredNodeId) {
        selectedNode = selectNodeForTask(
          task,
          workingNodes,
          heuristic
        );
      } else {
        const preferredNode = workingNodes.find(
          (node) => node.id === task.preferredNodeId
        );

        // Schedule immediately if the preferred node can fit the task.
        if (preferredNode && canFit(preferredNode, task)) {
          selectedNode = preferredNode;
        } else {
          const currentWait =
            waitTicksByTaskId[task.id] ?? 0;

          // The task has not reached its delay threshold yet.
          if (currentWait < delayThreshold) {
            waitTicksByTaskId[task.id] = currentWait + 1;

            logs.push({
              tick,
              eventType: 'DELAYED_LOCALITY',
              taskId: task.id,
              nodeId: task.preferredNodeId,
              message:
                `Task ${task.name} delayed for data locality. ` +
                `Preferred node ${task.preferredNodeId} is unavailable ` +
                `(wait ${currentWait + 1}/${delayThreshold}).`,
            });

            continue;
          }

          // Threshold reached: permit non-local execution.
          selectedNode = selectNodeForTask(
            task,
            workingNodes,
            heuristic
          );
        }
      }

      // No suitable node currently has sufficient resources.
      if (!selectedNode) {
        continue;
      }

      dispatched.push({
        task,
        nodeId: selectedNode.id,
      });

      selectedNode.availableCpu -= task.cpuRequired;
      selectedNode.availableRam -= task.ramRequired;

      // Clear the waiting counter once the task has been dispatched.
      delete waitTicksByTaskId[task.id];
    }

    return { dispatched, logs };
  }
}

export const delayScheduler = new DelayScheduler();
