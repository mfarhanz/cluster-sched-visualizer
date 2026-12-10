import {
    useCallback,
    useLayoutEffect,
    useMemo,
    useRef,
    useState,
} from 'react';
import type { ClusterNode, Task } from '../types/scheduler';
import type { SharedViewProps } from './DetailedAnalyticsView';
import { TopologyControlsBar } from './TopologyControlsBar';
import {
    TopologyNodeCard,
    type ActiveNodeTask,
} from './TopologyNodeCard';
import { TopologyRack } from './TopologyRack';

interface Point {
    x: number;
    y: number;
}

interface TopologyLayoutCoords {
    headOut?: Point;
    clusterSwitchIn?: Point;
    clusterSwitchOut?: Point;
    rackTargets: Record<string, Point>;
    rackSwitchOut: Record<string, Point>;
    standaloneTargets: Record<string, Point>;
    nodePorts: Record<string, Point>;
    nodeCenters: Record<string, Point>;
}

interface TransitToken {
    id: string;
    task: Task;
    isRacked: boolean;
    pathData: string;
}

function getPriorityStyle(priority: number): string {
    if (priority >= 8) {
        return 'bg-amber-500/15 border-amber-400/55 text-amber-200';
    }
    if (priority >= 5) {
        return 'bg-sky-500/15 border-sky-400/50 text-sky-200';
    }
    return 'bg-slate-800/90 border-slate-600/70 text-slate-200';
}

function partitionClusterNodes(nodes: ClusterNode[]) {
    const rackedById = new Map<string, ClusterNode[]>();
    const unracked: ClusterNode[] = [];

    for (const node of nodes) {
        if (node.rackId) {
            const list = rackedById.get(node.rackId) ?? [];
            list.push(node);
            rackedById.set(node.rackId, list);
        } else {
            unracked.push(node);
        }
    }

    let totalRackedCount = 0;
    rackedById.forEach((arr) => {
        totalRackedCount += arr.length;
    });

    if (nodes.length <= 2 || totalRackedCount < 3) {
        return {
            racks: [] as Array<{ rackId: string; nodes: ClusterNode[] }>,
            standaloneNodes: [...nodes],
        };
    }

    return {
        racks: Array.from(rackedById.entries()).map(([rackId, rNodes]) => ({
            rackId,
            nodes: rNodes,
        })),
        standaloneNodes: unracked,
    };
}

