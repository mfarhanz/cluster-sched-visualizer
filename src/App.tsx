import { useEffect, useMemo, useState } from 'react';
import { PRESET_SCENARIOS } from './data/presets';
import { runSimulation } from './engine/simulator';
import { delaySchedulers } from './engine/strategies/delay';
import { gangSchedulers } from './engine/strategies/gang';
import { greedySchedulers } from './engine/strategies/greedy';
import { independentSchedulers } from './engine/strategies/independent';
import { generateCluster, generateWorkload, type GeneratorConfig } from './data/workloadGenerator';
import { TopologyVisualizerView } from './components/TopologyVisualizerView';
import { DetailedAnalyticsView, type SharedViewProps } from './components/DetailedAnalyticsView';
import type { ClusterNode, SchedulerOptions, SchedulerStrategy, Task } from './types/scheduler';

const ALL_STRATEGIES: SchedulerStrategy[] = [
  ...independentSchedulers,
  ...greedySchedulers,
  ...gangSchedulers,
  ...delaySchedulers,
];

export function App() {
  const initialPreset = PRESET_SCENARIOS[0];

  const [appScreen, setAppScreen] = useState<'visual' | 'detailed'>('visual');
  const [pinSidebar, setPinSidebar] = useState<boolean>(false);

  const [activePresetId, setActivePresetId] = useState<string>(
    initialPreset.id
  );
  const [nodes, setNodes] = useState<ClusterNode[]>(initialPreset.nodes);
  const [tasks, setTasks] = useState<Task[]>(initialPreset.tasks);

  const [playbackSpeed, setPlaybackSpeed] = useState<number>(1);

  const [activeStrategyId, setActiveStrategyId] = useState<string>(
    ALL_STRATEGIES[0].id
  );
  const [options, setOptions] = useState<SchedulerOptions>({
    delayThreshold: 2,
    fitHeuristic: 'first-fit',
  });

  // Shared playback state across both screens
  const [currentTick, setCurrentTick] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);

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

  const result = useMemo(
    () => runSimulation(activeStrategy, tasks, nodes, options),
    [activeStrategy, tasks, nodes, options]
  );

  const makespan = result.metrics.makespan;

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
    }, Math.round(2000 / playbackSpeed));

    return () => window.clearInterval(timer);
  }, [isPlaying, makespan, playbackSpeed]);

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
      config.heterogeneousNodes,
      { rackCount: config.rackCount }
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

  const handleSetTick = (tick: number) => {
    setIsPlaying(false);
    setCurrentTick(tick);
  };

  const sharedProps: SharedViewProps = {
    presets: PRESET_SCENARIOS,
    activePresetId,
    activePreset,
    onSelectPreset: handleSelectPreset,
    onGenerateCustom: handleGenerateCustom,
    playbackSpeed,
    onChangePlaybackSpeed: setPlaybackSpeed,
    strategies: ALL_STRATEGIES,
    activeStrategy,
    activeStrategyId,
    onSelectStrategy: handleSelectStrategy,
    nodes,
    tasks,
    options,
    onChangeOptions: (newOpts) => {
      setOptions(newOpts);
      setCurrentTick(0);
    },
    result,
    currentTick,
    makespan,
    isPlaying,
    onTogglePlay: handleTogglePlay,
    onStepTick: handleStepTick,
    onResetTick: handleResetTick,
    onSetTick: handleSetTick,
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      {/* Top Navigation / Header with Screen Switcher */}
      <header className="border-b border-slate-800 bg-slate-900/90 backdrop-blur sticky top-0 z-30">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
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

          <div className="flex flex-wrap items-center gap-3 text-xs sm:text-sm">
            {/* Primary Screen Switcher */}
            <div className="flex items-center bg-slate-950 border border-slate-700 rounded-lg p-1">
              <button
                type="button"
                onClick={() => setAppScreen('visual')}
                className={`px-3 py-1.5 rounded-md font-semibold transition-colors cursor-pointer ${
                  appScreen === 'visual'
                    ? 'bg-blue-600 text-white shadow-sm'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                Visual Topology
              </button>
              <button
                type="button"
                onClick={() => setAppScreen('detailed')}
                className={`px-3 py-1.5 rounded-md font-semibold transition-colors cursor-pointer ${
                  appScreen === 'detailed'
                    ? 'bg-blue-600 text-white shadow-sm'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                Detailed Analytics
              </button>
            </div>

            <span className="hidden md:inline-block px-3 py-1.5 rounded-lg bg-slate-800 border border-slate-700 text-slate-200">
              Cluster: <strong>{nodes.length} Nodes</strong> (
              {nodes.reduce((sum, n) => sum + n.totalCpu, 0)}C /{' '}
              {nodes.reduce((sum, n) => sum + n.totalRam, 0)}GB)
            </span>

            {appScreen === 'detailed' && (
              <button
                type="button"
                onClick={() => setPinSidebar((prev) => !prev)}
                className={`px-3 py-1.5 rounded-lg border font-medium transition-colors cursor-pointer ${
                  pinSidebar
                    ? 'bg-blue-600/20 border-blue-500/50 text-blue-300'
                    : 'bg-slate-800 border-slate-700 text-slate-300 hover:text-white'
                }`}
              >
                {pinSidebar ? 'Unpin Side Dock' : 'Pin Side Dock'}
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Active Screen */}
      <main className="max-w-[1440px] mx-auto px-4 sm:px-6 py-6">
        {appScreen === 'visual' ? (
          <TopologyVisualizerView {...sharedProps} />
        ) : (
          <DetailedAnalyticsView {...sharedProps} pinSidebar={pinSidebar} />
        )}
      </main>
    </div>
  );
}

export default App;