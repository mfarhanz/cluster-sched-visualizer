import { useState } from 'react';
import {
    DEFAULT_GENERATOR_CONFIG,
    type GeneratorConfig,
} from '../data/workloadGenerator';
import type {
    FitHeuristic,
    PresetScenario,
    SchedulerOptions,
    SchedulerStrategy,
} from '../types/scheduler';
import { InfoHint } from './InfoTooltip';

interface ControlPanelProps {
    presets: PresetScenario[];
    activePresetId: string;
    onSelectPreset: (presetId: string) => void;
    onGenerateCustom: (config: GeneratorConfig) => void;

    strategies: SchedulerStrategy[];
    activeStrategyId: string;
    onSelectStrategy: (strategyId: string) => void;

    viewMode: 'single' | 'compare';
    onChangeViewMode: (mode: 'single' | 'compare') => void;

    options: SchedulerOptions;
    onChangeOptions: (options: SchedulerOptions) => void;

    // Playback controls
    currentTick: number;
    makespan: number;
    isPlaying: boolean;
    onTogglePlay: () => void;
    onStepTick: (delta: number) => void;
    onResetTick: () => void;
    onSetTick: (tick: number) => void;

    // Layout mode: full top bar vs. compact sticky sidebar when scrolled
    compact?: boolean;
}

