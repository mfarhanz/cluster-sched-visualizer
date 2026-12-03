/* eslint-disable @typescript-eslint/no-unused-vars */
import type {
  ClusterNode,
  DecisionLog,
  FitHeuristic,
  ScheduleDecision,
  SchedulerOptions,
  SchedulerStrategy,
  Task,
  TaskPlacement,
} from '../../types/scheduler';
import { selectNodeForTask } from '../heuristics';

abstract class GreedyScheduler implements SchedulerStrategy {
  abstract id: string;
  abstract name: string;
  abstract description: string;

  protected abstract heuristic: FitHeuristic;

  schedule(
    tick: number,
    tasks: Task[],
    nodes: ClusterNode[],
    _options?: SchedulerOptions,
    _state?: Record<string, unknown>
  ): ScheduleDecision {
    const workingNodes: ClusterNode[] = nodes.map((node) => ({ ...node }));

    // Greedy bin-packing considers tasks in arrival order (or largest-first if tied)
    // and packs every task that fits into the cluster right now (non-blocking scan).
    const candidateTasks = [...tasks].sort(
      (a, b) => a.arrivalTime - b.arrivalTime
    );

    const dispatched: TaskPlacement[] = [];
    const logs: DecisionLog[] = [];

    for (const task of candidateTasks) {
      const selectedNode = selectNodeForTask(task, workingNodes, this.heuristic);

      if (!selectedNode) {
        continue;
      }

      dispatched.push({
        task,
        nodeId: selectedNode.id,
      });

      selectedNode.availableCpu -= task.cpuRequired;
      selectedNode.availableRam -= task.ramRequired;

      // Log informative bin-packing reasoning when multiple nodes could have fit
      logs.push({
        tick,
        eventType: 'SCHEDULED',
        taskId: task.id,
        nodeId: selectedNode.id,
        message: `[${this.heuristic.toUpperCase()}] Placed ${task.name} on ${selectedNode.name} (remaining: ${selectedNode.availableCpu} CPU, ${selectedNode.availableRam}GB RAM).`,
      });
    }

    // Keep or omit duplicate generic log? Because simulator.ts also logs SCHEDULED
    // keep logs empty here or use a distinct informational note if preferred.
    return { dispatched, logs: [] };
  }
}

export class GreedyFirstFitScheduler extends GreedyScheduler {
  readonly id = 'greedy-first-fit';
  readonly name = 'Greedy (First-Fit)';
  readonly description =
    'Greedily packs every fitting task onto the first node with sufficient CPU and RAM.';

  protected heuristic: FitHeuristic = 'first-fit';
}

export class GreedyBestFitScheduler extends GreedyScheduler {
  readonly id = 'greedy-best-fit';
  readonly name = 'Greedy (Best-Fit)';
  readonly description =
    'Places each task on the node that leaves the smallest remaining resource slack, minimizing fragmentation.';

  protected heuristic: FitHeuristic = 'best-fit';
}

export class GreedyWorstFitScheduler extends GreedyScheduler {
  readonly id = 'greedy-worst-fit';
  readonly name = 'Greedy (Worst-Fit)';
  readonly description =
    'Places each task on the node with the largest remaining capacity, spreading load evenly across nodes.';

  protected heuristic: FitHeuristic = 'worst-fit';
}

export const greedySchedulers: SchedulerStrategy[] = [
  new GreedyFirstFitScheduler(),
  new GreedyBestFitScheduler(),
  new GreedyWorstFitScheduler(),
];
