import type {
  ClusterNode,
  DecisionLog,
  ScheduleDecision,
  SchedulerOptions,
  SchedulerStrategy,
  Task,
  TaskPlacement,
} from '../../types/scheduler';


type TaskOrdering = (a: Task, b: Task) => number;

abstract class IndependentScheduler implements SchedulerStrategy {
  abstract id: string;
  abstract name: string;
  abstract description: string;

  protected abstract compareTasks: TaskOrdering;

  schedule(
    tick: number,
    tasks: Task[],
    nodes: ClusterNode[],
    _options?: SchedulerOptions,
    _state?: Record<string, unknown>
  ): ScheduleDecision {
    // Copy of the existing capacity to ensure no modifications are made on the actual capacity
    const remainingCapacity = nodes.map((node) => ({
      nodeId: node.id,
      availableCpu: node.availableCpu,
      availableRam: node.availableRam,
    }));

    // Sorting based on whatever policy is followed
    // if the policy determines two tasks to be same, then their corresponding order within the tasklist acts as the tiebreaker 
    const orderedTasks = tasks
      .map((task, index) => ({ task, index }))
      .sort(
        (a, b) =>
          this.compareTasks(a.task, b.task) || a.index - b.index
      );

    const dispatched: TaskPlacement[] = [];
    const logs: DecisionLog[] = [];

    for (const { task } of orderedTasks) {
      const selectedNode = remainingCapacity.find(
        (node) =>
          node.availableCpu >= task.cpuRequired &&
          node.availableRam >= task.ramRequired
      );

      // If no suitable node is found, skip for now
      if (!selectedNode) {
        continue;
      }

      dispatched.push({
        task,
        nodeId: selectedNode.nodeId,
      });

      // Reserve resources in the local copy so another task dispatched at
      // this same tick cannot claim the same capacity.
      selectedNode.availableCpu -= task.cpuRequired;
      selectedNode.availableRam -= task.ramRequired;

      // for logging purpose
      logs.push({
        tick,
        eventType: 'SCHEDULED',
        taskId: task.id,
        nodeId: selectedNode.nodeId,
        message: `${this.name} selected ${task.name} and assigned it to ${selectedNode.nodeId}.`,
      });
    }

    return { dispatched, logs };
  }
}

// FCFS - Tasks with earlier arrival times are considered first.
export class FCFSScheduler extends IndependentScheduler {
  readonly id = 'fcfs';
  readonly name = 'First-Come, First-Served';
  readonly description =
    'Schedules eligible tasks in ascending order of arrival time.';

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
