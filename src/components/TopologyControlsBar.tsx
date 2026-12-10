import { useEffect, useRef, useState } from 'react';
import {
    DEFAULT_GENERATOR_CONFIG,
    generateRandomizedScenario,
    type GeneratorConfig,
} from '../data/workloadGenerator';
import type {
    PresetScenario,
    SchedulerOptions,
    SchedulerStrategy,
} from '../types/scheduler';
import { InfoHint } from './InfoTooltip';

interface TopologyControlsBarProps {
    presets: PresetScenario[];
    activePresetId: string;
    onSelectPreset: (presetId: string) => void;
    onGenerateCustom: (config: GeneratorConfig) => void;

    playbackSpeed?: number;
    onChangePlaybackSpeed?: (speed: number) => void;

    strategies: SchedulerStrategy[];
    activeStrategyId: string;
    onSelectStrategy: (strategyId: string) => void;

    options: SchedulerOptions;
    onChangeOptions: (options: SchedulerOptions) => void;

    currentTick: number;
    makespan: number;
    isPlaying: boolean;
    onTogglePlay: () => void;
    onStepTick: (delta: number) => void;
    onResetTick: () => void;
    onSetTick: (tick: number) => void;
}

const SPEED_OPTIONS = [0.25, 0.5, 0.75, 1, 1.5, 2, 3];

