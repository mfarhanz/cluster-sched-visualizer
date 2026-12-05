import { useMemo } from 'react';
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

export function ComparisonView({
  strategies,
  nodes,
  tasks,
  options,
  activeStrategyId,
  onSelectStrategy,
}: ComparisonViewProps) {
  const results: SimulationResult[] = useMemo(() => {
    return strategies.map((strategy) =>
      runSimulation(strategy, tasks, nodes, options)
    );
  }, [strategies, nodes, tasks, options]);

  const bestMakespan = useMemo(
    () => Math.min(...results.map((r) => r.metrics.makespan)),
    [results]
  );
  const bestAvgWait = useMemo(
    () => Math.min(...results.map((r) => r.metrics.avgWaitTime)),
    [results]
  );
  const bestEfficiency = useMemo(
    () => Math.max(...results.map((r) => r.metrics.efficiencyScore)),
    [results]
  );
  const bestLocality = useMemo(
    () => Math.max(...results.map((r) => r.metrics.localityHitRate)),
    [results]
  );

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-white">
            Side-by-Side Strategy Comparison Matrix
          </h2>
          <p className="text-sm text-slate-300 mt-0.5">
            Evaluates all {strategies.length} scheduling strategies on the
            current cluster &amp; workload. Click any row to inspect its Gantt
            timeline.
          </p>
        </div>
        <span className="text-xs font-medium text-emerald-300 bg-emerald-950/70 border border-emerald-500/30 px-3 py-1.5 rounded-md">
          ★ Highlighted cells indicate best performance in category
        </span>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse text-sm">
          <thead>
            <tr className="border-b border-slate-800 text-xs uppercase tracking-wider text-slate-300 bg-slate-950/50">
              <th className="py-3 px-3.5">Strategy</th>
              <th className="py-3 px-3.5 text-right">Makespan</th>
              <th className="py-3 px-3.5 text-right">Avg Wait</th>
              <th className="py-3 px-3.5 text-right">Turnaround</th>
              <th className="py-3 px-3.5 text-right">CPU Util</th>
              <th className="py-3 px-3.5 text-right">RAM Util</th>
              <th className="py-3 px-3.5 text-right">Locality</th>
              <th className="py-3 px-3.5">Efficiency Score</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/70">
            {results.map((res) => {
              const { metrics } = res;
              const isSelected = res.strategyId === activeStrategyId;
              const isMakespanBest = metrics.makespan === bestMakespan;
              const isWaitBest =
                Math.abs(metrics.avgWaitTime - bestAvgWait) < 0.01;
              const isEfficiencyBest =
                Math.abs(metrics.efficiencyScore - bestEfficiency) < 0.01;
              const isLocalityBest =
                Math.abs(metrics.localityHitRate - bestLocality) < 0.01;

              return (
                <tr
                  key={res.strategyId}
                  onClick={() => onSelectStrategy(res.strategyId)}
                  className={`cursor-pointer transition-colors ${
                    isSelected
                      ? 'bg-blue-950/45 hover:bg-blue-950/65'
                      : 'hover:bg-slate-800/55'
                  }`}
                >
                  <td className="py-3 px-3.5 font-medium text-slate-100 flex items-center gap-2.5">
                    <span
                      className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                        isSelected ? 'bg-blue-400' : 'bg-slate-700'
                      }`}
                    />
                    {res.strategyName}
                  </td>

                  <td
                    className={`py-3 px-3.5 text-right font-mono ${
                      isMakespanBest
                        ? 'text-emerald-300 font-bold'
                        : 'text-slate-200'
                    }`}
                  >
                    {metrics.makespan}t {isMakespanBest && '★'}
                  </td>

                  <td
                    className={`py-3 px-3.5 text-right font-mono ${
                      isWaitBest
                        ? 'text-emerald-300 font-bold'
                        : 'text-slate-200'
                    }`}
                  >
                    {metrics.avgWaitTime}t {isWaitBest && '★'}
                  </td>

                  <td className="py-3 px-3.5 text-right font-mono text-slate-300">
                    {metrics.avgTurnaroundTime}t
                  </td>

                  <td className="py-3 px-3.5 text-right font-mono text-sky-300">
                    {metrics.cpuUtilization}%
                  </td>

                  <td className="py-3 px-3.5 text-right font-mono text-cyan-300">
                    {metrics.ramUtilization}%
                  </td>

                  <td
                    className={`py-3 px-3.5 text-right font-mono ${
                      isLocalityBest
                        ? 'text-indigo-300 font-bold'
                        : 'text-slate-200'
                    }`}
                  >
                    {metrics.localityHitRate}%
                  </td>

                  <td className="py-3 px-3.5 w-48">
                    <div className="flex items-center gap-2.5">
                      <div className="flex-1 h-2.5 bg-slate-800 rounded-full overflow-hidden">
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
                        className={`font-mono w-14 text-right ${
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
