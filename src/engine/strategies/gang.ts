import type {
  ClusterNode,
  DecisionLog,
  ScheduleDecision,
  SchedulerOptions,
  SchedulerStrategy,
  Task,
  TaskPlacement,
} from '../../types/scheduler';
import { selectNodeForTask } from '../heuristics';

interface GangGroup {
  gangId: string;
  isGang: boolean;
  tasks: Task[];
  arrivalTime: number;
}

export class GangScheduler implements SchedulerStrategy {
  readonly id = 'gang';
  readonly name = 'Gang Scheduling';
  readonly description =
    'Schedules all tasks belonging to a gang at the same simulation tick. A gang is dispatched only when every member can be placed.';

  schedule(
    tick: number,
    tasks: Task[],
    nodes: ClusterNode[],
    options?: SchedulerOptions,
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    _state?: Record<string, unknown>
  ): ScheduleDecision {
    const heuristic = options?.fitHeuristic ?? 'first-fit';
    const workingNodes: ClusterNode[] = nodes.map((node) => ({ ...node }));

    // Group tasks by gangId; Tasks without gangId are treated as independent single-task groups
    const groupedTasks = new Map<string, { isGang: boolean; tasks: Task[] }>();

    for (const task of tasks) {
      const groupId = task.gangId ?? `single-${task.id}`;
      const existing = groupedTasks.get(groupId);

      if (existing) {
        existing.tasks.push(task);
      } else {
        groupedTasks.set(groupId, {
          isGang: Boolean(task.gangId),
          tasks: [task],
        });
      }
    }

    const gangs: GangGroup[] = Array.from(groupedTasks.entries())
      .map(([gangId, group]) => ({
        gangId,
        isGang: group.isGang,
        tasks: group.tasks,
        arrivalTime: Math.min(...group.tasks.map((t) => t.arrivalTime)),
      }))
      .sort((a, b) => a.arrivalTime - b.arrivalTime);

    const dispatched: TaskPlacement[] = [];
    const logs: DecisionLog[] = [];

    for (const gang of gangs) {
      // placing the tasks in the temporary copy of the resources to ensure that the gang is either fully dispatched or not dispatched
      const tentativeNodes = workingNodes.map((node) => ({ ...node }));
      const tentativePlacements: TaskPlacement[] = [];

      // Place larger resource-demand tasks first within the gang.
      // This reduces the chance of a small task consuming capacity needed by a larger gang member.
      const orderedGangTasks = [...gang.tasks].sort(
        (a, b) =>
          b.cpuRequired - a.cpuRequired ||
          b.ramRequired - a.ramRequired
      );

      let gangFits = true;

      for (const task of orderedGangTasks) {
        const selectedNode = selectNodeForTask(task, tentativeNodes, heuristic);

        if (!selectedNode) {
          gangFits = false;
          break;
        }

        // Reserve resources only in the temporary snapshot.
        selectedNode.availableCpu -= task.cpuRequired;
        selectedNode.availableRam -= task.ramRequired;
        tentativePlacements.push({
          task,
          nodeId: selectedNode.id,
        });
      }

      if (!gangFits) {
        if (gang.isGang) {
          logs.push({
            tick,
            eventType: 'GANG_BLOCKED',
            taskId: gang.tasks[0].id,
            message: `Gang '${gang.gangId}' blocked (${tentativePlacements.length}/${gang.tasks.length} tasks fit; waiting for full co-scheduling capacity).`,
          });
        }

        // Nothing from this gang is committed.
        continue;
      }

      // Commit the whole gang's placements since it fits properly.
      dispatched.push(...tentativePlacements);

      // Copy the temporary resource state back into the working nodes.
      for (let i = 0; i < workingNodes.length; i++) {
        workingNodes[i].availableCpu = tentativeNodes[i].availableCpu;
        workingNodes[i].availableRam = tentativeNodes[i].availableRam;
      }
    }

    return { dispatched, logs };
  }
}

export const gangSchedulers: SchedulerStrategy[] = [new GangScheduler()];
