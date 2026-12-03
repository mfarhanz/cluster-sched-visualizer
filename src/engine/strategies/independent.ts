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

type TaskOrdering = (a: Task, b: Task) => number;

abstract class IndependentScheduler implements SchedulerStrategy {
  abstract id: string;
  abstract name: string;
  abstract description: string;

  protected abstract compareTasks: TaskOrdering;
  protected strictHeadOfLine = false;

  schedule(
    _tick: number,
    tasks: Task[],
    nodes: ClusterNode[],
    options?: SchedulerOptions,
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    _state?: Record<string, unknown>
  ): ScheduleDecision {
    // making a copy just for visual simulation to ensure no modifications are made on the actual nodes
    const workingNodes: ClusterNode[] = nodes.map((node) => ({ ...node }));

    // Sorting based on whatever policy is followed
    // if the policy determines two tasks to be same, then their corresponding order in the tasklist acts as the tiebreaker 
    const orderedTasks = tasks
      .map((task, index) => ({ task, index }))
      .sort(
        (a, b) => this.compareTasks(a.task, b.task) || a.index - b.index
      );

    const dispatched: TaskPlacement[] = [];
    const logs: DecisionLog[] = [];
    const heuristic = options?.fitHeuristic ?? 'first-fit';

    for (const { task } of orderedTasks) {
      const selectedNode = selectNodeForTask(task, workingNodes, heuristic);

      // If no suitable node is found, skip for now
      if (!selectedNode) {
        // In case of strict FCFS without backfilling, Head-of-Line blocks subsequent tasks
        if (this.strictHeadOfLine) break;
        continue;
      }

      dispatched.push({
        task,
        nodeId: selectedNode.id,
      });

      // Reserve resources in the local copy so another task dispatched at
      // this same tick cannot claim the same capacity.
      selectedNode.availableCpu -= task.cpuRequired;
      selectedNode.availableRam -= task.ramRequired;

      // Note: simulator.ts logs the authoritative 'SCHEDULED' event upon dispatch, so logging not needed here
    }

    return { dispatched, logs };
  }
}

// FCFS - Tasks with earlier arrival times are considered first.
export class FCFSScheduler extends IndependentScheduler {
  readonly id = 'fcfs';
  readonly name = 'First-Come, First-Served';
  readonly description =
    'Schedules eligible tasks in ascending order of arrival time (with Head-of-Line blocking).';
  
  protected override strictHeadOfLine = true;

  protected compareTasks: TaskOrdering = (a, b) =>
    a.arrivalTime - b.arrivalTime;
}

// SJF - The shortest task in the current pending queue is considered first
export class SJFScheduler extends IndependentScheduler {
  readonly id = 'sjf';
  readonly name = 'Shortest Job First';
  readonly description =
    'Schedules the shortest currently pending tasks first.';

  protected compareTasks: TaskOrdering = (a, b) =>
    a.duration - b.duration || a.arrivalTime - b.arrivalTime;
}


// Priority Scheduling.
export class PriorityScheduler extends IndependentScheduler {
  readonly id = 'priority';
  readonly name = 'Priority Scheduling';
  readonly description =
    'Schedules tasks with the highest numeric priority first.';

  protected compareTasks: TaskOrdering = (a, b) =>
    b.priority - a.priority || a.arrivalTime - b.arrivalTime;
}

// Ready-to-register instances of the independent scheduling policies
export const independentSchedulers: SchedulerStrategy[] = [
  new FCFSScheduler(),
  new SJFScheduler(),
  new PriorityScheduler(),
];
