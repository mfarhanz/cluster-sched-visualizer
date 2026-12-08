import { useEffect, useMemo, useState } from 'react';
import { ComparisonView } from './components/ComparisonView';
import { ControlPanel } from './components/ControlPanel';
import { DecisionLogView } from './components/DecisionLogView';
import { GanttChart } from './components/GanttChart';
import { MetricsSummary } from './components/MetricsSummary';
import { PRESET_SCENARIOS } from './data/presets';
import {
  generateCluster,
  generateWorkload,
  type GeneratorConfig,
} from './data/workloadGenerator';
import { runSimulation } from './engine/simulator';
import { delaySchedulers } from './engine/strategies/delay';
import { gangSchedulers } from './engine/strategies/gang';
import { greedySchedulers } from './engine/strategies/greedy';
import { independentSchedulers } from './engine/strategies/independent';
import { sparrowSchedulers } from './engine/strategies/sparrow';
import type {
  ClusterNode,
  SchedulerOptions,
  SchedulerStrategy,
  Task,
} from './types/scheduler';
import { InfoHint } from './components/InfoTooltip';

const ALL_STRATEGIES: SchedulerStrategy[] = [
  ...independentSchedulers,
  ...greedySchedulers,
  ...gangSchedulers,
  ...delaySchedulers,
  ...sparrowSchedulers
];


// const SAMPLE_NODES: ClusterNode[] = [
//   { id: 'node-1', name: 'Large-Node (16C)', totalCpu: 16, totalRam: 32, availableCpu: 16, availableRam: 32 },
//   { id: 'node-2', name: 'Medium-Node (12C)', totalCpu: 12, totalRam: 24, availableCpu: 12, availableRam: 24 },
//   { id: 'node-3', name: 'Small-Node (8C)', totalCpu: 8, totalRam: 16, availableCpu: 8, availableRam: 16 },
// ];

// const SAMPLE_TASKS: Task[] = [
//   // Tick 0:
//   { id: 'T1', name: 'Setup-A', arrivalTime: 0, duration: 4, cpuRequired: 2, ramRequired: 4, priority: 2 },
//   { id: 'T2', name: 'Setup-B', arrivalTime: 0, duration: 4, cpuRequired: 4, ramRequired: 8, priority: 2 },
//   { id: 'T3', name: 'Setup-C', arrivalTime: 0, duration: 4, cpuRequired: 10, ramRequired: 20, priority: 2 },
//   { id: 'T4', name: 'Setup-D', arrivalTime: 0, duration: 4, cpuRequired: 8, ramRequired: 16, priority: 2 },

//   // Tick 1:
//   // - Big-ML-Train: Long & High Priority -> Priority runs it before Gang; SJF runs it last
//   { id: 'T5', name: 'Big-ML-Train', arrivalTime: 1, duration: 5, cpuRequired: 12, ramRequired: 24, priority: 9 },

//   // - 2-worker Gang (8C each): only 1/2 fits at Ticks 1, 2, 3 -> emits 3 GANG_BLOCKED logs
//   { id: 'T6', name: 'MPI-Worker-1', arrivalTime: 1, duration: 4, cpuRequired: 8, ramRequired: 16, priority: 4, gangId: 'MPI-Gang' },
//   { id: 'T7', name: 'MPI-Worker-2', arrivalTime: 1, duration: 4, cpuRequired: 8, ramRequired: 16, priority: 4, gangId: 'MPI-Gang' },

//   // - Urgent-Ping (2C): Prefers Small-Node (node-3), which is 100% full until Tick 4 
//   //   thereby triggering DELAYED_LOCALITY at Tick 1 & Tick 2 in Delay Scheduling
//   { id: 'T8', name: 'Urgent-Ping', arrivalTime: 1, duration: 1, cpuRequired: 2, ramRequired: 4, priority: 10, preferredNodeId: 'node-3' },
// ];