export function TopologyVisualizerView(props: SharedViewProps) {
    const {
        activeStrategy,
        nodes,
        tasks,
        result,
        currentTick,
        makespan,
        playbackSpeed = 1,
    } = props;

    const canvasRef = useRef<HTMLDivElement | null>(null);
    const headOutPortRef = useRef<HTMLSpanElement | null>(null);
    const clusterSwitchInPortRef = useRef<HTMLSpanElement | null>(null);
    const clusterSwitchOutPortRef = useRef<HTMLSpanElement | null>(null);
    const rackElRefs = useRef<Record<string, HTMLDivElement | null>>({});
    const standaloneElRefs = useRef<Record<string, HTMLDivElement | null>>({});

    const [coords, setCoords] = useState<TopologyLayoutCoords>({
        rackTargets: {},
        rackSwitchOut: {},
        standaloneTargets: {},
        nodePorts: {},
        nodeCenters: {},
    });

    const [hoveredHead, setHoveredHead] = useState(false);
    const [hoveredClusterSwitch, setHoveredClusterSwitch] = useState(false);
    const [hoveredPendingTaskId, setHoveredPendingTaskId] = useState<string | null>(null);
    const [tickHistory, setTickHistory] = useState({
        current: currentTick,
        prev: currentTick,
    });

    if (tickHistory.current !== currentTick) {
        setTickHistory({
            current: currentTick,
            prev: tickHistory.current,
        });
    }

    const isReversing = currentTick < tickHistory.prev;
    const transitSourceTick = isReversing ? tickHistory.prev : currentTick;
    const isAdjacentStep = Math.abs(currentTick - tickHistory.prev) === 1;
    const shouldAnimateTransit = !isReversing || isAdjacentStep;

    // Partition nodes into Racks (only when > 2 total nodes and >= 3 racked nodes) vs Standalone Nodes
    const { racks, standaloneNodes } = partitionClusterNodes(nodes);

    const nodeMap = useMemo(() => {
        const map = new Map<string, ClusterNode>();
        for (const n of nodes) map.set(n.id, n);
        return map;
    }, [nodes]);

    // Derive simulation snapshot at currentTick
    const {
        pendingTasks,
        activeTasksByNode,
        dispatchedThisTick,
        transitDispatches,
        arrivedThisTick,
        completedCount,
        receivingNodeIds,
        receivingRackIds,
        localitySourceNodeIds,
        activeGangNodeIds,
        remoteTransfers,
        intraRackTrafficRacks,
        schedulerStatusNote,
    } = useMemo(() => {
        const allocByTask = new Map(
            result.allocations.map((a) => [a.taskId, a])
        );

        const pending: Task[] = [];
        const byNode = new Map<string, ActiveNodeTask[]>();
        for (const n of nodes) byNode.set(n.id, []);

        const dispatched: Array<{ task: Task; nodeId: string; isLocal: boolean }> = [];
        const transitList: Array<{ task: Task; nodeId: string; isLocal: boolean }> = [];

        const arrived: Task[] = [];
        let completed = 0;

        const receivingNodes = new Set<string>();
        const receivingRacks = new Set<string>();
        const localitySources = new Set<string>();
        const gangNodes = new Set<string>();
        const transfers: Array<{
            id: string;
            fromNodeId: string;
            toNodeId: string;
            crossRack: boolean;
        }> = [];
        const intraRacks = new Set<string>();

        for (const task of tasks) {
            if (task.arrivalTime === currentTick) {
                arrived.push(task);
            }

            const alloc = allocByTask.get(task.id);

            if (!alloc) {
                if (task.arrivalTime <= currentTick) {
                    pending.push(task);
                }
                continue;
            }

            if (shouldAnimateTransit && alloc.startTime === transitSourceTick) {
                transitList.push({
                    task,
                    nodeId: alloc.nodeId,
                    isLocal: alloc.isLocal,
                });
            }

            if (alloc.endTime <= currentTick) {
                completed++;
                continue;
            }

            if (alloc.startTime > currentTick) {
                if (task.arrivalTime <= currentTick) {
                    pending.push(task);
                }
                continue;
            }

            // Currently running on alloc.nodeId at currentTick
            const list = byNode.get(alloc.nodeId) ?? [];
            list.push({
                allocation: alloc,
                task,
                remainingTicks: Math.max(1, alloc.endTime - currentTick),
            });
            byNode.set(alloc.nodeId, list);

            if (alloc.gangId) {
                gangNodes.add(alloc.nodeId);
            }

            if (alloc.startTime === currentTick) {
                dispatched.push({
                    task,
                    nodeId: alloc.nodeId,
                    isLocal: alloc.isLocal,
                });
                receivingNodes.add(alloc.nodeId);
                const targetNode = nodeMap.get(alloc.nodeId);
                if (targetNode?.rackId) {
                    receivingRacks.add(targetNode.rackId);
                }
            }

            // Check if running remotely (needs data fetch across switch from preferredNodeId)
            if (!alloc.isLocal && task.preferredNodeId && task.preferredNodeId !== alloc.nodeId) {
                localitySources.add(task.preferredNodeId);
                const srcNode = nodeMap.get(task.preferredNodeId);
                const dstNode = nodeMap.get(alloc.nodeId);
                const sameRack =
                    Boolean(srcNode?.rackId) && srcNode?.rackId === dstNode?.rackId;

                if (sameRack && srcNode?.rackId) {
                    intraRacks.add(srcNode.rackId);
                }

                transfers.push({
                    id: `${task.id}-xfer`,
                    fromNodeId: task.preferredNodeId,
                    toNodeId: alloc.nodeId,
                    crossRack: !sameRack,
                });
            }
        }

        // Check decision logs at currentTick for blocked gangs or delay holds
        const tickLogs = result.logs.filter((l) => l.tick === currentTick);
        const gangBlocked = tickLogs.find((l) => l.eventType === 'GANG_BLOCKED');
        const delayHeld = tickLogs.find((l) => l.eventType === 'DELAYED_LOCALITY');

        let statusNote: { text: string; tone: 'purple' | 'amber' | 'sky' | 'neutral' } = {
            text:
                dispatched.length > 0
                    ? `Dispatched ${dispatched.length} task${dispatched.length > 1 ? 's' : ''}`
                    : pending.length > 0
                        ? `Holding ${pending.length} queued`
                        : 'All queued tasks placed',
            tone: dispatched.length > 0 ? 'sky' : 'neutral',
        };

        if (gangBlocked) {
            statusNote = { text: 'Gang barrier: waiting for all members', tone: 'purple' };
        } else if (delayHeld) {
            statusNote = { text: 'Delay hold: waiting for local node', tone: 'amber' };
        }

        return {
            pendingTasks: pending,
            activeTasksByNode: byNode,
            dispatchedThisTick: dispatched,
            transitDispatches: transitList,
            arrivedThisTick: arrived,
            completedCount: completed,
            receivingNodeIds: receivingNodes,
            receivingRackIds: receivingRacks,
            localitySourceNodeIds: localitySources,
            activeGangNodeIds: gangNodes,
            remoteTransfers: transfers,
            intraRackTrafficRacks: intraRacks,
            schedulerStatusNote: statusNote,
        };
    }, [result, tasks, nodes, nodeMap, currentTick, transitSourceTick, shouldAnimateTransit]);

    // Measure port positions relative to the topology canvas for crisp SVG paths & transit animations
    const measureTopologyPorts = useCallback(() => {
        const container = canvasRef.current;
        if (!container) return;

        const cRect = container.getBoundingClientRect();
        const relPoint = (el: HTMLElement | null, anchor: 'center' | 'top'): Point | undefined => {
            if (!el) return undefined;
            const r = el.getBoundingClientRect();
            return {
                x: Math.round((r.left - cRect.left + r.width / 2) * 10) / 10,
                y:
                    Math.round(
                        (anchor === 'top' ? r.top - cRect.top : r.top - cRect.top + r.height / 2) * 10
                    ) / 10,
            };
        };

        const rackTargets: Record<string, Point> = {};
        const rackSwitchOut: Record<string, Point> = {};
        const nodePorts: Record<string, Point> = {};
        const nodeCenters: Record<string, Point> = {};

        container.querySelectorAll<HTMLElement>('[data-node-port]').forEach((el) => {
            const id = el.dataset.nodePort;
            const pt = relPoint(el, 'center');
            if (id && pt) nodePorts[id] = pt;
        });

        for (const [rackId, el] of Object.entries(rackElRefs.current)) {
            if (!el) continue;
            const inPortEl = el.querySelector<HTMLElement>('[data-rack-in]');
            const pt = relPoint(inPortEl ?? el, 'center');
            if (pt) rackTargets[rackId] = pt;

            const swEl = el.querySelector<HTMLElement>('[data-rack-switch]');
            if (swEl) {
                const swRect = swEl.getBoundingClientRect();
                rackSwitchOut[rackId] = {
                    x: Math.round((swRect.left - cRect.left + swRect.width / 2) * 10) / 10,
                    y: Math.round((swRect.bottom - cRect.top) * 10) / 10,
                };
            }

            const center = relPoint(el, 'center');
            if (center) {
                for (const n of nodes) {
                    if (n.rackId === rackId) nodeCenters[n.id] = center;
                }
            }
        }

        const standaloneTargets: Record<string, Point> = {};
        for (const [nodeId, el] of Object.entries(standaloneElRefs.current)) {
            if (!el) continue;
            const pt = nodePorts[nodeId] ?? relPoint(el, 'top');
            if (pt) standaloneTargets[nodeId] = pt;
            const center = relPoint(el, 'center');
            if (center) nodeCenters[nodeId] = center;
        }

        const next: TopologyLayoutCoords = {
            headOut: relPoint(headOutPortRef.current, 'center'),
            clusterSwitchIn: relPoint(clusterSwitchInPortRef.current, 'center'),
            clusterSwitchOut: relPoint(clusterSwitchOutPortRef.current, 'center'),
            rackTargets,
            rackSwitchOut,
            standaloneTargets,
            nodePorts,
            nodeCenters,
        };

        setCoords((prev) =>
            JSON.stringify(prev) === JSON.stringify(next) ? prev : next
        );
    }, [nodes]);

    useLayoutEffect(() => {
        measureTopologyPorts();
        const container = canvasRef.current;
        if (!container) return;

        const ro = new ResizeObserver(() => measureTopologyPorts());
        ro.observe(container);
        window.addEventListener('resize', measureTopologyPorts);

        return () => {
            ro.disconnect();
            window.removeEventListener('resize', measureTopologyPorts);
        };
    }, [measureTopologyPorts]);

    // Build exact wire + spine offset-path tokens for tasks dispatched on the active transition tick
    const transitTokens: TransitToken[] = useMemo(() => {
        if (!coords.headOut || !coords.clusterSwitchIn || !coords.clusterSwitchOut) {
            return [];
        }

        const tokens: TransitToken[] = [];
        for (let idx = 0; idx < transitDispatches.length; idx++) {
            const item = transitDispatches[idx];
            const node = nodeMap.get(item.nodeId);
            if (!node) continue;

            const spread = (idx - (transitDispatches.length - 1) / 2) * 5;
            const hOut = { x: coords.headOut.x + spread, y: coords.headOut.y };
            const csIn = { x: coords.clusterSwitchIn.x + spread * 0.35, y: coords.clusterSwitchIn.y };
            const csOut = { x: coords.clusterSwitchOut.x + spread * 0.35, y: coords.clusterSwitchOut.y };

            if (
                node.rackId &&
                coords.rackTargets[node.rackId] &&
                coords.rackSwitchOut[node.rackId] &&
                coords.nodePorts[node.id]
            ) {
                const rIn = coords.rackTargets[node.rackId];
                const rOut = coords.rackSwitchOut[node.rackId];
                const nPort = coords.nodePorts[node.id];
                const mid1Y = (csOut.y + rIn.y) / 2;

                // Exact multi-hop path: Head -> Cluster Switch -> Curve to Rack Switch -> Down Rack Spine -> Turn onto Server Port
                const pathData = [
                    `M ${hOut.x} ${hOut.y}`,
                    `L ${csIn.x} ${csIn.y}`,
                    `L ${csOut.x} ${csOut.y}`,
                    `C ${csOut.x} ${mid1Y}, ${rIn.x} ${mid1Y}, ${rIn.x} ${rIn.y}`,
                    `L ${rOut.x} ${rOut.y}`,
                    `L ${rOut.x} ${nPort.y}`,
                    `L ${nPort.x} ${nPort.y}`,
                ].join(' ');

                tokens.push({
                    id: `${item.task.id}-t${currentTick}-${isReversing ? 'rev' : 'fwd'}`,
                    task: item.task,
                    isRacked: true,
                    pathData,
                });
            } else {
                const targetPt = coords.nodePorts[node.id] ?? coords.standaloneTargets[node.id];
                if (!targetPt) continue;
                const midY = (csOut.y + targetPt.y) / 2;

                // Exact 2-hop path: Head -> Cluster Switch -> Curve directly onto Standalone Node Port
                const pathData = [
                    `M ${hOut.x} ${hOut.y}`,
                    `L ${csIn.x} ${csIn.y}`,
                    `L ${csOut.x} ${csOut.y}`,
                    `C ${csOut.x} ${midY}, ${targetPt.x} ${midY}, ${targetPt.x} ${targetPt.y}`,
                ].join(' ');

                tokens.push({
                    id: `${item.task.id}-t${currentTick}-${isReversing ? 'rev' : 'fwd'}`,
                    task: item.task,
                    isRacked: false,
                    pathData,
                });
            }
        }

        return tokens;
    }, [transitDispatches, coords, nodeMap, currentTick, isReversing]);

    // Build smooth cubic-bezier path helper
    const buildCurve = (a: Point, b: Point): string => {
        const midY = (a.y + b.y) / 2;
        return `M ${a.x} ${a.y} C ${a.x} ${midY}, ${b.x} ${midY}, ${b.x} ${b.y}`;
    };

    const hasClusterSwitchTraffic =
        dispatchedThisTick.length > 0 || remoteTransfers.some((t) => t.crossRack);

    const liveCpuPct = useMemo(() => {
        const totalCpu = nodes.reduce((s, n) => s + n.totalCpu, 0);
        if (totalCpu === 0) return 0;
        let used = 0;
        activeTasksByNode.forEach((list) => {
            for (const item of list) used += item.task.cpuRequired;
        });
        return Math.round((used / totalCpu) * 100);
    }, [nodes, activeTasksByNode]);

    // Proportional to App.tsx tick interval so transit always completes cleanly
    const transitDurationMs = Math.round(1800 / playbackSpeed);

    return (
        <div className="space-y-4">
            {/* GPU-Composited Keyframes for Multi-Hop Switch Shrink/Fade/Regrow Along Exact Wire Paths */}
            <style>{`
        @keyframes task-hop-standalone {
          0% {
            offset-distance: 0%;
            opacity: 0;
            transform: scale(0.75);
          }
          8% {
            offset-distance: 6%;
            opacity: 1;
            transform: scale(1);
          }
          35% {
            offset-distance: 33%;
            opacity: 0.14;
            transform: scale(0.36);
          }
          45% {
            offset-distance: 41%;
            opacity: 1;
            transform: scale(0.95);
          }
          90% {
            offset-distance: 96%;
            opacity: 1;
            transform: scale(0.9);
          }
          100% {
            offset-distance: 100%;
            opacity: 0;
            transform: scale(0.32);
          }
        }
        @keyframes task-hop-racked {
          0% {
            offset-distance: 0%;
            opacity: 0;
            transform: scale(0.75);
          }
          7% {
            offset-distance: 5%;
            opacity: 1;
            transform: scale(1);
          }
          23% {
            offset-distance: 21%;
            opacity: 0.14;
            transform: scale(0.36);
          }
          31% {
            offset-distance: 27%;
            opacity: 1;
            transform: scale(0.95);
          }
          54% {
            offset-distance: 56%;
            opacity: 0.14;
            transform: scale(0.36);
          }
          62% {
            offset-distance: 63%;
            opacity: 1;
            transform: scale(0.95);
          }
          92% {
            offset-distance: 97%;
            opacity: 1;
            transform: scale(0.9);
          }
          100% {
            offset-distance: 100%;
            opacity: 0;
            transform: scale(0.32);
          }
        }
      `}</style>

            {/* Top Controls Bar */}
            <TopologyControlsBar {...props} />

            {/* Main Network Topology Canvas */}
            <div
                ref={canvasRef}
                className="relative rounded-2xl border border-slate-800 bg-slate-950/90 px-4 sm:px-8 py-6 overflow-visible"
            >
                {/* Background SVG Layer: Passive & Active Network Wires */}
                <svg
                    className="pointer-events-none absolute inset-0 w-full h-full overflow-visible z-0"
                    aria-hidden="true"
                >
                    {/* Head Node -> Cluster Switch Link */}
                    {coords.headOut && coords.clusterSwitchIn && (
                        <line
                            x1={coords.headOut.x}
                            y1={coords.headOut.y}
                            x2={coords.clusterSwitchIn.x}
                            y2={coords.clusterSwitchIn.y}
                            stroke={hasClusterSwitchTraffic ? '#38bdf8' : '#334155'}
                            strokeWidth={hasClusterSwitchTraffic ? 2.5 : 1.75}
                            strokeOpacity={hasClusterSwitchTraffic ? 0.9 : 0.7}
                        />
                    )}

                    {/* Cluster Switch -> Each Rack Switch */}
                    {coords.clusterSwitchOut &&
                        racks.map((r) => {
                            const target = coords.rackTargets[r.rackId];
                            if (!target) return null;
                            const isActive =
                                receivingRackIds.has(r.rackId) ||
                                remoteTransfers.some((t) => {
                                    const s = nodeMap.get(t.fromNodeId);
                                    const d = nodeMap.get(t.toNodeId);
                                    return (
                                        t.crossRack &&
                                        (s?.rackId === r.rackId || d?.rackId === r.rackId)
                                    );
                                });

                            return (
                                <path
                                    key={`wire-rack-${r.rackId}`}
                                    d={buildCurve(coords.clusterSwitchOut!, target)}
                                    fill="none"
                                    stroke={isActive ? '#38bdf8' : '#334155'}
                                    strokeWidth={isActive ? 2.5 : 1.6}
                                    strokeOpacity={isActive ? 0.92 : 0.65}
                                    className="transition-colors duration-300"
                                />
                            );
                        })}

                    {/* Cluster Switch -> Each Standalone Node */}
                    {coords.clusterSwitchOut &&
                        standaloneNodes.map((n) => {
                            const target = coords.standaloneTargets[n.id];
                            if (!target) return null;
                            const isActive =
                                receivingNodeIds.has(n.id) ||
                                remoteTransfers.some(
                                    (t) => t.fromNodeId === n.id || t.toNodeId === n.id
                                );

                            return (
                                <path
                                    key={`wire-node-${n.id}`}
                                    d={buildCurve(coords.clusterSwitchOut!, target)}
                                    fill="none"
                                    stroke={isActive ? '#38bdf8' : '#334155'}
                                    strokeWidth={isActive ? 2.5 : 1.6}
                                    strokeOpacity={isActive ? 0.92 : 0.65}
                                    className="transition-colors duration-300"
                                />
                            );
                        })}

                    {/* Remote Data-Fetch Pulses (when task runs away from preferredNodeId) */}
                    {remoteTransfers.map((xfer) => {
                        const p1 = coords.nodeCenters[xfer.fromNodeId];
                        const p2 = coords.nodeCenters[xfer.toNodeId];
                        if (!p1 || !p2) return null;
                        const archY = Math.min(p1.y, p2.y) - (xfer.crossRack ? 52 : 24);
                        const midX = (p1.x + p2.x) / 2;
                        return (
                            <path
                                key={xfer.id}
                                d={`M ${p1.x} ${p1.y} Q ${midX} ${archY} ${p2.x} ${p2.y}`}
                                fill="none"
                                stroke="#fbbf24"
                                strokeWidth={2}
                                strokeDasharray="5 5"
                                strokeOpacity={0.75}
                            />
                        );
                    })}
                </svg>

                {/* GPU-Composited Animated Transit Tokens Riding Exact Wire & Spine Paths */}
                <div
                    className="pointer-events-none absolute inset-0 overflow-visible z-30"
                    aria-hidden="true"
                >
                    {transitTokens.map((tok) => {
                        const isGpuTask = tok.task.taskType === 'gpu';
                        const keyframeName = tok.isRacked
                            ? 'task-hop-racked'
                            : 'task-hop-standalone';

                        return (
                            <div
                                key={tok.id}
                                style={{
                                    offsetPath: `path("${tok.pathData}")`,
                                    offsetRotate: '0deg',
                                    animation: `${keyframeName} ${transitDurationMs}ms linear ${
                                        isReversing ? 'reverse' : 'normal'
                                    } forwards`,
                                    willChange: 'offset-distance, transform, opacity',
                                }}
                                className={`absolute top-0 left-0 px-2 py-0.5 text-[10px] font-mono font-bold shadow-lg border ${
                                    isGpuTask
                                        ? 'rounded bg-violet-500 text-white border-violet-200'
                                        : 'rounded-full bg-sky-500 text-slate-950 border-sky-200'
                                }`}
                            >
                                {tok.task.id}
                            </div>
                        );
                    })}
                </div>

                {/* TIER 1: Control Plane (Head Node) + Pending Queue Stack */}
                <div className="relative z-20 flex flex-col lg:flex-row items-center justify-center gap-5 mb-9">
                    {/* Head / Master Node */}
                    <div
                        onMouseEnter={() => setHoveredHead(true)}
                        onMouseLeave={() => setHoveredHead(false)}
                        className={`relative w-full max-w-sm rounded-2xl border bg-slate-900/95 px-4 py-3.5 transition-all duration-300 ${arrivedThisTick.length > 0 || dispatchedThisTick.length > 0
                            ? 'border-blue-400/80 shadow-[0_0_24px_rgba(59,130,246,0.28)]'
                            : 'border-slate-700 hover:border-slate-500'
                            }`}
                    >
                        <div className="flex items-center justify-between gap-2 mb-1.5">
                            <div className="flex items-center gap-2">
                                <span className="w-2.5 h-2.5 rounded-full bg-blue-400" />
                                <span className="text-xs font-bold uppercase tracking-wider text-blue-300">
                                    Head Node (Control Plane)
                                </span>
                            </div>
                            <span className="text-[11px] font-mono text-slate-400">
                                No Tasks Run Here
                            </span>
                        </div>

                        <div className="flex items-center justify-between gap-2 bg-slate-950/80 border border-slate-800 rounded-lg px-3 py-2">
                            <div>
                                <div className="text-[10px] uppercase tracking-wider text-slate-400">
                                    Active Cluster Scheduler
                                </div>
                                <div className="text-sm font-semibold text-white">
                                    {activeStrategy.name}
                                </div>
                            </div>
                            <span
                                className={`px-2 py-0.5 rounded text-[11px] font-medium ${schedulerStatusNote.tone === 'purple'
                                    ? 'bg-purple-950 text-purple-300 border border-purple-500/40'
                                    : schedulerStatusNote.tone === 'amber'
                                        ? 'bg-amber-950 text-amber-300 border border-amber-500/40'
                                        : schedulerStatusNote.tone === 'sky'
                                            ? 'bg-sky-950 text-sky-300 border border-sky-500/40'
                                            : 'bg-slate-800 text-slate-300'
                                    }`}
                            >
                                {schedulerStatusNote.text}
                            </span>
                        </div>

                        {/* Outbound Connector Port to Cluster Switch */}
                        <span
                            ref={headOutPortRef}
                            aria-hidden="true"
                            className={`absolute -bottom-2 left-1/2 -translate-x-1/2 w-3.5 h-3.5 rounded-full border-2 transition-colors ${hasClusterSwitchTraffic
                                ? 'bg-sky-400 border-sky-200 shadow-[0_0_8px_rgba(56,189,248,0.85)]'
                                : 'bg-slate-900 border-slate-500'
                                }`}
                        />

                        {/* Head Node Hover Overlay */}
                        <div
                            className={`pointer-events-none absolute left-1/2 -translate-x-1/2 top-[calc(100%+10px)] w-72 rounded-xl bg-slate-900/98 border border-slate-600 p-3 shadow-2xl z-40 transition-all duration-150 ${hoveredHead
                                ? 'opacity-100 translate-y-0'
                                : 'opacity-0 -translate-y-1 invisible'
                                }`}
                        >
                            <div className="text-xs font-bold text-white mb-1">
                                {activeStrategy.name}
                            </div>
                            <p className="text-[11px] text-slate-300 leading-relaxed">
                                {activeStrategy.description}
                            </p>
                        </div>
                    </div>

                    {/* Pending Queue Visual Stack (Compact Tracker Beside Head Node) */}
                    <div
                        className={`w-full max-w-md rounded-2xl border bg-slate-900/80 px-3.5 py-2.5 transition-all duration-300 ${arrivedThisTick.length > 0
                            ? 'border-amber-400/60 shadow-[0_0_18px_rgba(251,191,36,0.18)]'
                            : 'border-slate-800'
                            }`}
                    >
                        <div className="flex items-center justify-between text-[11px] mb-2">
                            <span className="font-semibold uppercase tracking-wider text-slate-300">
                                Pending Queue ({pendingTasks.length})
                            </span>
                            {arrivedThisTick.length > 0 && (
                                <span className="text-amber-300 font-medium">
                                    +{arrivedThisTick.length} arrived at t={currentTick}
                                </span>
                            )}
                        </div>

                        {pendingTasks.length === 0 ? (
                            <div className="py-2 text-xs text-slate-500 italic">
                                Queue empty at t={currentTick}
                            </div>
                        ) : (
                            <div className="flex flex-wrap gap-1.5">
                                {pendingTasks.map((t) => {
                                    const isGpu = t.taskType === 'gpu';
                                    const isShort = t.duration <= 2;
                                    const isLong = t.duration >= 5;
                                    const isHovered = hoveredPendingTaskId === t.id;

                                    return (
                                        <div
                                            key={t.id}
                                            onMouseEnter={() => setHoveredPendingTaskId(t.id)}
                                            onMouseLeave={() => setHoveredPendingTaskId(null)}
                                            className={`relative inline-flex items-center gap-1.5 px-2.5 py-1 border text-[11px] font-mono cursor-default transition-transform duration-150 hover:scale-105 ${isGpu ? 'rounded-md' : 'rounded-full'
                                                } ${getPriorityStyle(t.priority)}`}
                                        >
                                            <span className="font-bold">{t.id}</span>
                                            <span className="text-[10px] opacity-85">
                                                {t.cpuRequired}C/{t.duration}t
                                            </span>

                                            {/* Symbolic Trinkets (Zero Text Clutter) */}
                                            <span className="inline-flex items-center gap-1 pl-0.5">
                                                {isGpu && (
                                                    <span
                                                        className="w-2 h-2 rotate-45 bg-violet-400 inline-block"
                                                        title="GPU Task"
                                                    />
                                                )}
                                                {t.gangId && (
                                                    <span
                                                        className="w-2 h-2 rounded-full bg-purple-400 inline-block"
                                                        title={`Gang: ${t.gangId}`}
                                                    />
                                                )}
                                                {t.preferredNodeId && (
                                                    <span
                                                        className="w-2 h-2 rounded-full bg-emerald-400 inline-block"
                                                        title={`Prefers: ${t.preferredNodeId}`}
                                                    />
                                                )}
                                                {(isShort || isLong) && (
                                                    <span
                                                        className={`w-1.5 h-1.5 rounded-full inline-block ${isShort ? 'bg-cyan-300' : 'bg-rose-400'
                                                            }`}
                                                    />
                                                )}
                                            </span>

                                            {/* Task Hover Card */}
                                            {isHovered && (
                                                <div className="pointer-events-none absolute left-1/2 -translate-x-1/2 bottom-[calc(100%+8px)] w-52 rounded-lg bg-slate-900/98 border border-slate-600 p-2.5 text-left shadow-xl z-50 font-sans">
                                                    <div className="text-xs font-bold text-white">
                                                        {t.id}: {t.name}
                                                    </div>
                                                    <div className="text-[11px] text-slate-300 mt-1 space-y-0.5 font-mono">
                                                        <div>
                                                            Req: {t.cpuRequired}C / {t.ramRequired}GB ({isGpu ? 'GPU' : 'CPU'})
                                                        </div>
                                                        <div>
                                                            Arrival: t={t.arrivalTime} | Dur: {t.duration}t | Prio: {t.priority}
                                                        </div>
                                                        {t.gangId && (
                                                            <div className="text-purple-300">Gang: {t.gangId}</div>
                                                        )}
                                                        {t.preferredNodeId && (
                                                            <div className="text-emerald-300">
                                                                Local Target: {t.preferredNodeId}
                                                            </div>
                                                        )}
                                                    </div>
                                                </div>
                                            )}
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                    </div>
                </div>

                {/* TIER 2: Cluster Core / Spine Switch */}
                <div className="relative z-20 flex justify-center mb-11">
                    <div
                        onMouseEnter={() => setHoveredClusterSwitch(true)}
                        onMouseLeave={() => setHoveredClusterSwitch(false)}
                        className={`relative rounded-xl border px-5 py-2 text-center transition-all duration-200 cursor-default ${hasClusterSwitchTraffic
                            ? 'bg-sky-950/75 border-sky-400/80 shadow-[0_0_20px_rgba(56,189,248,0.32)]'
                            : 'bg-slate-900/95 border-slate-700 hover:border-slate-500'
                            }`}
                    >
                        {/* Inbound Port from Head Node */}
                        <span
                            ref={clusterSwitchInPortRef}
                            aria-hidden="true"
                            className={`absolute -top-2 left-1/2 -translate-x-1/2 w-3 h-3 rounded-full border-2 ${hasClusterSwitchTraffic
                                ? 'bg-sky-400 border-sky-200'
                                : 'bg-slate-900 border-slate-500'
                                }`}
                        />

                        <div className="flex items-center gap-2.5">
                            <span
                                className={`w-2 h-2 rounded-full ${hasClusterSwitchTraffic ? 'bg-sky-400 animate-ping' : 'bg-slate-500'
                                    }`}
                            />
                            <span className="text-xs font-bold tracking-wide text-slate-100">
                                Cluster Switch
                            </span>
                            <span className="text-[10px] font-mono text-slate-400">
                                ({racks.length > 0 ? `${racks.length} Rack${racks.length > 1 ? 's' : ''}` : 'Direct'})
                            </span>
                        </div>

                        {/* Outbound Port to Racks & Standalone Nodes */}
                        <span
                            ref={clusterSwitchOutPortRef}
                            aria-hidden="true"
                            className={`absolute -bottom-2 left-1/2 -translate-x-1/2 w-3 h-3 rounded-full border-2 ${hasClusterSwitchTraffic
                                ? 'bg-sky-400 border-sky-200'
                                : 'bg-slate-900 border-slate-500'
                                }`}
                        />

                        {/* Cluster Switch Hover Overlay */}
                        <div
                            className={`pointer-events-none absolute left-1/2 -translate-x-1/2 bottom-[calc(100%+10px)] w-64 rounded-xl bg-slate-900/98 border border-slate-600 p-2.5 text-left shadow-xl z-40 transition-all duration-150 ${hoveredClusterSwitch
                                ? 'opacity-100 translate-y-0'
                                : 'opacity-0 translate-y-1 invisible'
                                }`}
                        >
                            <div className="text-xs font-bold text-white mb-1">
                                Cluster Spine Switch
                            </div>
                            <p className="text-[11px] text-slate-300 leading-relaxed">
                                Connects the Control Plane to all racks and standalone nodes.
                                Cross-rack transfers traverse Rack Switch -&gt; Cluster Switch -&gt; Rack Switch (3 hops).
                            </p>
                        </div>
                    </div>
                </div>

                {/* TIER 3: Racks & Standalone Worker Nodes */}
                <div className="relative z-10 space-y-6">
                    {racks.length > 0 && (
                        <div
                            className={`grid gap-5 ${racks.length === 1
                                ? 'grid-cols-1 max-w-xl mx-auto'
                                : racks.length === 2
                                    ? 'grid-cols-1 lg:grid-cols-2'
                                    : 'grid-cols-1 lg:grid-cols-3'
                                }`}
                        >
                            {racks.map((rack, idx) => (
                                <div
                                    key={rack.rackId}
                                    ref={(el) => {
                                        rackElRefs.current[rack.rackId] = el;
                                    }}
                                >
                                    <TopologyRack
                                        rackId={rack.rackId}
                                        rackIndex={idx}
                                        nodes={rack.nodes}
                                        activeTasksByNode={activeTasksByNode}
                                        currentTick={currentTick}
                                        receivingNodeIds={receivingNodeIds}
                                        localitySourceNodeIds={localitySourceNodeIds}
                                        activeGangNodeIds={activeGangNodeIds}
                                        hasIntraRackTraffic={intraRackTrafficRacks.has(rack.rackId)}
                                    />
                                </div>
                            ))}
                        </div>
                    )}

                    {standaloneNodes.length > 0 && (
                        <div
                            className={`grid gap-4 ${standaloneNodes.length === 1
                                ? 'grid-cols-1 max-w-xs mx-auto'
                                : standaloneNodes.length === 2
                                    ? 'grid-cols-1 sm:grid-cols-2 max-w-2xl mx-auto'
                                    : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4'
                                }`}
                        >
                            {standaloneNodes.map((node) => (
                                <div
                                    key={node.id}
                                    ref={(el) => {
                                        standaloneElRefs.current[node.id] = el;
                                    }}
                                >
                                    <TopologyNodeCard
                                        node={node}
                                        activeTasks={activeTasksByNode.get(node.id) ?? []}
                                        currentTick={currentTick}
                                        portSide="top"
                                        isReceivingTask={receivingNodeIds.has(node.id)}
                                        isLocalitySource={localitySourceNodeIds.has(node.id)}
                                        isGangActive={activeGangNodeIds.has(node.id)}
                                    />
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            </div>

            {/* Compact Legend & Live Glanceable Strip */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-900/80 px-4 py-2.5 text-xs">
                {/* Symbolic Trinket Legend */}
                <div className="flex flex-wrap items-center gap-3.5 text-slate-300">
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
                        Local Node Affinity
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                        <span className="w-4 border-t-2 border-dashed border-amber-400 inline-block" />
                        Remote Data Fetch
                    </span>
                </div>

                {/* Live Telemetry Counters */}
                <div className="flex flex-wrap items-center gap-4 font-mono text-slate-200">
                    <span>
                        CPU Load: <strong className="text-sky-300">{liveCpuPct}%</strong>
                    </span>
                    <span>
                        Done:{' '}
                        <strong className="text-emerald-300">
                            {completedCount}/{tasks.length}
                        </strong>
                    </span>
                    <span>
                        Locality:{' '}
                        <strong className="text-amber-300">
                            {result.metrics.localityHitRate}%
                        </strong>
                    </span>
                    <span>
                        Makespan: <strong className="text-white">{makespan}t</strong>
                    </span>
                </div>
            </div>
        </div>
    );
}