export function ControlPanel({
    presets,
    activePresetId,
    onSelectPreset,
    onGenerateCustom,
    strategies,
    activeStrategyId,
    onSelectStrategy,
    viewMode,
    onChangeViewMode,
    options,
    onChangeOptions,
    currentTick,
    makespan,
    isPlaying,
    onTogglePlay,
    onStepTick,
    onResetTick,
    onSetTick,
    compact = false,
}: ControlPanelProps) {
    const [showGenerator, setShowGenerator] = useState(false);
    const [genConfig, setGenConfig] = useState<GeneratorConfig>(
        DEFAULT_GENERATOR_CONFIG
    );

    const educationalPresets = presets.filter(
        (p) => p.category === 'educational'
    );
    const benchmarkPresets = presets.filter(
        (p) => p.category === 'golden-benchmark'
    );

    const activePreset = presets.find((p) => p.id === activePresetId);
    const activeStrategy = strategies.find((s) => s.id === activeStrategyId);
    const isGreedyStrategy = activeStrategyId.startsWith('greedy-');

    // =========================================================================
    // COMPACT STICKY SIDEBAR VIEW (Active when user scrolls down to Gantt Chart)
    // =========================================================================
    if (compact) {
        return (
            <aside className="bg-slate-900/95 backdrop-blur border border-slate-800 rounded-xl p-3.5 space-y-3 shadow-xl max-h-[calc(100vh-6.5rem)] overflow-y-auto">
                <div className="flex items-center justify-between border-b border-slate-800 pb-2">
                    <span className="text-xs font-bold uppercase tracking-wider text-blue-400">
                        Quick Controls
                    </span>
                    <span className="text-xs font-mono text-amber-300 font-semibold">
                        t = {currentTick} / {makespan}
                    </span>
                </div>

                {/* Compact Playback Controls */}
                <div className="space-y-1.5">
                    <div className="flex items-center gap-1.5">
                        <button
                            type="button"
                            onClick={onResetTick}
                            title="Reset to Tick 0"
                            className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-xs text-slate-100 cursor-pointer"
                        >
                            ⏮
                        </button>
                        <button
                            type="button"
                            onClick={() => onStepTick(-1)}
                            disabled={currentTick <= 0}
                            className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-xs text-slate-100 cursor-pointer"
                        >
                            ◀
                        </button>
                        <button
                            type="button"
                            onClick={onTogglePlay}
                            className="flex-1 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white cursor-pointer"
                        >
                            {isPlaying ? 'Pause' : 'Play'}
                        </button>
                        <button
                            type="button"
                            onClick={() => onStepTick(1)}
                            disabled={currentTick >= makespan}
                            className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-xs text-slate-100 cursor-pointer"
                        >
                            ▶
                        </button>
                    </div>
                    <input
                        type="range"
                        min={0}
                        max={Math.max(makespan, 1)}
                        value={currentTick}
                        onChange={(e) => onSetTick(Number(e.target.value))}
                        className="w-full accent-amber-400 cursor-pointer"
                    />
                </div>

                {/* Compact Scenario Selector */}
                <div className="space-y-1">
                    <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-300">
                        Scenario
                    </label>
                    <select
                        value={activePresetId}
                        onChange={(e) => onSelectPreset(e.target.value)}
                        className="w-full bg-slate-950 border border-slate-700 rounded-md px-2.5 py-1.5 text-xs text-slate-100 focus:outline-none focus:border-blue-500"
                    >
                        <optgroup label="Educational Scenarios">
                            {educationalPresets.map((preset) => (
                                <option key={preset.id} value={preset.id}>
                                    {preset.name}
                                </option>
                            ))}
                        </optgroup>
                        <optgroup label="Golden Benchmarks">
                            {benchmarkPresets.map((preset) => (
                                <option key={preset.id} value={preset.id}>
                                    {preset.name}
                                </option>
                            ))}
                        </optgroup>
                        {activePresetId === 'custom' && (
                            <option value="custom">Custom Generated Workload</option>
                        )}
                    </select>
                </div>

                {/* Compact Inspection Mode */}
                <div className="grid grid-cols-2 bg-slate-950 border border-slate-800 rounded-md p-0.5">
                    <button
                        type="button"
                        onClick={() => onChangeViewMode('single')}
                        className={`py-1 text-xs font-semibold rounded transition-colors cursor-pointer ${viewMode === 'single'
                            ? 'bg-blue-600 text-white'
                            : 'text-slate-300 hover:text-white'
                            }`}
                    >
                        Single
                    </button>
                    <button
                        type="button"
                        onClick={() => onChangeViewMode('compare')}
                        className={`py-1 text-xs font-semibold rounded transition-colors cursor-pointer ${viewMode === 'compare'
                            ? 'bg-blue-600 text-white'
                            : 'text-slate-300 hover:text-white'
                            }`}
                    >
                        Compare All
                    </button>
                </div>

                {/* Compact Strategy List */}
                <div className="space-y-1">
                    <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-300">
                        Scheduling Policy
                    </label>
                    <div className="flex flex-col gap-1 max-h-40 overflow-y-auto pr-0.5">
                        {strategies.map((s) => (
                            <button
                                key={s.id}
                                type="button"
                                onClick={() => onSelectStrategy(s.id)}
                                className={`w-full text-left px-2.5 py-1.5 rounded text-xs font-medium transition-colors cursor-pointer ${activeStrategyId === s.id
                                    ? 'bg-blue-600 text-white shadow-sm'
                                    : 'bg-slate-800/85 text-slate-200 hover:bg-slate-700'
                                    }`}
                            >
                                {s.name}
                            </button>
                        ))}
                    </div>
                </div>

                {/* Compact Parameters */}
                <div className="space-y-2 pt-2 border-t border-slate-800 text-xs">
                    <div className="space-y-1">
                        <div className="flex justify-between text-slate-200 font-medium">
                            <span>Delay Threshold (D)</span>
                            <span className="font-mono text-amber-300 font-bold">
                                {options.delayThreshold ?? 2}t
                            </span>
                        </div>
                        <input
                            type="range"
                            min={0}
                            max={6}
                            value={options.delayThreshold ?? 2}
                            onChange={(e) =>
                                onChangeOptions({
                                    ...options,
                                    delayThreshold: Number(e.target.value),
                                })
                            }
                            className="w-full accent-amber-400 cursor-pointer"
                        />
                    </div>

                    <div className="space-y-1">
                        <label className="block text-slate-200 font-medium">
                            Node Fit Heuristic
                        </label>
                        <select
                            disabled={isGreedyStrategy}
                            value={options.fitHeuristic ?? 'first-fit'}
                            onChange={(e) =>
                                onChangeOptions({
                                    ...options,
                                    fitHeuristic: e.target.value as FitHeuristic,
                                })
                            }
                            className="w-full bg-slate-950 border border-slate-700 rounded px-2.5 py-1.5 text-xs text-slate-100 disabled:opacity-50"
                        >
                            <option value="first-fit">First-Fit</option>
                            <option value="best-fit">Best-Fit</option>
                            <option value="worst-fit">Worst-Fit</option>
                        </select>
                    </div>
                </div>
            </aside>
        );
    }

    // =========================================================================
    // FULL EXPANDED CONFIGURATION BAR (Top of Page)
    // =========================================================================
    return (
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4">
            {/* Top Row: Scenario Selector, View Mode, and Playback Controls */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-end">
                {/* 1. Workload / Preset Selector */}
                <div className="lg:col-span-5 space-y-2">
                    <div className="flex items-center justify-between">
                        <label className="text-xs font-semibold uppercase tracking-wider text-slate-300">
                            Workload Scenario / Benchmark
                        </label>
                        <button
                            type="button"
                            onClick={() => setShowGenerator((prev) => !prev)}
                            className="text-xs text-blue-400 hover:text-blue-300 font-semibold cursor-pointer"
                        >
                            {showGenerator ? 'Hide Custom Generator ▲' : '+ Custom Generator ▼'}
                        </button>
                    </div>

                    <select
                        value={activePresetId}
                        onChange={(e) => onSelectPreset(e.target.value)}
                        className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2.5 text-sm text-slate-100 focus:outline-none focus:border-blue-500"
                    >
                        <optgroup label="Educational Edge-Case Scenarios">
                            {educationalPresets.map((preset) => (
                                <option key={preset.id} value={preset.id}>
                                    {preset.name}
                                </option>
                            ))}
                        </optgroup>
                        <optgroup label="Golden Verification Benchmarks (Ground Truth)">
                            {benchmarkPresets.map((preset) => (
                                <option key={preset.id} value={preset.id}>
                                    {preset.name}
                                </option>
                            ))}
                        </optgroup>
                        {activePresetId === 'custom' && (
                            <option value="custom">Custom Generated Workload</option>
                        )}
                    </select>
                </div>

                {/* 2. View Mode Toggle (Single vs. Compare All) */}
                <div className="lg:col-span-3 space-y-2">
                    <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300">
                        Inspection Mode
                    </label>
                    <div className="grid grid-cols-2 bg-slate-950 border border-slate-800 rounded-lg p-1">
                        <button
                            type="button"
                            onClick={() => onChangeViewMode('single')}
                            className={`py-2 text-sm font-medium rounded-md transition-colors cursor-pointer ${viewMode === 'single'
                                ? 'bg-blue-600 text-white'
                                : 'text-slate-300 hover:text-white'
                                }`}
                        >
                            Single Policy
                        </button>
                        <button
                            type="button"
                            onClick={() => onChangeViewMode('compare')}
                            className={`py-2 text-sm font-medium rounded-md transition-colors cursor-pointer ${viewMode === 'compare'
                                ? 'bg-blue-600 text-white'
                                : 'text-slate-300 hover:text-white'
                                }`}
                        >
                            Compare All ({strategies.length})
                        </button>
                    </div>
                </div>

                {/* 3. Simulation Tick Playback Bar */}
                <div className="lg:col-span-4 space-y-2">
                    <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold uppercase tracking-wider text-slate-300">
                            Timeline Playback
                        </span>
                        <span className="font-mono text-sm text-amber-300 font-semibold">
                            Tick {currentTick} / {makespan}
                        </span>
                    </div>

                    <div className="flex items-center gap-2 bg-slate-950 border border-slate-800 rounded-lg p-1.5">
                        <button
                            type="button"
                            onClick={onResetTick}
                            title="Reset to Tick 0"
                            className="px-2.5 py-1.5 rounded bg-slate-800 hover:bg-slate-700 text-sm text-slate-100 cursor-pointer"
                        >
                            ⏮
                        </button>
                        <button
                            type="button"
                            onClick={() => onStepTick(-1)}
                            disabled={currentTick <= 0}
                            title="Step Backward (-1 tick)"
                            className="px-2.5 py-1.5 rounded bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-sm text-slate-100 cursor-pointer"
                        >
                            ◀
                        </button>
                        <button
                            type="button"
                            onClick={onTogglePlay}
                            className="px-3.5 py-1.5 rounded bg-emerald-600 hover:bg-emerald-500 text-sm font-semibold text-white cursor-pointer"
                        >
                            {isPlaying ? 'Pause' : 'Play'}
                        </button>
                        <button
                            type="button"
                            onClick={() => onStepTick(1)}
                            disabled={currentTick >= makespan}
                            title="Step Forward (+1 tick)"
                            className="px-2.5 py-1.5 rounded bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-sm text-slate-100 cursor-pointer"
                        >
                            ▶
                        </button>
                        <input
                            type="range"
                            min={0}
                            max={Math.max(makespan, 1)}
                            value={currentTick}
                            onChange={(e) => onSetTick(Number(e.target.value))}
                            className="flex-1 accent-amber-400 cursor-pointer ml-1"
                        />
                    </div>
                </div>
            </div>

            {/* Active Scenario Context Description */}
            {activePreset && (
                <div className="bg-slate-950/80 border border-slate-800 rounded-lg px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-sm">
                    <p className="text-slate-200 leading-relaxed">
                        {activePreset.description}
                    </p>
                    {activePreset.recommendedStrategyId &&
                        activePreset.recommendedStrategyId !== activeStrategyId && (
                            <button
                                type="button"
                                onClick={() =>
                                    onSelectStrategy(activePreset.recommendedStrategyId!)
                                }
                                className="shrink-0 px-3 py-1.5 rounded-md bg-blue-500/20 border border-blue-500/40 text-blue-300 hover:bg-blue-500/30 text-xs font-semibold cursor-pointer"
                            >
                                Try Recommended:{' '}
                                {activePreset.recommendedStrategyId.toUpperCase()}
                            </button>
                        )}
                </div>
            )}

            {/* Expandable Custom Workload & Cluster Generator */}
            {showGenerator && (
                <div className="bg-slate-950 border border-blue-500/40 rounded-lg p-4 space-y-3.5">
                    <div className="flex items-center justify-between">
                        <h3 className="text-xs font-bold uppercase tracking-wider text-blue-300">
                            Custom Cluster &amp; Synthetic Workload Builder
                        </h3>
                        <button
                            type="button"
                            onClick={() => onGenerateCustom(genConfig)}
                            className="px-3.5 py-1.5 rounded-md bg-blue-600 hover:bg-blue-500 text-xs font-semibold text-white cursor-pointer"
                        >
                            Generate &amp; Run Simulation
                        </button>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4 text-sm">
                        <div>
                            <label className="block text-slate-200 font-medium mb-1">
                                Nodes ({genConfig.nodeCount})
                            </label>
                            <input
                                type="range"
                                min={2}
                                max={8}
                                value={genConfig.nodeCount}
                                onChange={(e) =>
                                    setGenConfig({
                                        ...genConfig,
                                        nodeCount: Number(e.target.value),
                                    })
                                }
                                className="w-full accent-blue-500"
                            />
                        </div>

                        <div>
                            <label className="block text-slate-200 font-medium mb-1">
                                Topology
                            </label>
                            <select
                                value={genConfig.heterogeneousNodes ? 'hetero' : 'homo'}
                                onChange={(e) =>
                                    setGenConfig({
                                        ...genConfig,
                                        heterogeneousNodes: e.target.value === 'hetero',
                                    })
                                }
                                className="w-full bg-slate-900 border border-slate-700 rounded px-2.5 py-1.5 text-sm text-slate-100"
                            >
                                <option value="hetero">Heterogeneous (16/12/8C)</option>
                                <option value="homo">Homogeneous (8C each)</option>
                            </select>
                        </div>

                        <div>
                            <label className="block text-slate-200 font-medium mb-1">
                                Tasks ({genConfig.taskCount})
                            </label>
                            <input
                                type="range"
                                min={4}
                                max={20}
                                value={genConfig.taskCount}
                                onChange={(e) =>
                                    setGenConfig({
                                        ...genConfig,
                                        taskCount: Number(e.target.value),
                                    })
                                }
                                className="w-full accent-blue-500"
                            />
                        </div>

                        <div>
                            <label className="block text-slate-200 font-medium mb-1">
                                <InfoHint id="gen-arrivals">Arrivals</InfoHint>
                            </label>
                            <select
                                value={genConfig.arrivalPattern}
                                onChange={(e) =>
                                    setGenConfig({
                                        ...genConfig,
                                        arrivalPattern: e.target.value as 'uniform' | 'bursty',
                                    })
                                }
                                className="w-full bg-slate-900 border border-slate-700 rounded px-2.5 py-1.5 text-sm text-slate-100"
                            >
                                <option value="bursty">Bursty Spikes</option>
                                <option value="uniform">Uniform Stream</option>
                            </select>
                        </div>

                        <div>
                            <label className="block text-slate-200 font-medium mb-1">
                                <InfoHint id="gen-gang-ratio">Gang Ratio ({Math.round(genConfig.gangRatio * 100)}%)</InfoHint>
                            </label>
                            <input
                                type="range"
                                min={0}
                                max={0.6}
                                step={0.05}
                                value={genConfig.gangRatio}
                                onChange={(e) =>
                                    setGenConfig({
                                        ...genConfig,
                                        gangRatio: Number(e.target.value),
                                    })
                                }
                                className="w-full accent-blue-500"
                            />
                        </div>

                        <div>
                            <label className="block text-slate-200 font-medium mb-1">
                                <InfoHint id="gen-locality">Locality ({Math.round(genConfig.localityRatio * 100)}%)</InfoHint>
                            </label>
                            <input
                                type="range"
                                min={0}
                                max={1}
                                step={0.1}
                                value={genConfig.localityRatio}
                                onChange={(e) =>
                                    setGenConfig({
                                        ...genConfig,
                                        localityRatio: Number(e.target.value),
                                    })
                                }
                                className="w-full accent-blue-500"
                            />
                        </div>
                    </div>
                </div>
            )}

            {/* Bottom Row: Strategy Pills & Algorithm Tuning Parameters */}
            <div className="pt-3 border-t border-slate-800 flex flex-wrap items-center justify-between gap-4">
                {/* Strategy Selector Buttons */}
                <div className="flex flex-wrap gap-2">
                    {strategies.map((s) => (
                        <button
                            key={s.id}
                            type="button"
                            onClick={() => onSelectStrategy(s.id)}
                            className={`px-3.5 py-2 rounded-lg text-sm font-medium transition-colors cursor-pointer ${activeStrategyId === s.id
                                ? 'bg-blue-600 text-white shadow-sm'
                                : 'bg-slate-800 text-slate-200 hover:bg-slate-700'
                                }`}
                        >
                            {s.name}
                        </button>
                    ))}
                </div>

                {/* Algorithm-Specific Parameter Controls */}
                <div className="flex flex-wrap items-center gap-3 text-sm">
                    {/* Delay Threshold Slider */}
                    <div
                        className={`flex items-center gap-2.5 px-3 py-1.5 rounded-lg border ${activeStrategyId === 'delay'
                            ? 'bg-amber-950/40 border-amber-500/50 text-amber-200'
                            : 'bg-slate-950 border-slate-800 text-slate-300'
                            }`}
                    >
                        <label htmlFor="delay-threshold" className="font-medium">
                            <InfoHint id="param-delay-threshold">Delay Threshold</InfoHint>
                        </label>
                        <input
                            id="delay-threshold"
                            type="range"
                            min={0}
                            max={6}
                            value={options.delayThreshold ?? 2}
                            onChange={(e) =>
                                onChangeOptions({
                                    ...options,
                                    delayThreshold: Number(e.target.value),
                                })
                            }
                            className="w-24 accent-amber-400 cursor-pointer"
                        />
                        <span className="font-mono font-bold w-7">
                            {options.delayThreshold ?? 2}t
                        </span>
                    </div>

                    {/* Fit Heuristic Selector (applicable to non-Greedy strategies) */}
                    <div
                        className={`flex items-center gap-2.5 px-3 py-1.5 rounded-lg border ${isGreedyStrategy
                            ? 'bg-slate-950/50 border-slate-800/60 text-slate-500'
                            : 'bg-slate-950 border-slate-800 text-slate-200'
                            }`}
                    >
                        <label htmlFor="fit-heuristic" className="font-medium">
                            Node Fit:
                        </label>
                        <select
                            id="fit-heuristic"
                            disabled={isGreedyStrategy}
                            value={options.fitHeuristic ?? 'first-fit'}
                            onChange={(e) =>
                                onChangeOptions({
                                    ...options,
                                    fitHeuristic: e.target.value as FitHeuristic,
                                })
                            }
                            className="bg-slate-900 border border-slate-700 rounded px-2.5 py-1 text-sm text-slate-100 disabled:opacity-50"
                        >
                            <option value="first-fit">First-Fit</option>
                            <option value="best-fit">Best-Fit</option>
                            <option value="worst-fit">Worst-Fit</option>
                        </select>
                    </div>
                </div>
            </div>

            {/* Active Strategy Explanation Footer */}
            {activeStrategy && (
                <div className="text-sm text-slate-300 flex flex-wrap items-baseline gap-2 pt-1">
                    <span className="font-semibold text-white">
                        {activeStrategy.name}:
                    </span>
                    <span>{activeStrategy.description}</span>
                </div>
            )}
        </div>
    );
}