export function App() {
  const initialPreset = PRESET_SCENARIOS[0];

  const [activePresetId, setActivePresetId] = useState<string>(
    initialPreset.id
  );
  const [nodes, setNodes] = useState<ClusterNode[]>(initialPreset.nodes);
  const [tasks, setTasks] = useState<Task[]>(initialPreset.tasks);

  const [activeStrategyId, setActiveStrategyId] = useState<string>(
    ALL_STRATEGIES[0].id
  );
  const [viewMode, setViewMode] = useState<'single' | 'compare'>('single');
  const [options, setOptions] = useState<SchedulerOptions>({
    delayThreshold: 2,
    fitHeuristic: 'first-fit',
  });

  // Playback state
  const [currentTick, setCurrentTick] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);

  // Auto-dock ControlPanel into a sticky sidebar when scrolled down
  const [isScrolled, setIsScrolled] = useState<boolean>(false);
  const [pinSidebar, setPinSidebar] = useState<boolean>(false);

  useEffect(() => {
    const handleScroll = () => {
      setIsScrolled(window.scrollY > 240);
    };
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  const showCompactSidebar = pinSidebar || isScrolled;

  const activePreset = useMemo(
    () => PRESET_SCENARIOS.find((p) => p.id === activePresetId),
    [activePresetId]
  );

  const activeStrategy = useMemo(
    () =>
      ALL_STRATEGIES.find((s) => s.id === activeStrategyId) ??
      ALL_STRATEGIES[0],
    [activeStrategyId]
  );

  // Run discrete-event simulation for the active strategy
  const result = useMemo(
    () => runSimulation(activeStrategy, tasks, nodes, options),
    [activeStrategy, tasks, nodes, options]
  );

  const makespan = result.metrics.makespan;

  // Handle animated tick playback interval
  useEffect(() => {
    if (!isPlaying) return;

    const timer = window.setInterval(() => {
      setCurrentTick((prev) => {
        if (prev >= makespan) {
          setIsPlaying(false);
          return makespan;
        }
        return prev + 1;
      });
    }, 650);

    return () => window.clearInterval(timer);
  }, [isPlaying, makespan]);

  // Handlers
  const handleSelectPreset = (presetId: string) => {
    const preset = PRESET_SCENARIOS.find((p) => p.id === presetId);
    if (!preset) return;

    setIsPlaying(false);
    setActivePresetId(preset.id);
    setNodes(preset.nodes.map((n) => ({ ...n })));
    setTasks(preset.tasks.map((t) => ({ ...t })));
    setCurrentTick(0);

    if (preset.recommendedStrategyId) {
      setActiveStrategyId(preset.recommendedStrategyId);
    }
  };

  const handleGenerateCustom = (config: GeneratorConfig) => {
    const customNodes = generateCluster(
      config.nodeCount,
      config.heterogeneousNodes
    );
    const customTasks = generateWorkload(customNodes, config);

    setIsPlaying(false);
    setActivePresetId('custom');
    setNodes(customNodes);
    setTasks(customTasks);
    setCurrentTick(0);
  };

  const handleSelectStrategy = (strategyId: string) => {
    setIsPlaying(false);
    setActiveStrategyId(strategyId);
    setCurrentTick(0);
  };

  const handleStepTick = (delta: number) => {
    setIsPlaying(false);
    setCurrentTick((prev) =>
      Math.max(0, Math.min(makespan, prev + delta))
    );
  };

  const handleResetTick = () => {
    setIsPlaying(false);
    setCurrentTick(0);
  };

  const handleTogglePlay = () => {
    if (!isPlaying && currentTick >= makespan) {
      setCurrentTick(0);
    }
    setIsPlaying((prev) => !prev);
  };

  const controlPanelProps = {
    presets: PRESET_SCENARIOS,
    activePresetId,
    onSelectPreset: handleSelectPreset,
    onGenerateCustom: handleGenerateCustom,
    strategies: ALL_STRATEGIES,
    activeStrategyId,
    onSelectStrategy: handleSelectStrategy,
    viewMode,
    onChangeViewMode: setViewMode,
    options,
    onChangeOptions: (newOpts: SchedulerOptions) => {
      setOptions(newOpts);
      setCurrentTick(0);
    },
    currentTick,
    makespan,
    isPlaying,
    onTogglePlay: handleTogglePlay,
    onStepTick: handleStepTick,
    onResetTick: handleResetTick,
    onSetTick: (tick: number) => {
      setIsPlaying(false);
      setCurrentTick(tick);
    },
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      {/* Top Navigation / Header */}
      <header className="border-b border-slate-800 bg-slate-900/90 backdrop-blur sticky top-0 z-30">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-lg font-bold tracking-tight text-white flex items-center gap-2.5">
              <span className="inline-block w-2.5 h-2.5 rounded-full bg-blue-500" />
              Cluster Scheduling Visualizer
            </h1>
            <p className="text-xs sm:text-sm text-slate-300">
              Interactive Discrete-Event Simulator for Independent, Greedy,
              Gang &amp; Delay Scheduling
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 text-xs sm:text-sm">
            <span className="px-3 py-1.5 rounded-lg bg-slate-800 border border-slate-700 text-slate-200">
              Cluster: <strong>{nodes.length} Nodes</strong> (
              {nodes.reduce((sum, n) => sum + n.totalCpu, 0)}C /{' '}
              {nodes.reduce((sum, n) => sum + n.totalRam, 0)}GB)
            </span>
            <span className="px-3 py-1.5 rounded-lg bg-slate-800 border border-slate-700 text-slate-200">
              Workload: <strong>{tasks.length} Tasks</strong>
            </span>
            <button
              type="button"
              onClick={() => setPinSidebar((prev) => !prev)}
              className={`px-3 py-1.5 rounded-lg border font-medium transition-colors cursor-pointer ${pinSidebar
                  ? 'bg-blue-600/20 border-blue-500/50 text-blue-300'
                  : 'bg-slate-800 border-slate-700 text-slate-300 hover:text-white'
                }`}
              title="Toggle persistent side control dock"
            >
              {pinSidebar ? 'Unpin Side Dock' : 'Pin Side Dock'}
            </button>
          </div>
        </div>
      </header>

      {/* Main Dashboard Content */}
      <main className="max-w-[1440px] mx-auto px-4 sm:px-6 py-6 space-y-6">
        {/* Full Top Control Panel (visible at top of page when not pinned) */}
        {!pinSidebar && <ControlPanel {...controlPanelProps} />}

        {/* Workspace Layout: Sticky Side Dock appears automatically on scroll */}
        <div className="flex flex-col lg:flex-row items-start gap-6">
          {showCompactSidebar && (
            <div className="w-full lg:w-72 shrink-0 lg:sticky lg:top-24 z-20">
              <ControlPanel {...controlPanelProps} compact />
            </div>
          )}

          {/* Primary Visualization & Analytics Column */}
          <div className="flex-1 min-w-0 w-full space-y-6">
            {/* KPI Metrics + Golden Benchmark Accuracy Banner */}
            <MetricsSummary result={result} activePreset={activePreset} />

            {/* Single Policy Deep-Dive vs. All-Strategy Comparison */}
            {viewMode === 'compare' ? (
              <ComparisonView
                strategies={ALL_STRATEGIES}
                nodes={nodes}
                tasks={tasks}
                options={options}
                activeStrategyId={activeStrategyId}
                onSelectStrategy={(id) => {
                  handleSelectStrategy(id);
                  setViewMode('single');
                }}
              />
            ) : (
              <>
                {/* Interactive Gantt Timeline + Live Resource Bars */}
                <GanttChart
                  nodes={nodes}
                  tasks={tasks}
                  allocations={result.allocations}
                  makespan={makespan}
                  currentTick={currentTick}
                  onSelectTick={(tick) => {
                    setIsPlaying(false);
                    setCurrentTick(tick);
                  }}
                />

                {/* Filterable Decision Trace Log */}
                <DecisionLogView
                  logs={result.logs}
                  nodes={nodes}
                  currentTick={currentTick}
                  onSelectTick={(tick) => {
                    setIsPlaying(false);
                    setCurrentTick(tick);
                  }}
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
      </main>
    </div>
  );
}

export default App;
