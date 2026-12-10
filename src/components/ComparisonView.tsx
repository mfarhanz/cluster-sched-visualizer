import { useMemo, useState } from 'react';
import { runSimulation } from '../engine/simulator';
import type {
  ClusterNode,
  SchedulerOptions,
  SchedulerStrategy,
  SimulationResult,
  Task,
} from '../types/scheduler';

interface ComparisonViewProps {
  strategies: SchedulerStrategy[];
  nodes: ClusterNode[];
  tasks: Task[];
  options: SchedulerOptions;
  activeStrategyId: string;
  onSelectStrategy: (strategyId: string) => void;
}

type SortKey = 'default' | 'makespan' | 'wait' | 'locality' | 'efficiency';

function getPolicyFamily(strategyId: string): { label: string; style: string } {
  if (strategyId.includes('delay')) {
    return {
      label: 'Delay',
      style: 'bg-amber-950/80 border-amber-500/40 text-amber-300',
    };
  }
  if (strategyId.includes('gang')) {
    return {
      label: 'Gang',
      style: 'bg-purple-950/80 border-purple-500/40 text-purple-300',
    };
  }
  if (strategyId.includes('greedy') || strategyId.includes('fit')) {
    return {
      label: 'Greedy',
      style: 'bg-sky-950/80 border-sky-500/40 text-sky-300',
    };
  }
  return {
    label: 'Independent',
    style: 'bg-slate-800/90 border-slate-700 text-slate-300',
  };
}

