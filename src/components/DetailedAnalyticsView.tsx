import { useMemo, useState } from 'react';
import { runSimulation } from '../engine/simulator';
import type { GeneratorConfig } from '../data/workloadGenerator';
import type {
  ClusterNode,
  PresetScenario,
  SchedulerOptions,
  SchedulerStrategy,
  SimulationResult,
  Task,
} from '../types/scheduler';
import { ComparisonView } from './ComparisonView';
import { DecisionLogView } from './DecisionLogView';
import { GanttChart } from './GanttChart';
import { InfoHint } from './InfoTooltip';
import { MetricsSummary } from './MetricsSummary';
import { TopologyControlsBar } from './TopologyControlsBar';

export interface SharedViewProps {
  presets: PresetScenario[];
  activePresetId: string;
  activePreset?: PresetScenario;
  onSelectPreset: (presetId: string) => void;
  onGenerateCustom: (config: GeneratorConfig) => void;

  playbackSpeed?: number;
  onChangePlaybackSpeed?: (speed: number) => void;

  strategies: SchedulerStrategy[];
  activeStrategy: SchedulerStrategy;
  activeStrategyId: string;
  onSelectStrategy: (strategyId: string) => void;

  nodes: ClusterNode[];
  tasks: Task[];
  options: SchedulerOptions;
  onChangeOptions: (options: SchedulerOptions) => void;

  result: SimulationResult;
  currentTick: number;
  makespan: number;
  isPlaying: boolean;
  onTogglePlay: () => void;
  onStepTick: (delta: number) => void;
  onResetTick: () => void;
  onSetTick: (tick: number) => void;
}

