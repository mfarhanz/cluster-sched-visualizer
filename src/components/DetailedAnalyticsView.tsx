import { useEffect, useState } from 'react';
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
import { ControlPanel } from './ControlPanel';
import { DecisionLogView } from './DecisionLogView';
import { GanttChart } from './GanttChart';
import { MetricsSummary } from './MetricsSummary';
import { InfoHint } from './InfoTooltip';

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

interface DetailedAnalyticsViewProps extends SharedViewProps {
  pinSidebar: boolean;
}

export function DetailedAnalyticsView({
  presets,
  activePresetId,
  activePreset,
  onSelectPreset,
  onGenerateCustom,
  strategies,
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
  pinSidebar,
}: DetailedAnalyticsViewProps) {
  const [viewMode, setViewMode] = useState<'single' | 'compare'>('single');
  const [isScrolled, setIsScrolled] = useState<boolean>(false);

  useEffect(() => {
    const handleScroll = () => {
      setIsScrolled(window.scrollY > 240);
    };
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  const showCompactSidebar = pinSidebar || isScrolled;

  const controlPanelProps = {
    presets,
    activePresetId,
    onSelectPreset,
    onGenerateCustom,
    strategies,
    activeStrategyId,
    onSelectStrategy,
    viewMode,
    onChangeViewMode: setViewMode,
    options,
    onChangeOptions,
    currentTick,
    makespan,
    isPlaying,
    onTogglePlay,
    onStepTick,
    onResetTick,
    onSetTick,
  };

  return (
    <div className="space-y-6">
      {!pinSidebar && <ControlPanel {...controlPanelProps} />}

      <div className="flex flex-col lg:flex-row items-start gap-6">
        {showCompactSidebar && (
          <div className="w-full lg:w-72 shrink-0 lg:sticky lg:top-24 z-20">
            <ControlPanel {...controlPanelProps} compact />
          </div>
        )}

        <div className="flex-1 min-w-0 w-full space-y-6">
          <MetricsSummary result={result} activePreset={activePreset} />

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
            <>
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
            </>
          )}

          {/* Active Workload Task Table Reference */}
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-white">
                Input Workload Specification ({tasks.length} Tasks)
              </h2>
              <span className="text-sm text-slate-300">
                Read-only reference of submitted task constraints
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-800 text-xs uppercase tracking-wider text-slate-300 bg-slate-950/50">
                    <th className="py-2.5 px-3.5">ID</th>
                    <th className="py-2.5 px-3.5">Task Name</th>
                    <th className="py-2.5 px-3.5 text-right">Arrival</th>
                    <th className="py-2.5 px-3.5 text-right">Duration</th>
                    <th className="py-2.5 px-3.5 text-right">CPU / RAM</th>
                    <th className="py-2.5 px-3.5 text-right">Priority</th>
                    <th className="py-2.5 px-3.5">
                      <InfoHint id="table-gang-group">Gang Group</InfoHint>
                    </th>
                    <th className="py-2.5 px-3.5">
                      <InfoHint id="table-preferred-node">Preferred Node</InfoHint>
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70 font-mono">
                  {tasks.map((t) => (
                    <tr key={t.id} className="hover:bg-slate-800/45">
                      <td className="py-2.5 px-3.5 text-slate-400">{t.id}</td>
                      <td className="py-2.5 px-3.5 font-sans font-medium text-slate-100">
                        {t.name}
                      </td>
                      <td className="py-2.5 px-3.5 text-right text-slate-200">
                        t={t.arrivalTime}
                      </td>
                      <td className="py-2.5 px-3.5 text-right text-slate-200">
                        {t.duration}t
                      </td>
                      <td className="py-2.5 px-3.5 text-right text-sky-300">
                        {t.cpuRequired}C / {t.ramRequired}GB
                      </td>
                      <td className="py-2.5 px-3.5 text-right text-amber-300">
                        {t.priority}
                      </td>
                      <td className="py-2.5 px-3.5">
                        {t.gangId ? (
                          <span className="px-2.5 py-0.5 rounded bg-purple-950/80 border border-purple-500/40 text-purple-300 text-xs">
                            {t.gangId}
                          </span>
                        ) : (
                          <span className="text-slate-500">—</span>
                        )}
                      </td>
                      <td className="py-2.5 px-3.5">
                        {t.preferredNodeId ? (
                          <span className="px-2.5 py-0.5 rounded bg-indigo-950/80 border border-indigo-500/40 text-indigo-300 text-xs">
                            {t.preferredNodeId}
                          </span>
                        ) : (
                          <span className="text-slate-400">Any</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
