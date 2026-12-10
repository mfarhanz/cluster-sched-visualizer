import { useMemo, useState } from 'react';
import type {
  ClusterNode,
  PresetScenario,
  SimulationResult,
  Task,
} from '../types/scheduler';

interface MetricsSummaryProps {
  result: SimulationResult;
  activePreset?: PresetScenario;
  nodes?: ClusterNode[];
  tasks?: Task[];
}

export function MetricsSummary({
  result,
  activePreset,
  nodes = [],
  tasks = [],
}: MetricsSummaryProps) {
  const { metrics } = result;
  const [copiedRow, setCopiedRow] = useState<boolean>(false);

  // Compute network locality & hop breakdown from allocations
  const networkStats = useMemo(() => {
    const nodeMap = new Map<string, ClusterNode>();
    nodes.forEach((n) => nodeMap.set(n.id, n));

    const taskMap = new Map<string, Task>();
    tasks.forEach((t) => taskMap.set(t.id, t));

    let affinityTasks = 0;
    let localHits = 0;
    let intraRackFetches = 0;
    let crossRackFetches = 0;

    for (const alloc of result.allocations) {
      const task = taskMap.get(alloc.taskId);
      if (!task?.preferredNodeId) continue;

      affinityTasks += 1;
      if (alloc.isLocal || alloc.nodeId === task.preferredNodeId) {
        localHits += 1;
      } else {
        const srcRack = nodeMap.get(task.preferredNodeId)?.rackId;
        const dstRack = nodeMap.get(alloc.nodeId)?.rackId;
        if (srcRack && dstRack && srcRack === dstRack) {
          intraRackFetches += 1;
        } else {
          crossRackFetches += 1;
        }
      }
    }

    return {
      affinityTasks,
      localHits,
      intraRackFetches,
      crossRackFetches,
      totalRemoteFetches: intraRackFetches + crossRackFetches,
    };
  }, [result.allocations, nodes, tasks]);

  // Check if this run matches a Golden Verification Benchmark
  const benchmark = activePreset?.expectedBenchmark;
  const isTargetBenchmarkStrategy =
    benchmark && benchmark.strategyId === result.strategyId;

  const isExactMatch =
    isTargetBenchmarkStrategy &&
    metrics.makespan === benchmark.expectedMakespan &&
    Math.abs(metrics.avgWaitTime - benchmark.expectedAvgWaitTime) < 0.01 &&
    (benchmark.expectedLocalityHitRate === undefined ||
      Math.abs(metrics.localityHitRate - benchmark.expectedLocalityHitRate) <
        0.1);

  const handleCopyMarkdownRow = async () => {
    const row = `| ${activePreset?.name ?? 'Custom'} | ${result.strategyName} | ${metrics.makespan}t | ${metrics.avgWaitTime}t | ${metrics.localityHitRate}% | ${metrics.cpuUtilization}% | ${metrics.efficiencyScore}% |`;
    try {
      await navigator.clipboard.writeText(row);
      setCopiedRow(true);
      window.setTimeout(() => setCopiedRow(false), 2000);
    } catch {
      // Ignore clipboard error
    }
  };

  return (
    <div className="space-y-3">
      {/* Golden Benchmark Ground-Truth Verification Banner */}
      {benchmark && (
        <div
          className={`flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 rounded-2xl border text-xs sm:text-sm ${
            isTargetBenchmarkStrategy
              ? isExactMatch
                ? 'bg-emerald-950/60 border-emerald-500/40 text-emerald-200'
                : 'bg-rose-950/60 border-rose-500/40 text-rose-200'
              : 'bg-slate-900/90 border-slate-700 text-slate-200'
          }`}
        >
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="text-[11px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded bg-slate-800 text-slate-100">
              Golden Benchmark
            </span>
            <span>
              Expected for <strong>{benchmark.strategyId.toUpperCase()}</strong>
              : Makespan <strong>{benchmark.expectedMakespan}t</strong>, Avg
              Wait <strong>{benchmark.expectedAvgWaitTime}t</strong>
              {benchmark.expectedLocalityHitRate !== undefined && (
                <>
                  , Locality{' '}
                  <strong>{benchmark.expectedLocalityHitRate}%</strong>
                </>
              )}
            </span>
          </div>

          {isTargetBenchmarkStrategy ? (
            <span
              className={`text-xs font-bold px-3 py-1 rounded-md ${
                isExactMatch
                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                  : 'bg-rose-500/20 text-rose-300 border border-rose-500/40'
              }`}
            >
              {isExactMatch
                ? '✓ 100% Exact Match (0.00% Deviation)'
                : '✕ Deviation Detected'}
            </span>
          ) : (
            <span className="text-xs text-slate-300 italic">
              Switch strategy to {benchmark.strategyId.toUpperCase()} to verify
              ground truth
            </span>
          )}
        </div>
      )}

      {/* Primary KPI Metric Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <MetricCard
          label="Makespan"
          value={`${metrics.makespan}t`}
          subtext="Total completion time"
          accent="text-emerald-400"
          borderAccent="border-t-emerald-500/60"
        />
        <MetricCard
          label="Avg Queue Wait"
          value={`${metrics.avgWaitTime}t`}
          subtext={`Turnaround: ${metrics.avgTurnaroundTime}t`}
          accent="text-amber-400"
          borderAccent="border-t-amber-500/60"
        />
        <MetricCard
          label="CPU Utilization"
          value={`${metrics.cpuUtilization}%`}
          subtext="Cluster-wide core usage"
          accent="text-sky-400"
          borderAccent="border-t-sky-500/60"
        />
        <MetricCard
          label="RAM Utilization"
          value={`${metrics.ramUtilization}%`}
          subtext="Cluster-wide memory usage"
          accent="text-cyan-400"
          borderAccent="border-t-cyan-500/60"
        />
        <MetricCard
          label="Locality Hit Rate"
          value={`${metrics.localityHitRate}%`}
          subtext={
            networkStats.affinityTasks > 0
              ? `${networkStats.localHits}/${networkStats.affinityTasks} local · ${networkStats.totalRemoteFetches} remote`
              : 'No node affinity tasks'
          }
          accent="text-indigo-400"
          borderAccent="border-t-indigo-500/60"
        />
        <MetricCard
          label="Efficiency Score"
          value={`${metrics.efficiencyScore}%`}
          subtext="vs. theoretical bound"
          accent="text-purple-400"
          borderAccent="border-t-purple-500/60"
          action={
            <button
              type="button"
              onClick={handleCopyMarkdownRow}
              className="text-[10px] font-mono text-slate-400 hover:text-white underline cursor-pointer"
              title="Copy single Markdown table row for report"
            >
              {copiedRow ? 'Copied!' : 'Copy Row'}
            </button>
          }
        />
      </div>

      {/* Network Data-Fetch Breakdown Strip (Visible when affinity tasks exist) */}
      {networkStats.affinityTasks > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800/80 bg-slate-900/60 px-4 py-2 text-xs text-slate-300">
          <span className="font-semibold text-slate-200">
            Data Locality &amp; Switch Hop Breakdown:
          </span>
          <div className="flex flex-wrap items-center gap-4 font-mono">
            <span className="text-emerald-300">
              Local Hits: <strong>{networkStats.localHits}</strong> (0 switch
              hops)
            </span>
            <span className="text-amber-300">
              Intra-Rack Fetches: <strong>{networkStats.intraRackFetches}</strong>{' '}
              (2 ToR hops)
            </span>
            <span className="text-rose-300">
              Cross-Rack Fetches: <strong>{networkStats.crossRackFetches}</strong>{' '}
              (4 hops via Cluster Switch)
            </span>
          </div>
        </div>
      )}
    </div>
  );
}

interface MetricCardProps {
  label: string;
  value: string;
  subtext: string;
  accent: string;
  borderAccent: string;
  action?: React.ReactNode;
}

function MetricCard({
  label,
  value,
  subtext,
  accent,
  borderAccent,
  action,
}: MetricCardProps) {
  return (
    <div
      className={`rounded-2xl border border-slate-800/90 border-t-2 ${borderAccent} bg-slate-900/85 backdrop-blur-md p-3.5 flex flex-col justify-between`}
    >
      <div className="flex items-center justify-between gap-1">
        <span className="text-[11px] uppercase tracking-wider text-slate-300 font-semibold">
          {label}
        </span>
        {action}
      </div>
      <div className={`text-2xl font-bold font-mono mt-1.5 ${accent}`}>
        {value}
      </div>
      <div className="text-[11px] text-slate-400 mt-1 truncate" title={subtext}>
        {subtext}
      </div>
    </div>
  );
}
