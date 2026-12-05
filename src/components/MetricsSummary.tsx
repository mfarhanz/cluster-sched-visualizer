import type { PresetScenario, SimulationResult } from '../types/scheduler';

interface MetricsSummaryProps {
  result: SimulationResult;
  activePreset?: PresetScenario;
}

export function MetricsSummary({ result, activePreset }: MetricsSummaryProps) {
  const { metrics } = result;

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

  return (
    <div className="space-y-3.5">
      {/* Golden Benchmark Ground-Truth Verification Banner */}
      {benchmark && (
        <div
          className={`flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-xl border text-sm ${
            isTargetBenchmarkStrategy
              ? isExactMatch
                ? 'bg-emerald-950/60 border-emerald-500/40 text-emerald-200'
                : 'bg-rose-950/60 border-rose-500/40 text-rose-200'
              : 'bg-slate-900 border-slate-700 text-slate-200'
          }`}
        >
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="text-xs font-bold uppercase tracking-wider px-2.5 py-1 rounded bg-slate-800 text-slate-100">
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
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3.5">
        <MetricCard
          label="Makespan"
          value={`${metrics.makespan} ticks`}
          subtext="Total completion time"
          accent="text-emerald-400"
        />
        <MetricCard
          label="Avg Queue Wait"
          value={`${metrics.avgWaitTime} ticks`}
          subtext={`Turnaround: ${metrics.avgTurnaroundTime}t`}
          accent="text-amber-400"
        />
        <MetricCard
          label="CPU Utilization"
          value={`${metrics.cpuUtilization}%`}
          subtext="Cluster-wide core usage"
          accent="text-sky-400"
        />
        <MetricCard
          label="RAM Utilization"
          value={`${metrics.ramUtilization}%`}
          subtext="Cluster-wide memory usage"
          accent="text-cyan-400"
        />
        <MetricCard
          label="Locality Hit Rate"
          value={`${metrics.localityHitRate}%`}
          subtext="Ran on preferred node"
          accent="text-indigo-400"
        />
        <MetricCard
          label="Efficiency Score"
          value={`${metrics.efficiencyScore}%`}
          subtext="vs. theoretical lower bound"
          accent="text-purple-400"
        />
      </div>
    </div>
  );
}

interface MetricCardProps {
  label: string;
  value: string;
  subtext: string;
  accent: string;
}

function MetricCard({ label, value, subtext, accent }: MetricCardProps) {
  return (
    <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 flex flex-col justify-between">
      <div className="text-xs uppercase tracking-wider text-slate-300 font-semibold">
        {label}
      </div>
      <div className={`text-2xl font-bold mt-1.5 ${accent}`}>{value}</div>
      <div className="text-xs text-slate-400 mt-1.5">{subtext}</div>
    </div>
  );
}