export function DetailedAnalyticsView({
  presets,
  activePresetId,
  activePreset,
  onSelectPreset,
  onGenerateCustom,
  playbackSpeed = 1,
  onChangePlaybackSpeed,
  strategies,
  activeStrategy,
  activeStrategyId,
  onSelectStrategy,
  nodes,
  tasks,
  options,
  onChangeOptions,
  result,
  currentTick,
  makespan,
  isPlaying,
  onTogglePlay,
  onStepTick,
  onResetTick,
  onSetTick,
}: SharedViewProps) {
  const [viewMode, setViewMode] = useState<'single' | 'compare'>('single');
  const [copiedReport, setCopiedReport] = useState<boolean>(false);

  const nodeMap = useMemo(() => {
    const map = new Map<string, ClusterNode>();
    nodes.forEach((n) => map.set(n.id, n));
    return map;
  }, [nodes]);

  const allocMap = useMemo(() => {
    const map = new Map<string, (typeof result.allocations)[number]>();
    result.allocations.forEach((a) => map.set(a.taskId, a));
    return map;
  }, [result.allocations]);

  const rackCount = useMemo(() => {
    const racks = new Set(nodes.map((n) => n.rackId).filter(Boolean));
    return racks.size;
  }, [nodes]);

  const handleCopyFullReport = async () => {
    const allResults = strategies.map((s) =>
      runSimulation(s, tasks, nodes, options)
    );

    const scenarioTitle =
      activePreset?.name ?? `Custom Cluster (${nodes.length} Nodes, ${tasks.length} Tasks)`;

    const lines: string[] = [
      `### Simulation Benchmark Report — ${scenarioTitle}`,
      `- **Cluster Topology:** ${nodes.length} Nodes (${nodes.reduce((s, n) => s + n.totalCpu, 0)} CPU, ${nodes.reduce((s, n) => s + n.totalRam, 0)} GB RAM, ${rackCount > 0 ? `${rackCount} Racks` : 'Flat / Unracked'})`,
      `- **Workload:** ${tasks.length} Tasks (${tasks.filter((t) => t.taskType === 'gpu').length} GPU, ${tasks.filter((t) => t.gangId).length} Gang-constrained, ${tasks.filter((t) => t.preferredNodeId).length} Locality-preferred)`,
      `- **Active Policy:** ${activeStrategy.name} (Delay Window = ${options.delayThreshold ?? 2}t, Fit = ${options.fitHeuristic ?? 'first-fit'})`,
      '',
      '| Strategy | Makespan | Avg Wait | Turnaround | CPU Util | RAM Util | Locality Hit | Efficiency |',
      '| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |',
      ...allResults.map(
        (r) =>
          `| ${r.strategyName} | ${r.metrics.makespan}t | ${r.metrics.avgWaitTime}t | ${r.metrics.avgTurnaroundTime}t | ${r.metrics.cpuUtilization}% | ${r.metrics.ramUtilization}% | ${r.metrics.localityHitRate}% | ${r.metrics.efficiencyScore}% |`
      ),
      '',
      `#### Key Decision Trace Events (${activeStrategy.name})`,
      ...result.logs
        .slice(0, 25)
        .map((l) => `- **[t=${l.tick}] ${l.eventType}**: ${l.message}`),
    ];

    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setCopiedReport(true);
      window.setTimeout(() => setCopiedReport(false), 2200);
    } catch {
      // Fallback ignored if clipboard permissions are restricted
    }
  };

  return (
    <div className="space-y-4 pb-8">
      {/* Unified Floating HUD Controls Bar (Identical to Visual Topology) */}
      <TopologyControlsBar
        presets={presets}
        activePresetId={activePresetId}
        onSelectPreset={onSelectPreset}
        onGenerateCustom={onGenerateCustom}
        playbackSpeed={playbackSpeed}
        onChangePlaybackSpeed={onChangePlaybackSpeed}
        strategies={strategies}
        activeStrategyId={activeStrategyId}
        onSelectStrategy={onSelectStrategy}
        options={options}
        onChangeOptions={onChangeOptions}
        currentTick={currentTick}
        makespan={makespan}
        isPlaying={isPlaying}
        onTogglePlay={onTogglePlay}
        onStepTick={onStepTick}
        onResetTick={onResetTick}
        onSetTick={onSetTick}
      />

      {/* Analytics Sub-Header: Mode Switcher & One-Click Report Export */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-800/90 bg-slate-900/80 backdrop-blur-md px-4 py-2.5">
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex items-center bg-slate-950/90 border border-slate-800 rounded-lg p-0.5">
            <button
              type="button"
              onClick={() => setViewMode('single')}
              className={`px-3 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                viewMode === 'single'
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'text-slate-400 hover:text-slate-100'
              }`}
            >
              Single Policy Trace
            </button>
            <button
              type="button"
              onClick={() => setViewMode('compare')}
              className={`px-3 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                viewMode === 'compare'
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'text-slate-400 hover:text-slate-100'
              }`}
            >
              All-Policies Matrix ({strategies.length})
            </button>
          </div>

          <span className="hidden md:inline-block text-xs text-slate-400 truncate">
            Active:{' '}
            <strong className="text-slate-200">{activeStrategy.name}</strong>
            {' · '}
            {rackCount > 0 ? `${rackCount} Racks` : 'Flat Cluster'}
          </span>
        </div>

        <button
          type="button"
          onClick={handleCopyFullReport}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${
            copiedReport
              ? 'bg-emerald-950/80 border-emerald-500/50 text-emerald-300'
              : 'bg-slate-950/90 border-slate-700 text-slate-200 hover:border-blue-500/50 hover:text-white'
          }`}
          title="Copy Markdown summary table and decision trace for your report"
        >
          <span>
            {copiedReport
              ? '✓ Copied Benchmark Markdown'
              : 'Copy Benchmark Report (.md)'}
          </span>
        </button>
      </div>

      {/* KPI Cards & Ground-Truth Verification */}
      <MetricsSummary
        result={result}
        activePreset={activePreset}
        nodes={nodes}
        tasks={tasks}
      />

      {/* Primary Analytical Workspace */}
      {viewMode === 'compare' ? (
        <ComparisonView
          strategies={strategies}
          nodes={nodes}
          tasks={tasks}
          options={options}
          activeStrategyId={activeStrategyId}
          onSelectStrategy={(id) => {
            onSelectStrategy(id);
            setViewMode('single');
          }}
        />
      ) : (
        <div className="space-y-4">
          <GanttChart
            nodes={nodes}
            tasks={tasks}
            allocations={result.allocations}
            makespan={makespan}
            currentTick={currentTick}
            onSelectTick={onSetTick}
          />

          <DecisionLogView
            logs={result.logs}
            nodes={nodes}
            currentTick={currentTick}
            onSelectTick={onSetTick}
          />
        </div>
      )}

      {/* Active Workload Task Specification & Live Execution State */}
      <div className="rounded-2xl border border-slate-800/90 bg-slate-900/85 backdrop-blur-md p-5 space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold uppercase tracking-wider text-slate-200">
              Workload Specification &amp; Placement Audit ({tasks.length}{' '}
              Tasks)
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Constraint matrix synced to playback tick{' '}
              <span className="font-mono text-amber-300">t={currentTick}</span>
            </p>
          </div>
          <div className="flex items-center gap-3 text-xs text-slate-300">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rotate-45 bg-violet-400 inline-block" />
              GPU Task
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-purple-400 inline-block" />
              Gang Group
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-emerald-400 inline-block" />
              Preferred Locality
            </span>
          </div>
        </div>

        <div className="overflow-x-auto rounded-xl border border-slate-800/80">
          <table className="w-full text-left border-collapse text-xs sm:text-sm">
            <thead>
              <tr className="border-b border-slate-800 text-[11px] uppercase tracking-wider text-slate-300 bg-slate-950/75">
                <th className="py-2.5 px-3">ID</th>
                <th className="py-2.5 px-3">Task Name</th>
                <th className="py-2.5 px-3">Type</th>
                <th className="py-2.5 px-3 text-right">Arrival</th>
                <th className="py-2.5 px-3 text-right">Dur</th>
                <th className="py-2.5 px-3 text-right">CPU / RAM</th>
                <th className="py-2.5 px-3 text-right">Prio</th>
                <th className="py-2.5 px-3">
                  <InfoHint id="table-gang-group">Gang</InfoHint>
                </th>
                <th className="py-2.5 px-3">
                  <InfoHint id="table-preferred-node">Target Node</InfoHint>
                </th>
                <th className="py-2.5 px-3">Assigned Placement</th>
                <th className="py-2.5 px-3 text-right">State @ t={currentTick}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60 font-mono text-xs">
              {tasks.map((t) => {
                const isGpu = t.taskType === 'gpu';
                const prefNode = t.preferredNodeId
                  ? nodeMap.get(t.preferredNodeId)
                  : undefined;
                const alloc = allocMap.get(t.id);
                const assignedNode = alloc
                  ? nodeMap.get(alloc.nodeId)
                  : undefined;

                let stateBadge = (
                  <span className="px-2 py-0.5 rounded bg-slate-800 text-slate-400">
                    Unarrived
                  </span>
                );
                if (currentTick >= t.arrivalTime) {
                  if (!alloc || currentTick < alloc.startTime) {
                    stateBadge = (
                      <span className="px-2 py-0.5 rounded bg-amber-950/80 border border-amber-500/40 text-amber-300">
                        Queued
                      </span>
                    );
                  } else if (currentTick < alloc.endTime) {
                    stateBadge = (
                      <span className="px-2 py-0.5 rounded bg-sky-950/80 border border-sky-500/40 text-sky-300">
                        Running
                      </span>
                    );
                  } else {
                    stateBadge = (
                      <span className="px-2 py-0.5 rounded bg-emerald-950/80 border border-emerald-500/40 text-emerald-300">
                        Done
                      </span>
                    );
                  }
                }

                return (
                  <tr
                    key={t.id}
                    className="hover:bg-slate-800/40 transition-colors"
                  >
                    <td className="py-2 px-3 font-bold text-slate-300">
                      {t.id}
                    </td>
                    <td className="py-2 px-3 font-sans font-medium text-slate-100">
                      {t.name}
                    </td>
                    <td className="py-2 px-3">
                      {isGpu ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-violet-950/80 border border-violet-500/40 text-violet-300 text-[11px]">
                          <span className="w-1.5 h-1.5 rotate-45 bg-violet-400" />
                          GPU
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded bg-slate-800/80 text-slate-300 text-[11px]">
                          CPU
                        </span>
                      )}
                    </td>
                    <td className="py-2 px-3 text-right text-slate-300">
                      t={t.arrivalTime}
                    </td>
                    <td className="py-2 px-3 text-right text-slate-300">
                      {t.duration}t
                    </td>
                    <td className="py-2 px-3 text-right text-sky-300">
                      {t.cpuRequired}C / {t.ramRequired}G
                    </td>
                    <td className="py-2 px-3 text-right text-amber-300">
                      P{t.priority}
                    </td>
                    <td className="py-2 px-3">
                      {t.gangId ? (
                        <span className="px-2 py-0.5 rounded bg-purple-950/80 border border-purple-500/40 text-purple-300 text-[11px]">
                          {t.gangId}
                        </span>
                      ) : (
                        <span className="text-slate-600">—</span>
                      )}
                    </td>
                    <td className="py-2 px-3">
                      {t.preferredNodeId ? (
                        <span className="px-2 py-0.5 rounded bg-emerald-950/70 border border-emerald-500/40 text-emerald-300 text-[11px]">
                          {t.preferredNodeId}
                          {prefNode?.rackId ? ` (${prefNode.rackId})` : ''}
                        </span>
                      ) : (
                        <span className="text-slate-500">Any</span>
                      )}
                    </td>
                    <td className="py-2 px-3">
                      {alloc ? (
                        <span className="text-slate-200">
                          {assignedNode?.name ?? alloc.nodeId}{' '}
                          <span className="text-slate-400">
                            [t={alloc.startTime}→{alloc.endTime}]
                          </span>
                          {t.preferredNodeId && (
                            <span
                              className={`ml-1.5 px-1.5 py-0.2 rounded text-[10px] ${
                                alloc.isLocal
                                  ? 'bg-emerald-950 text-emerald-300'
                                  : 'bg-amber-950 text-amber-300'
                              }`}
                            >
                              {alloc.isLocal ? 'LOCAL' : 'REMOTE'}
                            </span>
                          )}
                        </span>
                      ) : (
                        <span className="text-slate-500">Unscheduled</span>
                      )}
                    </td>
                    <td className="py-2 px-3 text-right">{stateBadge}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
