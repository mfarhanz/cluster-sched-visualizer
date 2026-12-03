import type { ClusterNode, FitHeuristic, Task } from '../types/scheduler';

/**
 * Checks if a node has enough free CPU and RAM for a given task.
 */
export function canFit(node: ClusterNode, task: Task): boolean {
  return (
    node.availableCpu >= task.cpuRequired &&
    node.availableRam >= task.ramRequired
  );
}

/**
 * Computes a normalized remaining capacity ratio (0 to 1) after placing the task.
 * Used by Best-Fit (minimizes slack) and Worst-Fit (maximizes slack).
 */
function remainingSlackScore(node: ClusterNode, task: Task): number {
  const cpuSlack = (node.availableCpu - task.cpuRequired) / node.totalCpu;
  const ramSlack = (node.availableRam - task.ramRequired) / node.totalRam;
  return (cpuSlack + ramSlack) / 2;
}

/**
 * Selects an eligible node for a task based on the chosen fit heuristic.
 * Returns null if no node currently has enough resources.
 */
export function selectNodeForTask(
  task: Task,
  nodes: ClusterNode[],
  heuristic: FitHeuristic = 'first-fit'
): ClusterNode | null {
  const eligible = nodes.filter((node) => canFit(node, task));
  if (eligible.length === 0) return null;

  if (heuristic === 'first-fit') {
    return eligible[0];
  }

  if (heuristic === 'best-fit') {
    return eligible.reduce((best, current) =>
      remainingSlackScore(current, task) < remainingSlackScore(best, task)
        ? current
        : best
    );
  }

  // worst-fit
  return eligible.reduce((worst, current) =>
    remainingSlackScore(current, task) > remainingSlackScore(worst, task)
      ? current
      : worst
  );
}
