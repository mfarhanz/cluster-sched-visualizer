import { useState } from 'react';
import type { Allocation, ClusterNode, Task } from '../types/scheduler';

export interface ActiveNodeTask {
    allocation: Allocation;
    task: Task;
    remainingTicks: number;
}

export type NodeDensityMode = 'normal' | 'compact' | 'micro';

interface TopologyNodeCardProps {
    node: ClusterNode;
    activeTasks: ActiveNodeTask[];
    portSide: 'left' | 'right' | 'top';
    density?: NodeDensityMode;
    isReceivingTask?: boolean;
    isLocalitySource?: boolean;
    isGangActive?: boolean;
    isDimmed?: boolean;
    onHoverChange?: (hovered: boolean) => void;
}

export function TopologyNodeCard({
    node,
    activeTasks,
    portSide,
    density = 'normal',
    isReceivingTask = false,
    isLocalitySource = false,
    isGangActive = false,
    isDimmed = false,
    onHoverChange,
}: TopologyNodeCardProps) {
    const [hovered, setHovered] = useState(false);

    const isGpu = node.nodeType === 'gpu';
    const usedCpu = activeTasks.reduce((sum, item) => sum + item.task.cpuRequired, 0);
    const usedRam = activeTasks.reduce((sum, item) => sum + item.task.ramRequired, 0);

    const cpuPct = Math.min(100, Math.round((usedCpu / node.totalCpu) * 100));
    const ramPct = Math.min(100, Math.round((usedRam / node.totalRam) * 100));

    const agentStatus =
        cpuPct >= 90 || ramPct >= 90
            ? {
                  label: 'Saturated',
                  badgeClass: 'bg-amber-500/15 border-amber-400/45 text-amber-300',
              }
            : activeTasks.length > 0
            ? {
                  label: 'Busy / Slots Available',
                  badgeClass: 'bg-sky-500/15 border-sky-400/45 text-sky-300',
              }
            : {
                  label: 'Idle / Ready',
                  badgeClass: 'bg-emerald-500/15 border-emerald-400/45 text-emerald-300',
              };

    const isMicro = density === 'micro';
    const isCompact = density === 'compact';

    // Port connector positioning where wires plug in
    const portSizeClass = isMicro ? 'w-2.5 h-2.5 border' : 'w-3 h-3 border-2';
    const portPositionClass =
        portSide === 'left'
            ? `${isMicro ? '-left-1.5' : '-left-2'} top-1/2 -translate-y-1/2`
            : portSide === 'right'
            ? `${isMicro ? '-right-1.5' : '-right-2'} top-1/2 -translate-y-1/2`
            : `${isMicro ? '-top-1.5' : '-top-2'} left-1/2 -translate-x-1/2`;

    const borderGlowClass = isReceivingTask
        ? 'border-sky-400 shadow-[0_0_16px_rgba(56,189,248,0.35)]'
        : isLocalitySource
        ? 'border-amber-400/80 shadow-[0_0_12px_rgba(251,191,36,0.25)]'
        : isGangActive
        ? 'border-purple-400/80 shadow-[0_0_12px_rgba(192,132,252,0.22)]'
        : isGpu
        ? 'border-violet-500/45 hover:border-violet-400'
        : 'border-slate-700/90 hover:border-slate-500';

    const cardPaddingClass = isMicro
        ? 'px-2 py-1.5 rounded-lg'
        : isCompact
        ? 'px-2.5 py-1.5 rounded-lg'
        : 'px-2.5 py-2 rounded-xl';

    const cleanNodeName = node.name.replace(/\s*\(\d+C\)/, '');

    const handleMouseEnter = () => {
        setHovered(true);
        onHoverChange?.(true);
    };

    const handleMouseLeave = () => {
        setHovered(false);
        onHoverChange?.(false);
    };

    return (
        <div
            onMouseEnter={handleMouseEnter}
            onMouseLeave={handleMouseLeave}
            className={`relative select-none border bg-slate-900/95 transition-all duration-200 ${cardPaddingClass} ${borderGlowClass} ${
                hovered ? 'z-50' : 'z-10'
            } ${isDimmed ? 'opacity-25 blur-[1.5px]' : 'opacity-100'}`}
        >
            {/* Inbound Hardware Connector Port */}
            <span
                data-node-port={node.id}
                aria-hidden="true"
                className={`absolute ${portPositionClass} ${portSizeClass} rounded-full transition-colors duration-200 z-10 ${
                    isReceivingTask
                        ? 'bg-sky-400 border-sky-200 shadow-[0_0_8px_rgba(56,189,248,0.85)]'
                        : isGpu
                        ? 'bg-slate-900 border-violet-400'
                        : 'bg-slate-900 border-slate-500'
                }`}
            />

            {/* Top Row: Hardware Tag + Node Name (hidden in micro) + CPU Ratio (normal only) */}
            <div className={`flex items-center justify-between gap-1.5 ${isMicro ? 'mb-1' : 'mb-1.5'}`}>
                <div className="flex items-center gap-1.5 min-w-0">
                    <span
                        className={`inline-flex items-center justify-center rounded font-mono font-bold tracking-wider shrink-0 ${
                            isMicro ? 'px-1 py-0 text-[9px]' : 'px-1.5 py-0.5 text-[10px]'
                        } ${
                            isGpu
                                ? 'bg-violet-950 border border-violet-500/50 text-violet-300'
                                : 'bg-slate-800 border border-slate-600/70 text-slate-300'
                        }`}
                    >
                        {isGpu ? 'GPU' : 'CPU'}
                    </span>

                    {!isMicro && (
                        <span
                            className={`font-semibold text-slate-100 truncate ${
                                isCompact ? 'text-[11px]' : 'text-xs'
                            }`}
                        >
                            {cleanNodeName}
                        </span>
                    )}
                </div>

                {density === 'normal' && (
                    <span className="text-[11px] font-mono text-slate-400 shrink-0">
                        {usedCpu}/{node.totalCpu}C
                    </span>
                )}
            </div>

            {/* Compact CPU & RAM Utilization Bars */}
            <div className={isMicro ? 'space-y-0.5 mb-1' : 'space-y-1 mb-1.5'}>
                <div className={`${isMicro ? 'h-1' : 'h-1.5'} w-full rounded-full bg-slate-800 overflow-hidden`}>
                    <div
                        className={`h-full rounded-full transition-all duration-300 ${
                            isGpu ? 'bg-violet-400' : 'bg-sky-400'
                        }`}
                        style={{ width: `${cpuPct}%` }}
                    />
                </div>
                <div className={`${isMicro ? 'h-0.5' : 'h-1'} w-full rounded-full bg-slate-800/80 overflow-hidden`}>
                    <div
                        className="h-full rounded-full bg-teal-400/80 transition-all duration-300"
                        style={{ width: `${ramPct}%` }}
                    />
                </div>
            </div>

            {/* Adaptive Running Task Queue */}
            {isMicro ? (
                /* Micro Queue: Ultra-minimalist color blocks (square = GPU task, circle = CPU task) */
                <div className="min-h-2.5 flex flex-wrap items-center gap-1">
                    {activeTasks.length === 0 ? (
                        <span className="w-1.5 h-1.5 rounded-full bg-slate-700/80 inline-block" />
                    ) : (
                        activeTasks.map(({ allocation, task }) => {
                            const isTaskGpu = task.taskType === 'gpu';
                            return (
                                <span
                                    key={allocation.taskId}
                                    className={`inline-block w-2 h-2 ${
                                        isTaskGpu
                                            ? 'rounded-xs bg-violet-400'
                                            : 'rounded-full bg-sky-400'
                                    } ${
                                        !allocation.isLocal
                                            ? 'ring-1 ring-amber-400'
                                            : allocation.gangId
                                            ? 'ring-1 ring-purple-300'
                                            : ''
                                    }`}
                                />
                            );
                        })
                    )}
                </div>
            ) : (
                /* Normal & Compact Queue */
                <div className={`${isCompact ? 'min-h-4.5' : 'min-h-5'} flex flex-wrap items-center gap-1`}>
                    {activeTasks.length === 0 ? (
                        <span className="text-[10px] font-mono text-slate-500">Idle</span>
                    ) : (
                        activeTasks.map(({ allocation, task, remainingTicks }) => {
                            const isTaskGpu = task.taskType === 'gpu';
                            return (
                                <span
                                    key={allocation.taskId}
                                    className={`inline-flex items-center gap-1 font-mono font-medium transition-all duration-200 ${
                                        isCompact ? 'px-1 py-0 text-[9px]' : 'px-1.5 py-0.5 text-[10px]'
                                    } ${
                                        isTaskGpu
                                            ? 'rounded-sm bg-violet-500/20 border border-violet-400/50 text-violet-200'
                                            : 'rounded-full bg-sky-500/20 border border-sky-400/50 text-sky-200'
                                    }`}
                                >
                                    <span>{allocation.taskId}</span>
                                    {allocation.gangId && (
                                        <span className="w-1.5 h-1.5 rounded-full bg-purple-400" />
                                    )}
                                    {!allocation.isLocal && (
                                        <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />
                                    )}
                                    {density === 'normal' && (
                                        <span className="text-[9px] opacity-75">{remainingTicks}t</span>
                                    )}
                                </span>
                            );
                        })
                    )}
                </div>
            )}

            {/* Streamlined Hover Inspector Card (Zero Layout Shift) */}
            <div
                className={`pointer-events-none absolute left-1/2 -translate-x-1/2 bottom-[calc(100%+8px)] w-64 rounded-xl bg-slate-950/35 border border-slate-500/45 p-2.5 shadow-[0_8px_28px_rgba(2,6,23,0.65)] [text-shadow:0_1px_4px_rgb(2_6_23/95%)] z-50 transition-all duration-150 ${
                    hovered
                        ? 'opacity-100 translate-y-0'
                        : 'opacity-0 translate-y-1 invisible'
                }`}
            >
                {/* Header: Name, Location/Type, Load %, & Inline Agent Status */}
                <div className="flex items-start justify-between gap-2 pb-2 mb-2 border-b border-slate-600/40">
                    <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                            <span
                                className={`px-1.5 py-0.5 rounded font-mono text-[9px] font-bold ${
                                    isGpu
                                        ? 'bg-violet-950/60 border border-violet-500/45 text-violet-300'
                                        : 'bg-slate-800/60 border border-slate-600/50 text-slate-300'
                                }`}
                            >
                                {isGpu ? 'GPU' : 'CPU'}
                            </span>
                            <span className="text-xs font-bold text-white truncate">
                                {cleanNodeName}
                            </span>
                        </div>
                        <div className="text-[10px] font-mono text-slate-200 mt-0.5">
                            {node.rackId ? `Rack ${node.rackId}` : 'Standalone'} ·{' '}
                            <span className="text-sky-300 font-semibold">{cpuPct}%</span>
                        </div>
                    </div>

                    <span
                        className={`px-1.5 py-0.5 rounded border text-[10px] font-medium shrink-0 ${agentStatus.badgeClass}`}
                    >
                        {agentStatus.label}
                    </span>
                </div>

                {/* Single-Row Shaded CPU & Memory Pills */}
                <div className="grid grid-cols-2 gap-1.5 mb-2 font-mono text-[11px]">
                    <div className="flex items-center justify-between rounded-md bg-slate-950/40 border border-slate-600/45 px-2 py-1">
                        <span className="font-sans text-[10px] text-slate-200">CPU</span>
                        <span className="text-white font-semibold">
                            {usedCpu}/{node.totalCpu}C
                        </span>
                    </div>
                    <div className="flex items-center justify-between rounded-md bg-slate-900/35 border border-slate-600/40 px-2 py-1">
                        <span className="font-sans text-[10px] text-slate-200">MEM</span>
                        <span className="text-white font-semibold">
                            {usedRam}/{node.totalRam}GB
                        </span>
                    </div>
                </div>

                {/* Active Tasks (No Redundant Header) */}
                {activeTasks.length === 0 ? (
                    <div className="text-[11px] text-slate-300 italic">
                        No active tasks on this node
                    </div>
                ) : (
                    <div className="space-y-1">
                        {activeTasks.map(({ allocation, task, remainingTicks }) => (
                            <div
                                key={allocation.taskId}
                                className="flex items-center justify-between text-[11px] bg-slate-900/40 border border-slate-600/40 rounded px-2 py-1"
                            >
                                <div className="truncate pr-1.5">
                                    <span className="font-mono font-semibold text-white">
                                        {allocation.taskId}
                                    </span>{' '}
                                    <span className="text-slate-100">{task.name}</span>
                                </div>
                                <div className="flex items-center gap-1.5 shrink-0 font-mono text-[10px]">
                                    <span
                                        className={
                                            allocation.isLocal ? 'text-emerald-300' : 'text-amber-300'
                                        }
                                    >
                                        {allocation.isLocal ? 'LOCAL' : 'REMOTE'}
                                    </span>
                                    <span className="text-slate-200">{remainingTicks}t</span>
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </div>
        </div>
    );
}