export function TopologyControlsBar({
    presets,
    activePresetId,
    onSelectPreset,
    onGenerateCustom,
    playbackSpeed = 1,
    onChangePlaybackSpeed,
    strategies,
    activeStrategyId,
    onSelectStrategy,
    options,
    onChangeOptions,
    currentTick,
    makespan,
    isPlaying,
    onTogglePlay,
    onStepTick,
    onResetTick,
    onSetTick,
}: TopologyControlsBarProps) {
    const [openMenu, setOpenMenu] = useState<'scenario' | 'scheduler' | 'speed' | null>(null);
    const [showBuilder, setShowBuilder] = useState(false);
    const [genConfig, setGenConfig] = useState<GeneratorConfig>(
        DEFAULT_GENERATOR_CONFIG
    );

    const barRef = useRef<HTMLDivElement | null>(null);

    // Close active popover when clicking outside or pressing Escape
    useEffect(() => {
        if (!openMenu) return;

        const handlePointerDown = (e: MouseEvent) => {
            if (barRef.current && !barRef.current.contains(e.target as Node)) {
                setOpenMenu(null);
            }
        };
        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape') setOpenMenu(null);
        };

        document.addEventListener('mousedown', handlePointerDown);
        document.addEventListener('keydown', handleKeyDown);
        return () => {
            document.removeEventListener('mousedown', handlePointerDown);
            document.removeEventListener('keydown', handleKeyDown);
        };
    }, [openMenu]);

    const educationalPresets = presets.filter(
        (p) => p.category === 'educational'
    );
    const benchmarkPresets = presets.filter(
        (p) => p.category === 'golden-benchmark'
    );

    const activePresetName =
        activePresetId === 'custom'
            ? 'Custom Cluster'
            : presets.find((p) => p.id === activePresetId)?.name ?? 'Select Scenario';

    const activeStrategyName =
        strategies.find((s) => s.id === activeStrategyId)?.name ?? 'Select Scheduler';

    const maxAllowedRacks =
        genConfig.nodeCount > 2
            ? Math.min(3, Math.floor(genConfig.nodeCount / 2))
            : 0;

    const handleNodeCountChange = (newCount: number) => {
        const clamped = Math.max(1, Math.min(12, newCount));
        const maxRacks = clamped > 2 ? Math.min(3, Math.floor(clamped / 2)) : 0;
        setGenConfig((prev) => ({
            ...prev,
            nodeCount: clamped,
            rackCount: Math.min(prev.rackCount ?? 0, maxRacks),
        }));
    };

    const handleRandomizeAll = () => {
        const { config } = generateRandomizedScenario();
        setGenConfig(config);
        onGenerateCustom(config);
        setOpenMenu(null);
    };

    const handleApplyCustom = () => {
        onGenerateCustom(genConfig);
        setShowBuilder(false);
    };

    return (
        <div
            ref={barRef}
            className="bg-slate-900/95 border border-slate-800 rounded-xl px-3 py-2 shadow-lg"
        >
            {/* Sleek Single-Row Control Dock */}
            <div className="flex flex-wrap items-center justify-between gap-2.5">
                {/* GROUP 1: Scenario & Scheduler Pickers + Cluster Tools */}
                <div className="flex flex-wrap items-center gap-2">
                    {/* Scenario Popover Selector */}
                    <div className="relative">
                        <button
                            type="button"
                            onClick={() =>
                                setOpenMenu((m) => (m === 'scenario' ? null : 'scenario'))
                            }
                            aria-expanded={openMenu === 'scenario'}
                            className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border text-sm font-medium transition-colors cursor-pointer ${
                                openMenu === 'scenario'
                                    ? 'bg-slate-800 border-blue-500/70 text-white'
                                    : 'bg-slate-950/90 border-slate-700/90 text-slate-100 hover:border-slate-500'
                            }`}
                            title="Choose workload & cluster scenario"
                        >
                            {/* Layers / Workload Icon */}
                            <svg
                                className="w-4 h-4 text-sky-400 shrink-0"
                                viewBox="0 0 24 24"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="2"
                            >
                                <polygon points="12 2 2 7 12 12 22 7 12 2" />
                                <polyline points="2 17 12 22 22 17" />
                                <polyline points="2 12 12 17 22 12" />
                            </svg>
                            <span className="max-w-[190px] truncate">{activePresetName}</span>
                            <svg
                                className={`w-3.5 h-3.5 text-slate-400 transition-transform ${
                                    openMenu === 'scenario' ? 'rotate-180' : ''
                                }`}
                                viewBox="0 0 24 24"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="2"
                            >
                                <polyline points="6 9 12 15 18 9" />
                            </svg>
                        </button>

                        {openMenu === 'scenario' && (
                            <div className="absolute left-0 top-[calc(100%+6px)] w-80 max-h-96 overflow-y-auto rounded-xl bg-slate-900 border border-slate-700 p-1.5 shadow-2xl z-50">
                                <div className="px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                                    Educational Scenarios
                                </div>
                                {educationalPresets.map((p) => {
                                    const selected = p.id === activePresetId;
                                    return (
                                        <button
                                            key={p.id}
                                            type="button"
                                            onClick={() => {
                                                onSelectPreset(p.id);
                                                setOpenMenu(null);
                                            }}
                                            className={`w-full text-left px-2.5 py-2 rounded-lg text-sm transition-colors flex items-center justify-between gap-2 cursor-pointer ${
                                                selected
                                                    ? 'bg-blue-600/20 text-blue-200 font-semibold'
                                                    : 'text-slate-200 hover:bg-slate-800'
                                            }`}
                                        >
                                            <span className="truncate">{p.name}</span>
                                            <span className="text-xs font-mono text-slate-400 shrink-0">
                                                {p.nodes.length}N · {p.tasks.length}T
                                            </span>
                                        </button>
                                    );
                                })}

                                <div className="my-1 border-t border-slate-800" />
                                <div className="px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                                    Verification Benchmarks
                                </div>
                                {benchmarkPresets.map((p) => {
                                    const selected = p.id === activePresetId;
                                    return (
                                        <button
                                            key={p.id}
                                            type="button"
                                            onClick={() => {
                                                onSelectPreset(p.id);
                                                setOpenMenu(null);
                                            }}
                                            className={`w-full text-left px-2.5 py-2 rounded-lg text-sm transition-colors flex items-center justify-between gap-2 cursor-pointer ${
                                                selected
                                                    ? 'bg-blue-600/20 text-blue-200 font-semibold'
                                                    : 'text-slate-200 hover:bg-slate-800'
                                            }`}
                                        >
                                            <span className="truncate">{p.name}</span>
                                            <span className="text-xs font-mono text-slate-400 shrink-0">
                                                {p.nodes.length}N · {p.tasks.length}T
                                            </span>
                                        </button>
                                    );
                                })}
                            </div>
                        )}
                    </div>

                    {/* Scheduler Policy Popover Selector */}
                    <div className="relative">
                        <button
                            type="button"
                            onClick={() =>
                                setOpenMenu((m) => (m === 'scheduler' ? null : 'scheduler'))
                            }
                            aria-expanded={openMenu === 'scheduler'}
                            className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border text-sm font-medium transition-colors cursor-pointer ${
                                openMenu === 'scheduler'
                                    ? 'bg-slate-800 border-blue-500/70 text-white'
                                    : 'bg-slate-950/90 border-slate-700/90 text-slate-100 hover:border-slate-500'
                            }`}
                            title="Choose cluster scheduling policy"
                        >
                            {/* CPU / Policy Icon */}
                            <svg
                                className="w-4 h-4 text-emerald-400 shrink-0"
                                viewBox="0 0 24 24"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="2"
                            >
                                <rect x="4" y="4" width="16" height="16" rx="2" />
                                <rect x="9" y="9" width="6" height="6" />
                                <line x1="9" y1="1" x2="9" y2="4" />
                                <line x1="15" y1="1" x2="15" y2="4" />
                                <line x1="9" y1="20" x2="9" y2="23" />
                                <line x1="15" y1="20" x2="15" y2="23" />
                            </svg>
                            <span className="max-w-[185px] truncate">{activeStrategyName}</span>
                            <svg
                                className={`w-3.5 h-3.5 text-slate-400 transition-transform ${
                                    openMenu === 'scheduler' ? 'rotate-180' : ''
                                }`}
                                viewBox="0 0 24 24"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="2"
                            >
                                <polyline points="6 9 12 15 18 9" />
                            </svg>
                        </button>

                        {openMenu === 'scheduler' && (
                            <div className="absolute left-0 top-[calc(100%+6px)] w-80 max-h-96 overflow-y-auto rounded-xl bg-slate-900 border border-slate-700 p-1.5 shadow-2xl z-50">
                                <div className="px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                                    Scheduling Policy
                                </div>
                                {strategies.map((s) => {
                                    const selected = s.id === activeStrategyId;
                                    return (
                                        <button
                                            key={s.id}
                                            type="button"
                                            onClick={() => {
                                                onSelectStrategy(s.id);
                                                setOpenMenu(null);
                                            }}
                                            className={`w-full text-left px-2.5 py-2 rounded-lg transition-colors cursor-pointer ${
                                                selected
                                                    ? 'bg-emerald-600/20 text-emerald-200'
                                                    : 'text-slate-200 hover:bg-slate-800'
                                            }`}
                                        >
                                            <div className="text-sm font-semibold">{s.name}</div>
                                            <div className="text-xs text-slate-400 line-clamp-1">
                                                {s.description}
                                            </div>
                                        </button>
                                    );
                                })}
                            </div>
                        )}
                    </div>

                    {/* Inline Delay Threshold Pill (Only visible when Delay Scheduler active) */}
                    {activeStrategyId === 'delay' && (
                        <div className="inline-flex items-center gap-2 bg-slate-950 border border-slate-700/80 rounded-lg px-2.5 py-1.5 text-sm">
                            <span className="text-slate-300">
                                <InfoHint id="param-delay-threshold">Wait</InfoHint>:
                            </span>
                            <input
                                type="range"
                                min={1}
                                max={6}
                                value={options.delayThreshold ?? 2}
                                onChange={(e) =>
                                    onChangeOptions({
                                        ...options,
                                        delayThreshold: Number(e.target.value),
                                    })
                                }
                                className="w-14 accent-blue-500 cursor-pointer"
                            />
                            <span className="font-mono font-semibold text-blue-300">
                                {options.delayThreshold ?? 2}t
                            </span>
                        </div>
                    )}

                    {/* Compact Cluster Builder & Randomize Buttons */}
                    <div className="inline-flex items-center rounded-lg border border-slate-700/90 bg-slate-950/90 p-0.5">
                        <button
                            type="button"
                            onClick={() => setShowBuilder((prev) => !prev)}
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-sm font-medium transition-colors cursor-pointer ${
                                showBuilder
                                    ? 'bg-blue-600 text-white'
                                    : 'text-slate-200 hover:bg-slate-800 hover:text-white'
                            }`}
                            title="Configure custom cluster nodes, racks & workload"
                        >
                            <svg
                                className="w-4 h-4"
                                viewBox="0 0 24 24"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="2"
                            >
                                <line x1="4" y1="21" x2="4" y2="14" />
                                <line x1="4" y1="10" x2="4" y2="3" />
                                <line x1="12" y1="21" x2="12" y2="12" />
                                <line x1="12" y1="8" x2="12" y2="3" />
                                <line x1="20" y1="21" x2="20" y2="16" />
                                <line x1="20" y1="12" x2="20" y2="3" />
                                <line x1="1" y1="14" x2="7" y2="14" />
                                <line x1="9" y1="8" x2="15" y2="8" />
                                <line x1="17" y1="16" x2="23" y2="16" />
                            </svg>
                            <span>Custom</span>
                        </button>

                        <button
                            type="button"
                            onClick={handleRandomizeAll}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-sm font-medium text-sky-300 hover:bg-slate-800 transition-colors cursor-pointer"
                            title="Generate a random cluster & task stream"
                        >
                            <svg
                                className="w-4 h-4"
                                viewBox="0 0 24 24"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="2"
                            >
                                <polyline points="16 3 21 3 21 8" />
                                <line x1="4" y1="20" x2="21" y2="3" />
                                <polyline points="21 16 21 21 16 21" />
                                <line x1="15" y1="15" x2="21" y2="21" />
                                <line x1="4" y1="4" x2="9" y2="9" />
                            </svg>
                            <span className="hidden xl:inline">Random</span>
                        </button>
                    </div>
                </div>

                {/* GROUP 2: Segmented Media Transport + Timeline Scrubber + Speed */}
                <div className="flex flex-wrap items-center gap-2 bg-slate-950/90 border border-slate-800 rounded-lg px-2 py-1">
                    {/* Media Buttons Together */}
                    <div className="inline-flex items-center gap-1">
                        <button
                            type="button"
                            onClick={onResetTick}
                            className="inline-flex items-center justify-center p-1.5 rounded-md text-slate-300 hover:bg-slate-800 hover:text-white transition-colors cursor-pointer"
                            title="Reset to t=0"
                            aria-label="Reset simulation"
                        >
                            <svg
                                className="w-4 h-4"
                                viewBox="0 0 24 24"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="2"
                            >
                                <polygon points="19 20 9 12 19 4 19 20" />
                                <line x1="5" y1="19" x2="5" y2="5" />
                            </svg>
                        </button>

                        <button
                            type="button"
                            onClick={() => onStepTick(-1)}
                            disabled={currentTick <= 0}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-slate-800/90 hover:bg-slate-700 disabled:opacity-40 text-sm font-mono font-medium text-slate-200 transition-colors cursor-pointer"
                            title="Step backward 1 tick (plays reverse transit)"
                        >
                            <svg
                                className="w-3.5 h-3.5"
                                viewBox="0 0 24 24"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="2.2"
                            >
                                <polyline points="15 18 9 12 15 6" />
                            </svg>
                            <span>1t</span>
                        </button>

                        <button
                            type="button"
                            onClick={onTogglePlay}
                            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-sm font-semibold transition-colors cursor-pointer ${
                                isPlaying
                                    ? 'bg-amber-500/20 border border-amber-500/50 text-amber-300'
                                    : 'bg-blue-600 hover:bg-blue-500 text-white'
                            }`}
                        >
                            {isPlaying ? (
                                <>
                                    <svg
                                        className="w-3.5 h-3.5"
                                        viewBox="0 0 24 24"
                                        fill="currentColor"
                                    >
                                        <rect x="6" y="4" width="4" height="16" rx="1" />
                                        <rect x="14" y="4" width="4" height="16" rx="1" />
                                    </svg>
                                    <span>Pause</span>
                                </>
                            ) : (
                                <>
                                    <svg
                                        className="w-3.5 h-3.5"
                                        viewBox="0 0 24 24"
                                        fill="currentColor"
                                    >
                                        <polygon points="5 3 19 12 5 21 5 3" />
                                    </svg>
                                    <span>Play</span>
                                </>
                            )}
                        </button>

                        <button
                            type="button"
                            onClick={() => onStepTick(1)}
                            disabled={currentTick >= makespan}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-slate-800/90 hover:bg-slate-700 disabled:opacity-40 text-sm font-mono font-medium text-slate-200 transition-colors cursor-pointer"
                            title="Step forward 1 tick"
                        >
                            <span>1t</span>
                            <svg
                                className="w-3.5 h-3.5"
                                viewBox="0 0 24 24"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="2.2"
                            >
                                <polyline points="9 18 15 12 9 6" />
                            </svg>
                        </button>
                    </div>

                    {/* Timeline Scrubber + Tick Readout */}
                    <div className="flex items-center gap-2 pl-2 border-l border-slate-800">
                        <input
                            type="range"
                            min={0}
                            max={makespan}
                            value={currentTick}
                            onChange={(e) => onSetTick(Number(e.target.value))}
                            className="w-24 sm:w-32 accent-blue-500 cursor-pointer"
                            aria-label="Simulation timeline tick"
                        />
                        <span className="text-sm font-mono text-slate-200 min-w-[66px] text-right">
                            t=<strong className="text-amber-300">{currentTick}</strong>/{makespan}
                        </span>
                    </div>

                    {/* Compact Speed Popover Pill */}
                    {onChangePlaybackSpeed && (
                        <div className="relative pl-2 border-l border-slate-800">
                            <button
                                type="button"
                                onClick={() =>
                                    setOpenMenu((m) => (m === 'speed' ? null : 'speed'))
                                }
                                aria-expanded={openMenu === 'speed'}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-slate-900 hover:bg-slate-800 border border-slate-700 text-sm font-mono font-semibold text-sky-300 transition-colors cursor-pointer"
                                title="Adjust visualizer playback & transit speed"
                            >
                                <span>{playbackSpeed}x</span>
                                <svg
                                    className="w-3 h-3 text-slate-400"
                                    viewBox="0 0 24 24"
                                    fill="none"
                                    stroke="currentColor"
                                    strokeWidth="2.2"
                                >
                                    <polyline points="6 9 12 15 18 9" />
                                </svg>
                            </button>

                            {openMenu === 'speed' && (
                                <div className="absolute right-0 top-[calc(100%+6px)] w-28 rounded-xl bg-slate-900 border border-slate-700 p-1 shadow-2xl z-50">
                                    {SPEED_OPTIONS.map((spd) => (
                                        <button
                                            key={spd}
                                            type="button"
                                            onClick={() => {
                                                onChangePlaybackSpeed(spd);
                                                setOpenMenu(null);
                                            }}
                                            className={`w-full text-left px-2.5 py-1.5 rounded-lg text-sm font-mono transition-colors flex items-center justify-between cursor-pointer ${
                                                spd === playbackSpeed
                                                    ? 'bg-sky-500/20 text-sky-300 font-bold'
                                                    : 'text-slate-200 hover:bg-slate-800'
                                            }`}
                                        >
                                            <span>{spd}x</span>
                                            {spd === 1 && (
                                                <span className="text-[11px] font-sans text-slate-400">
                                                    Base
                                                </span>
                                            )}
                                        </button>
                                    ))}
                                </div>
                            )}
                        </div>
                    )}
                </div>
            </div>

            {/* Expandable Custom Cluster & Workload Drawer */}
            {showBuilder && (
                <div className="mt-2.5 pt-2.5 border-t border-slate-800 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-sm">
                    {/* Nodes & Hardware Mix */}
                    <div className="bg-slate-950/80 border border-slate-800 rounded-lg p-2.5 space-y-2">
                        <div className="flex items-center justify-between">
                            <span className="font-semibold text-slate-200">Nodes (1-12)</span>
                            <span className="font-mono font-semibold text-sky-300">
                                {genConfig.nodeCount}
                            </span>
                        </div>
                        <input
                            type="range"
                            min={1}
                            max={12}
                            value={genConfig.nodeCount}
                            onChange={(e) => handleNodeCountChange(Number(e.target.value))}
                            className="w-full accent-sky-500 cursor-pointer"
                        />

                        <label className="flex items-center justify-between pt-0.5 cursor-pointer text-xs text-slate-300">
                            <span>Assorted CPU/GPU Tiers</span>
                            <input
                                type="checkbox"
                                checked={genConfig.heterogeneousNodes}
                                onChange={(e) =>
                                    setGenConfig((prev) => ({
                                        ...prev,
                                        heterogeneousNodes: e.target.checked,
                                    }))
                                }
                                className="accent-sky-500"
                            />
                        </label>
                    </div>

                    {/* Rack Organization */}
                    <div className="bg-slate-950/80 border border-slate-800 rounded-lg p-2.5 space-y-2">
                        <div className="flex items-center justify-between">
                            <span className="font-semibold text-slate-200">Racks</span>
                            <span className="font-mono text-xs text-slate-400">
                                {genConfig.nodeCount <= 2
                                    ? 'Needs > 2 nodes'
                                    : `${genConfig.rackCount ?? 0} Rack(s)`}
                            </span>
                        </div>

                        <input
                            type="range"
                            min={0}
                            max={maxAllowedRacks}
                            disabled={maxAllowedRacks === 0}
                            value={genConfig.rackCount ?? 0}
                            onChange={(e) =>
                                setGenConfig((prev) => ({
                                    ...prev,
                                    rackCount: Number(e.target.value),
                                }))
                            }
                            className="w-full accent-indigo-500 disabled:opacity-40 cursor-pointer"
                        />
                        <p className="text-xs text-slate-400 leading-snug">
                            {maxAllowedRacks === 0
                                ? 'Unlocks at 3+ nodes.'
                                : '0 = standalone; 1-3 = ToR rack switches.'}
                        </p>
                    </div>

                    {/* Task Stream & Arrivals */}
                    <div className="bg-slate-950/80 border border-slate-800 rounded-lg p-2.5 space-y-2">
                        <div className="flex items-center justify-between">
                            <span className="font-semibold text-slate-200">Tasks</span>
                            <span className="font-mono text-amber-300">
                                {genConfig.taskCount}
                            </span>
                        </div>

                        <input
                            type="range"
                            min={3}
                            max={18}
                            value={genConfig.taskCount}
                            onChange={(e) =>
                                setGenConfig((prev) => ({
                                    ...prev,
                                    taskCount: Number(e.target.value),
                                }))
                            }
                            className="w-full accent-amber-500 cursor-pointer"
                        />

                        <div className="flex items-center justify-between gap-2 text-xs">
                            <span className="text-slate-300">
                                <InfoHint id="gen-arrivals">Arrivals</InfoHint>
                            </span>
                            <div className="inline-flex rounded-md bg-slate-900 border border-slate-700 p-0.5">
                                {(['bursty', 'uniform'] as const).map((pattern) => (
                                    <button
                                        key={pattern}
                                        type="button"
                                        onClick={() =>
                                            setGenConfig((prev) => ({
                                                ...prev,
                                                arrivalPattern: pattern,
                                            }))
                                        }
                                        className={`px-2 py-0.5 rounded capitalize cursor-pointer ${
                                            genConfig.arrivalPattern === pattern
                                                ? 'bg-amber-500/20 text-amber-300 font-semibold'
                                                : 'text-slate-400 hover:text-slate-200'
                                        }`}
                                    >
                                        {pattern}
                                    </button>
                                ))}
                            </div>
                        </div>
                    </div>

                    {/* Constraints & Apply */}
                    <div className="bg-slate-950/80 border border-slate-800 rounded-lg p-2.5 flex flex-col justify-between space-y-2">
                        <div className="space-y-1.5 text-xs">
                            <div className="flex items-center justify-between">
                                <span className="text-slate-300">
                                    <InfoHint id="gen-gang-ratio">Gang Ratio</InfoHint>
                                </span>
                                <span className="font-mono text-purple-300">
                                    {Math.round(genConfig.gangRatio * 100)}%
                                </span>
                            </div>
                            <input
                                type="range"
                                min={0}
                                max={0.6}
                                step={0.1}
                                value={genConfig.gangRatio}
                                onChange={(e) =>
                                    setGenConfig((prev) => ({
                                        ...prev,
                                        gangRatio: Number(e.target.value),
                                    }))
                                }
                                className="w-full accent-purple-500 cursor-pointer"
                            />

                            <div className="flex items-center justify-between">
                                <span className="text-slate-300">
                                    <InfoHint id="gen-locality">Locality</InfoHint>
                                </span>
                                <span className="font-mono text-emerald-300">
                                    {Math.round(genConfig.localityRatio * 100)}%
                                </span>
                            </div>
                            <input
                                type="range"
                                min={0}
                                max={1}
                                step={0.1}
                                value={genConfig.localityRatio}
                                onChange={(e) =>
                                    setGenConfig((prev) => ({
                                        ...prev,
                                        localityRatio: Number(e.target.value),
                                    }))
                                }
                                className="w-full accent-emerald-500 cursor-pointer"
                            />
                        </div>

                        <button
                            type="button"
                            onClick={handleApplyCustom}
                            className="w-full py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-sm font-semibold transition-colors cursor-pointer"
                        >
                            Generate Cluster
                        </button>
                    </div>
                </div>
            )}
        </div>
    );
}
