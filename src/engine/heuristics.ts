import type { ClusterNode, FitHeuristic, Task } from '../types/scheduler';

/**
 * Checks hardware compatibility (GPU tasks require GPU nodes) and free CPU/RAM capacity.
 */
export function canFit(node: ClusterNode, task: Task): boolean {
  const taskType = task.taskType ?? 'cpu';
  const nodeType = node.nodeType ?? 'cpu';

  if (taskType === 'gpu' && nodeType !== 'gpu') {
    return false;
  }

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
 * CPU tasks prefer standard CPU nodes first so GPU nodes remain available for GPU tasks.
 */
export function selectNodeForTask(
  task: Task,
  nodes: ClusterNode[],
  heuristic: FitHeuristic = 'first-fit'
): ClusterNode | null {
  const eligible = nodes.filter((node) => canFit(node, task));
  if (eligible.length === 0) return null;

  const taskType = task.taskType ?? 'cpu';
  const preferredPool =
    taskType === 'cpu'
      ? eligible.filter((n) => (n.nodeType ?? 'cpu') === 'cpu')
      : eligible;

  const candidates = preferredPool.length > 0 ? preferredPool : eligible;

  if (heuristic === 'first-fit') {
    return candidates[0];
  }

  if (heuristic === 'best-fit') {
    return candidates.reduce((best, current) =>
      remainingSlackScore(current, task) < remainingSlackScore(best, task)
        ? current
        : best
    );
  }

  // worst-fit
  return candidates.reduce((worst, current) =>
    remainingSlackScore(current, task) > remainingSlackScore(worst, task)
      ? current
      : worst
  );
}