export function ComparisonView({
  strategies,
  nodes,
  tasks,
  options,
  activeStrategyId,
  onSelectStrategy,
}: ComparisonViewProps) {
  const [sortBy, setSortBy] = useState<SortKey>('default');
  const [copiedTable, setCopiedTable] = useState<boolean>(false);

  const results: SimulationResult[] = useMemo(() => {
    return strategies.map((strategy) =>
      runSimulation(strategy, tasks, nodes, options)
    );
  }, [strategies, nodes, tasks, options]);

  const sortedResults = useMemo(() => {
    const copy = [...results];
    switch (sortBy) {
      case 'makespan':
        return copy.sort((a, b) => a.metrics.makespan - b.metrics.makespan);
      case 'wait':
        return copy.sort(
          (a, b) => a.metrics.avgWaitTime - b.metrics.avgWaitTime
        );
      case 'locality':
        return copy.sort(
          (a, b) => b.metrics.localityHitRate - a.metrics.localityHitRate
        );
      case 'efficiency':
        return copy.sort(
          (a, b) => b.metrics.efficiencyScore - a.metrics.efficiencyScore
        );
      default:
        return copy;
    }
  }, [results, sortBy]);

  const bestMakespan = useMemo(
    () =>
      results.length > 0
        ? Math.min(...results.map((r) => r.metrics.makespan))
        : 0,
    [results]
  );
  const bestAvgWait = useMemo(
    () =>
      results.length > 0
        ? Math.min(...results.map((r) => r.metrics.avgWaitTime))
        : 0,
    [results]
  );
  const bestEfficiency = useMemo(
    () =>
      results.length > 0
        ? Math.max(...results.map((r) => r.metrics.efficiencyScore))
        : 0,
    [results]
  );
  const bestLocality = useMemo(
    () =>
      results.length > 0
        ? Math.max(...results.map((r) => r.metrics.localityHitRate))
        : 0,
    [results]
  );

  const handleCopyMarkdownTable = async () => {
    const header =
      '| Strategy | Makespan | Avg Wait | Turnaround | CPU Util | RAM Util | Locality Hit | Efficiency |\n| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |';
    const rows = sortedResults.map(
      (r) =>
        `| ${r.strategyName} | ${r.metrics.makespan}t | ${r.metrics.avgWaitTime}t | ${r.metrics.avgTurnaroundTime}t | ${r.metrics.cpuUtilization}% | ${r.metrics.ramUtilization}% | ${r.metrics.localityHitRate}% | ${r.metrics.efficiencyScore}% |`
    );
    try {
      await navigator.clipboard.writeText([header, ...rows].join('\n'));
      setCopiedTable(true);
      window.setTimeout(() => setCopiedTable(false), 2000);
    } catch {
      // Ignore clipboard restriction
    }
  };

  return (
    <div className="rounded-2xl border border-slate-800/90 bg-slate-900/85 backdrop-blur-md p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-bold uppercase tracking-wider text-slate-200">
            Side-by-Side Policy Comparison Matrix
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Evaluates all {strategies.length} scheduling strategies on the
            identical cluster &amp; workload. Click any row to open its Gantt
            timeline.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as SortKey)}
            className="bg-slate-950/90 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-blue-500"
            aria-label="Sort strategies by metric"
          >
            <option value="default">Sort: Policy Order</option>
            <option value="makespan">Sort: Lowest Makespan</option>
            <option value="wait">Sort: Lowest Avg Wait</option>
            <option value="locality">Sort: Highest Locality</option>
            <option value="efficiency">Sort: Highest Efficiency</option>
          </select>

          <button
            type="button"
            onClick={handleCopyMarkdownTable}
            className={`px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${
              copiedTable
                ? 'bg-emerald-950/80 border-emerald-500/40 text-emerald-300'
                : 'bg-slate-950/90 border-slate-700 text-slate-200 hover:border-blue-500/50 hover:text-white'
            }`}
          >
            {copiedTable ? '✓ Copied Table' : 'Copy Markdown Table'}
          </button>
        </div>
      </div>

      <div className="overflow-x-auto rounded-xl border border-slate-800/80">
        <table className="w-full text-left border-collapse text-xs sm:text-sm">
          <thead>
            <tr className="border-b border-slate-800 text-[11px] uppercase tracking-wider text-slate-300 bg-slate-950/75">
              <th className="py-3 px-3.5">Strategy</th>
              <th className="py-3 px-3.5">Family</th>
              <th className="py-3 px-3.5 text-right">Makespan</th>
              <th className="py-3 px-3.5 text-right">Avg Wait</th>
              <th className="py-3 px-3.5 text-right">Turnaround</th>
              <th className="py-3 px-3.5 text-right">CPU Util</th>
              <th className="py-3 px-3.5 text-right">RAM Util</th>
              <th className="py-3 px-3.5 text-right">Locality</th>
              <th className="py-3 px-3.5">Efficiency Score</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/60">
            {sortedResults.map((res) => {
              const { metrics } = res;
              const isSelected = res.strategyId === activeStrategyId;
              const isMakespanBest = metrics.makespan === bestMakespan;
              const isWaitBest =
                Math.abs(metrics.avgWaitTime - bestAvgWait) < 0.01;
              const isEfficiencyBest =
                Math.abs(metrics.efficiencyScore - bestEfficiency) < 0.01;
              const isLocalityBest =
                Math.abs(metrics.localityHitRate - bestLocality) < 0.01;
              const family = getPolicyFamily(res.strategyId);

              return (
                <tr
                  key={res.strategyId}
                  onClick={() => onSelectStrategy(res.strategyId)}
                  className={`cursor-pointer transition-colors ${
                    isSelected
                      ? 'bg-blue-950/45 hover:bg-blue-950/65'
                      : 'hover:bg-slate-800/45'
                  }`}
                >
                  <td className="py-2.5 px-3.5 font-medium text-slate-100 flex items-center gap-2.5">
                    <span
                      className={`w-2 h-2 rounded-full shrink-0 ${
                        isSelected ? 'bg-blue-400' : 'bg-slate-700'
                      }`}
                    />
                    {res.strategyName}
                  </td>

                  <td className="py-2.5 px-3.5">
                    <span
                      className={`px-2 py-0.5 rounded border text-[11px] font-medium ${family.style}`}
                    >
                      {family.label}
                    </span>
                  </td>

                  <td
                    className={`py-2.5 px-3.5 text-right font-mono ${
                      isMakespanBest
                        ? 'text-emerald-300 font-bold'
                        : 'text-slate-200'
                    }`}
                  >
                    {metrics.makespan}t {isMakespanBest && '★'}
                  </td>

                  <td
                    className={`py-2.5 px-3.5 text-right font-mono ${
                      isWaitBest
                        ? 'text-emerald-300 font-bold'
                        : 'text-slate-200'
                    }`}
                  >
                    {metrics.avgWaitTime}t {isWaitBest && '★'}
                  </td>

                  <td className="py-2.5 px-3.5 text-right font-mono text-slate-300">
                    {metrics.avgTurnaroundTime}t
                  </td>

                  <td className="py-2.5 px-3.5 text-right font-mono text-sky-300">
                    {metrics.cpuUtilization}%
                  </td>

                  <td className="py-2.5 px-3.5 text-right font-mono text-cyan-300">
                    {metrics.ramUtilization}%
                  </td>

                  <td
                    className={`py-2.5 px-3.5 text-right font-mono ${
                      isLocalityBest
                        ? 'text-indigo-300 font-bold'
                        : 'text-slate-200'
                    }`}
                  >
                    {metrics.localityHitRate}%
                  </td>

                  <td className="py-2.5 px-3.5 w-44">
                    <div className="flex items-center gap-2.5">
                      <div className="flex-1 h-2 bg-slate-800 rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full ${
                            isEfficiencyBest ? 'bg-emerald-400' : 'bg-purple-500'
                          }`}
                          style={{
                            width: `${Math.min(100, metrics.efficiencyScore)}%`,
                          }}
                        />
                      </div>
                      <span
                        className={`font-mono text-xs w-12 text-right ${
                          isEfficiencyBest
                            ? 'text-emerald-300 font-bold'
                            : 'text-slate-200'
                        }`}
                      >
                        {metrics.efficiencyScore}%
                      </span>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
