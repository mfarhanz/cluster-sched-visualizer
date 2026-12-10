import { useState } from 'react';
import type { Allocation, ClusterNode, Task } from '../types/scheduler';

export interface ActiveNodeTask {
    allocation: Allocation;
    task: Task;
    remainingTicks: number;
}

interface TopologyNodeCardProps {
    node: ClusterNode;
    activeTasks: ActiveNodeTask[];
    currentTick: number;
    portSide: 'left' | 'right' | 'top';
    isReceivingTask?: boolean;
    isLocalitySource?: boolean;
    isGangActive?: boolean;
}

export function TopologyNodeCard({
    node,
    activeTasks,
    currentTick,
    portSide,
    isReceivingTask = false,
    isLocalitySource = false,
    isGangActive = false,
}: TopologyNodeCardProps) {
    const [hovered, setHovered] = useState(false);

    const isGpu = node.nodeType === 'gpu';
    const usedCpu = activeTasks.reduce((sum, item) => sum + item.task.cpuRequired, 0);
    const usedRam = activeTasks.reduce((sum, item) => sum + item.task.ramRequired, 0);

    const cpuPct = Math.min(100, Math.round((usedCpu / node.totalCpu) * 100));
    const ramPct = Math.min(100, Math.round((usedRam / node.totalRam) * 100));

    // Background Node Agent state reported to Control Plane
    const agentStatus =
        cpuPct >= 90 || ramPct >= 90
            ? { label: 'Saturated', dot: 'bg-amber-400', text: 'text-amber-300' }
            : activeTasks.length > 0
                ? { label: 'Busy (Slots Free)', dot: 'bg-sky-400', text: 'text-sky-300' }
                : { label: 'Idle / Ready', dot: 'bg-emerald-400', text: 'text-emerald-300' };

    // Port connector positioning where wires plug in
    const portPositionClass =
        portSide === 'left'
            ? '-left-2 top-1/2 -translate-y-1/2'
            : portSide === 'right'
                ? '-right-2 top-1/2 -translate-y-1/2'
                : '-top-2 left-1/2 -translate-x-1/2';

    const borderGlowClass = isReceivingTask
        ? 'border-sky-400 shadow-[0_0_18px_rgba(56,189,248,0.32)]'
        : isLocalitySource
            ? 'border-amber-400/80 shadow-[0_0_14px_rgba(251,191,36,0.25)]'
            : isGangActive
                ? 'border-purple-400/80 shadow-[0_0_14px_rgba(192,132,252,0.22)]'
                : isGpu
                    ? 'border-violet-500/45 hover:border-violet-400'
                    : 'border-slate-700/90 hover:border-slate-500';

    return (
        <div
            onMouseEnter={() => setHovered(true)}
            onMouseLeave={() => setHovered(false)}
            className={`relative select-none rounded-xl border bg-slate-900/95 px-3 py-2.5 transition-all duration-200 ${borderGlowClass}`}
        >
            {/* Common Inbound Hardware Connector Port */}
            <span
                data-node-port={node.id}
                aria-hidden="true"
                className={`absolute ${portPositionClass} w-3.5 h-3.5 rounded-full border-2 transition-colors duration-200 z-10 ${isReceivingTask
                        ? 'bg-sky-400 border-sky-200 shadow-[0_0_8px_rgba(56,189,248,0.8)]'
                        : isGpu
                            ? 'bg-slate-900 border-violet-400'
                            : 'bg-slate-900 border-slate-500'
                    }`}
            />

            {/* Top Row: Node Name + Hardware Type Shape */}
            <div className="flex items-center justify-between gap-2 mb-2">
                <div className="flex items-center gap-1.5 min-w-0">
                    {isGpu ? (
                        /* Diamond/Hexagon-inspired GPU accelerator badge */
                        <span
                            className="inline-flex items-center justify-center px-1.5 py-0.5 rounded bg-violet-950 border border-violet-500/50 text-[10px] font-bold tracking-wider text-violet-300 shrink-0"
                            title="GPU Accelerator Node"
                        >
                            GPU
                        </span>
                    ) : (
                        <span
                            className="inline-flex items-center justify-center px-1.5 py-0.5 rounded bg-slate-800 border border-slate-600/70 text-[10px] font-bold tracking-wider text-slate-300 shrink-0"
                            title="Standard CPU Compute Node"
                        >
                            CPU
                        </span>
                    )}
                    <span className="text-xs font-semibold text-slate-100 truncate">
                        {node.name.replace(/\s*\(\d+C\)/, '')}
                    </span>
                </div>

                <span className="text-[11px] font-mono text-slate-400 shrink-0">
                    {usedCpu}/{node.totalCpu}C
                </span>
            </div>

            {/* Compact CPU & RAM Fill Bars */}
            <div className="space-y-1 mb-2">
                <div className="h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
                    <div
                        className={`h-full rounded-full transition-all duration-300 ${isGpu ? 'bg-violet-400' : 'bg-sky-400'
                            }`}
                        style={{ width: `${cpuPct}%` }}
                    />
                </div>
                <div className="h-1 w-full rounded-full bg-slate-800/80 overflow-hidden">
                    <div
                        className="h-full rounded-full bg-teal-400/80 transition-all duration-300"
                        style={{ width: `${ramPct}%` }}
                    />
                </div>
            </div>

            {/* Compact Running Task Slots (Visual Representation Inside Node) */}
            <div className="min-h-[22px] flex flex-wrap items-center gap-1">
                {activeTasks.length === 0 ? (
                    <span className="text-[10px] text-slate-500 italic">Idle</span>
                ) : (
                    activeTasks.map(({ allocation, task, remainingTicks }) => {
                        const isTaskGpu = task.taskType === 'gpu';
                        return (
                            <span
                                key={allocation.taskId}
                                className={`inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-mono font-medium transition-all duration-200 ${isTaskGpu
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
                                <span className="text-[9px] opacity-75">{remainingTicks}t</span>
                            </span>
                        );
                    })
                )}
            </div>

            {/* Elevated Hover Overlay Card (Zero Layout Shift / Non-Disruptive) */}
            <div
                className={`pointer-events-none absolute left-1/2 -translate-x-1/2 bottom-[calc(100%+8px)] w-64 rounded-xl bg-slate-900/98 backdrop-blur-md border border-slate-600 p-3 shadow-2xl z-40 transition-all duration-150 ${hovered
                        ? 'opacity-100 translate-y-0'
                        : 'opacity-0 translate-y-1 invisible'
                    }`}
            >
                <div className="flex items-center justify-between border-b border-slate-800 pb-1.5 mb-2">
                    <div>
                        <div className="text-xs font-bold text-white">{node.name}</div>
                        <div className="text-[10px] text-slate-400">
                            {node.rackId ? `Rack: ${node.rackId}` : 'Standalone Node'} |{' '}
                            {isGpu ? 'GPU + CPU Compute' : 'CPU Compute'}
                        </div>
                    </div>
                    <span className="text-[11px] font-mono font-semibold text-sky-300">
                        {cpuPct}% Load
                    </span>
                </div>

                {/* Resource Breakdown */}
                <div className="grid grid-cols-2 gap-2 text-[11px] font-mono bg-slate-950/70 rounded-lg p-2 mb-2">
                    <div>
                        <span className="text-slate-400 block font-sans text-[10px]">CPU Cores</span>
                        <span className="text-slate-100">
                            {usedCpu} / {node.totalCpu} C
                        </span>
                    </div>
                    <div>
                        <span className="text-slate-400 block font-sans text-[10px]">Memory</span>
                        <span className="text-slate-100">
                            {usedRam} / {node.totalRam} GB
                        </span>
                    </div>
                </div>

                {/* Node Background Agent Status */}
                <div className="flex items-center justify-between text-[11px] bg-slate-950/60 border border-slate-800/80 rounded-md px-2 py-1 mb-2">
                    <span className="text-slate-400">Node Agent:</span>
                    <span className={`inline-flex items-center gap-1.5 font-medium ${agentStatus.text}`}>
                        <span className={`w-1.5 h-1.5 rounded-full ${agentStatus.dot} animate-pulse`} />
                        {agentStatus.label}
                    </span>
                </div>

                {/* Active Tasks Detail */}
                <div className="space-y-1">
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                        Running Tasks at t={currentTick} ({activeTasks.length})
                    </div>
                    {activeTasks.length === 0 ? (
                        <div className="text-[11px] text-slate-500">No active tasks on this node.</div>
                    ) : (
                        activeTasks.map(({ allocation, task, remainingTicks }) => (
                            <div
                                key={allocation.taskId}
                                className="flex items-center justify-between text-[11px] bg-slate-800/70 rounded px-2 py-1"
                            >
                                <div className="truncate pr-1">
                                    <span className="font-mono font-semibold text-white">
                                        {allocation.taskId}
                                    </span>{' '}
                                    <span className="text-slate-300">{task.name}</span>
                                </div>
                                <div className="flex items-center gap-1.5 shrink-0 font-mono text-[10px]">
                                    <span
                                        className={
                                            allocation.isLocal ? 'text-emerald-300' : 'text-amber-300'
                                        }
                                    >
                                        {allocation.isLocal ? 'LOCAL' : 'REMOTE'}
                                    </span>
                                    <span className="text-slate-400">{remainingTicks}t left</span>
                                </div>
                            </div>
                        ))
                    )}
                </div>
            </div>
        </div>
    );
}
