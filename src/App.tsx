import { useEffect, useMemo, useRef, useState } from 'react';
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

  const [isScrolled, setIsScrolled] = useState<boolean>(false);
  const topSentinelRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const sentinel = topSentinelRef.current;
    if (!sentinel) return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        setIsScrolled(!entry.isIntersecting);
      },
      { threshold: 0 }
    );

    observer.observe(sentinel);
    return () => observer.disconnect();
  }, []);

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
      {
        rackCount: config.rackCount,
        gpuRatio: config.gpuRatio,
        randomizeNodes: config.randomizeNodes,
      }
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
    <div className="min-h-screen bg-slate-950 text-slate-100 relative">
      {/* Zero-Cost Scroll Sentinel: Fires ONLY when crossing 48px from top */}
      <div
        ref={topSentinelRef}
        aria-hidden="true"
        className="pointer-events-none absolute top-0 left-0 w-px h-12"
      />

      {/* Constant-Height Sticky Outer Slot (Prevents Layout Reflow / Scroll Bounce) */}
      <header className="sticky top-0 z-30 h-14 pointer-events-none">
        <div
          className={`pointer-events-auto border-b backdrop-blur-md transition-[height,background-color,border-color,box-shadow] duration-150 ease-out flex items-center ${isScrolled
            ? 'h-10 border-slate-800/90 bg-slate-950/85 shadow-[0_4px_20px_rgba(2,6,23,0.65)]'
            : 'h-14 border-slate-800/70 bg-slate-900/80'
            }`}
        >
          <div className="w-full max-w-[1440px] mx-auto px-4 sm:px-6 flex items-center justify-between gap-3">
            {/* Brand Title & Subtitle */}
            <div className="min-w-0 flex items-center gap-2.5">
              <div
                className={`flex items-center justify-center rounded-lg bg-gradient-to-br from-blue-500/20 to-emerald-500/20 border border-blue-400/30 shrink-0 transition-transform duration-150 ${isScrolled ? 'w-6 h-6 scale-95' : 'w-8 h-8 scale-100'
                  }`}
              >
                <span className="w-2 h-2 rounded-full bg-sky-400 shadow-[0_0_8px_rgba(56,189,248,0.85)]" />
              </div>

              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h1
                    className={`font-bold tracking-tight text-white truncate transition-all duration-150 ${isScrolled ? 'text-sm' : 'text-base sm:text-lg'
                      }`}
                  >
                    {isScrolled ? 'Cluster Scheduler' : 'Cluster Scheduling Visualizer'}
                  </h1>
                </div>

                {!isScrolled && (
                  <p className="text-xs text-slate-400 truncate hidden sm:block">
                    Discrete-Event Simulator · Independent, Greedy, Gang &amp; Delay Policies
                  </p>
                )}
              </div>
            </div>

            {/* Right Controls: Screen Switcher & Compact Cluster Capacity Pill */}
            <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
              {/* Primary Screen Switcher */}
              <div className="flex items-center bg-slate-950/90 border border-slate-800 rounded-lg p-0.5">
                <button
                  type="button"
                  onClick={() => setAppScreen('visual')}
                  className={`inline-flex items-center gap-1.5 rounded-md font-semibold transition-all duration-150 cursor-pointer ${isScrolled ? 'px-2.5 py-0.5 text-xs' : 'px-3 py-1.5 text-xs sm:text-sm'
                    } ${appScreen === 'visual'
                      ? 'bg-blue-600 text-white shadow-sm'
                      : 'text-slate-400 hover:text-slate-100'
                    }`}
                >
                  <svg
                    className="w-3.5 h-3.5 shrink-0"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                  >
                    <circle cx="12" cy="5" r="2.5" />
                    <circle cx="5" cy="19" r="2.5" />
                    <circle cx="19" cy="19" r="2.5" />
                    <line x1="12" y1="7.5" x2="5" y2="16.5" />
                    <line x1="12" y1="7.5" x2="19" y2="16.5" />
                  </svg>
                  <span>{isScrolled ? 'Topology' : 'Visual Topology'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setAppScreen('detailed')}
                  className={`inline-flex items-center gap-1.5 rounded-md font-semibold transition-all duration-150 cursor-pointer ${isScrolled ? 'px-2.5 py-0.5 text-xs' : 'px-3 py-1.5 text-xs sm:text-sm'
                    } ${appScreen === 'detailed'
                      ? 'bg-blue-600 text-white shadow-sm'
                      : 'text-slate-400 hover:text-slate-100'
                    }`}
                >
                  <svg
                    className="w-3.5 h-3.5 shrink-0"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                  >
                    <line x1="18" y1="20" x2="18" y2="10" />
                    <line x1="12" y1="20" x2="12" y2="4" />
                    <line x1="6" y1="20" x2="6" y2="14" />
                  </svg>
                  <span>{isScrolled ? 'Analytics' : 'Detailed Analytics'}</span>
                </button>
              </div>

              {/* Adaptive Cluster Capacity Readout */}
              <div
                className={`hidden md:inline-flex items-center gap-1.5 rounded-lg bg-slate-900/90 border border-slate-800 font-mono text-slate-300 transition-all duration-150 ${isScrolled ? 'px-2 py-0.5 text-[11px]' : 'px-2.5 py-1.5 text-xs'
                  }`}
                title="Total cluster node count, CPU cores, and RAM"
              >
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                <strong className="text-white">{nodes.length}N</strong>
                <span className="text-slate-600">·</span>
                <span>{nodes.reduce((sum, n) => sum + n.totalCpu, 0)}C</span>
                <span className="text-slate-600">·</span>
                <span>{nodes.reduce((sum, n) => sum + n.totalRam, 0)}GB</span>
              </div>

              {appScreen === 'detailed' && (
                <button
                  type="button"
                  onClick={() => setPinSidebar((prev) => !prev)}
                  className={`rounded-lg border font-medium transition-all duration-150 cursor-pointer ${isScrolled ? 'px-2.5 py-0.5 text-xs' : 'px-3 py-1.5 text-xs sm:text-sm'
                    } ${pinSidebar
                      ? 'bg-blue-600/20 border-blue-500/50 text-blue-300'
                      : 'bg-slate-900 border-slate-700 text-slate-300 hover:text-white'
                    }`}
                >
                  {pinSidebar ? 'Unpin Dock' : 'Pin Dock'}
                </button>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* Active Screen */}
      <main className="max-w-[1440px] mx-auto px-4 sm:px-6 py-3">
        {appScreen === 'visual' ? (
          <TopologyVisualizerView {...sharedProps} />
        ) : (
          <DetailedAnalyticsView {...sharedProps} />
        )}
      </main>
    </div>
  );
}

export default App;