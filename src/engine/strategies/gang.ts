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
  tasks: Task[];
  arrivalTime: number;
}

export class GangScheduler implements SchedulerStrategy {
  readonly id = 'gang';
  readonly name = 'Gang Scheduling';
  readonly description =
    'Schedules all tasks belonging to a gang at the same simulation tick. A gang is dispatched only when every member can be placed.';

  schedule(
    _tick: number,
    tasks: Task[],
    nodes: ClusterNode[],
    options?: SchedulerOptions,
    _state?: Record<string, unknown>
  ): ScheduleDecision {
    const heuristic = options?.fitHeuristic ?? 'first-fit';

    // making a copy just for visual simulation to ensure no modifications are made on the actual nodes
    const workingNodes: ClusterNode[] = nodes.map((node) => ({
      ...node,
    }));

    // Group tasks by gangId. Tasks without gangId are treated as independent single-task gangs.
    const groupedTasks = new Map<string, Task[]>();

    for (const task of tasks) {
      const groupId = task.gangId ?? `single-${task.id}`;

      if (!groupedTasks.has(groupId)) {
        groupedTasks.set(groupId, []);
      }

      groupedTasks.get(groupId)!.push(task);
    }

    const gangs: GangGroup[] = Array.from(groupedTasks.entries())
      .map(([gangId, gangTasks]) => ({
        gangId,
        tasks: gangTasks,
        arrivalTime: Math.min(
          ...gangTasks.map((task) => task.arrivalTime)
        ),
      }))
      .sort((a, b) => a.arrivalTime - b.arrivalTime);

    const dispatched: TaskPlacement[] = [];
    const logs: DecisionLog[] = [];

    for (const gang of gangs) {
      // placing the tasks in the temporary copy of the resources to ensure that the gang is either fully dispatched or not dispatched
      const tentativeNodes = workingNodes.map((node) => ({
        ...node,
      }));

      const tentativePlacements: TaskPlacement[] = [];
      let gangFits = true;

      // Place larger resource-demand tasks first within the gang.
      // This reduces the chance of a small task consuming capacity needed by a larger gang member.
      const orderedGangTasks = [...gang.tasks].sort(
        (a, b) =>
          b.cpuRequired - a.cpuRequired ||
          b.ramRequired - a.ramRequired
      );

      for (const task of orderedGangTasks) {
        const selectedNode = selectNodeForTask(
          task,
          tentativeNodes,
          heuristic
        );

        if (!selectedNode) {
          gangFits = false;
          break;
        }

        tentativePlacements.push({
          task,
          nodeId: selectedNode.id,
        });

        // Reserve resources only in the temporary snapshot.
        selectedNode.availableCpu -= task.cpuRequired;
        selectedNode.availableRam -= task.ramRequired;
      }

      if (!gangFits) {
        // Nothing from this gang is committed.
        continue;
      }

      // Commit the whole gang's placements since it fits properly.
      dispatched.push(...tentativePlacements);

      // Copy the temporary resource state back into the working nodes.
      for (let i = 0; i < workingNodes.length; i++) {
        workingNodes[i].availableCpu =
          tentativeNodes[i].availableCpu;

        workingNodes[i].availableRam =
          tentativeNodes[i].availableRam;
      }
    }

    return { dispatched, logs };
  }
}

export const gangScheduler: SchedulerStrategy = new GangScheduler();
