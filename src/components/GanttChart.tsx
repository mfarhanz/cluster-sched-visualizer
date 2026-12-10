import { useMemo } from 'react';
import type { Allocation, ClusterNode, Task } from '../types/scheduler';
import { InfoHint } from './InfoTooltip';

interface GanttChartProps {
  nodes: ClusterNode[];
  tasks: Task[];
  allocations: Allocation[];
  makespan: number;
  currentTick: number;
  onSelectTick: (tick: number) => void;
}

const TASK_COLORS = [
  'bg-blue-600/85 border-blue-400 text-blue-50',
  'bg-emerald-600/85 border-emerald-400 text-emerald-50',
  'bg-violet-600/85 border-violet-400 text-violet-50',
  'bg-amber-600/85 border-amber-400 text-amber-50',
  'bg-cyan-600/85 border-cyan-400 text-cyan-50',
  'bg-rose-600/85 border-rose-400 text-rose-50',
  'bg-indigo-600/85 border-indigo-400 text-indigo-50',
  'bg-teal-600/85 border-teal-400 text-teal-50',
];

function assignLanes(nodeAllocations: Allocation[]): Allocation[][] {
  const sorted = [...nodeAllocations].sort(
    (a, b) => a.startTime - b.startTime || a.endTime - b.endTime
  );
  const lanes: Allocation[][] = [];

  for (const alloc of sorted) {
    let placed = false;
    for (const lane of lanes) {
      const lastInLane = lane[lane.length - 1];
      if (lastInLane.endTime <= alloc.startTime) {
        lane.push(alloc);
        placed = true;
        break;
      }
    }
    if (!placed) {
      lanes.push([alloc]);
    }
  }

  return lanes.length > 0 ? lanes : [[]];
}

export function GanttChart({
  nodes,
  tasks,
  allocations,
  makespan,
  currentTick,
  onSelectTick,
}: GanttChartProps) {
  const safeMakespan = Math.max(makespan, 1);

  // Thin tick labels dynamically when makespan is long so numbers never overlap
  const rulerStep =
    safeMakespan > 45 ? 5 : safeMakespan > 24 ? 2 : 1;

  const taskMap = useMemo(() => {
    const map = new Map<string, Task>();
    tasks.forEach((t) => map.set(t.id, t));
    return map;
  }, [tasks]);

  const taskColorMap = useMemo(() => {
    const map = new Map<string, string>();
    tasks.forEach((t, idx) => {
      map.set(t.id, TASK_COLORS[idx % TASK_COLORS.length]);
    });
    return map;
  }, [tasks]);

  const ticks = useMemo(
    () => Array.from({ length: safeMakespan + 1 }, (_, i) => i),
    [safeMakespan]
  );

  const nodeLiveUsage = useMemo(() => {
    const usage = new Map<string, { cpu: number; ram: number }>();
    for (const node of nodes) {
      usage.set(node.id, { cpu: 0, ram: 0 });
    }
    for (const alloc of allocations) {
      if (alloc.startTime <= currentTick && currentTick < alloc.endTime) {
        const task = taskMap.get(alloc.taskId);
        const current = usage.get(alloc.nodeId);
        if (task && current) {
          current.cpu += task.cpuRequired;
          current.ram += task.ramRequired;
        }
      }
    }
    return usage;
  }, [nodes, allocations, currentTick, taskMap]);

  const clampedTick = Math.max(0, Math.min(safeMakespan, currentTick));
  const playheadPct = (clampedTick / safeMakespan) * 100;

  return (
    <div className="rounded-2xl border border-slate-800/90 bg-slate-900/85 backdrop-blur-md p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-bold uppercase tracking-wider text-slate-200">
            Cluster Execution Timeline (Gantt View)
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Click any tick column on the ruler to inspect per-node CPU/RAM
            saturation at that instant.
          </p>
        </div>

        {/* Legend */}
        <div className="flex flex-wrap items-center gap-3.5 text-xs text-slate-300">
          <span className="flex items-center gap-1.5">
            <InfoHint id="gantt-local">
              <span className="px-2 py-0.5 rounded bg-emerald-950/80 border border-emerald-500/40 text-[11px] font-semibold text-emerald-300">
                LOCAL
              </span>
            </InfoHint>
            Preferred node hit
          </span>
          <span className="flex items-center gap-1.5">
            <InfoHint id="gantt-remote">
              <span className="px-2 py-0.5 rounded bg-amber-950/80 border border-amber-500/40 text-[11px] font-semibold text-amber-300">
                REMOTE
              </span>
            </InfoHint>
            Cross-node fetch
          </span>
          <span className="flex items-center gap-1.5">
            <InfoHint id="gantt-gang">
              <span className="px-2 py-0.5 rounded bg-purple-950/80 border border-purple-500/40 text-[11px] font-semibold text-purple-300">
                GANG
              </span>
            </InfoHint>
            Co-scheduled
          </span>
        </div>
      </div>

      {/* Timeline Grid */}
      <div className="overflow-x-auto pb-2">
        <div className="min-w-[740px]">
          {/* Tick Ruler Header */}
          <div className="flex items-center border-b border-slate-800 pb-2 mb-3">
            <div className="w-52 shrink-0 text-xs font-semibold uppercase tracking-wider text-slate-300 pr-3 flex items-center justify-between">
              <span>Cluster Node</span>
              <span className="font-mono text-amber-300">t={currentTick}</span>
            </div>
            <div className="flex-1 relative h-7 flex">
              {ticks.slice(0, safeMakespan).map((t) => {
                const showLabel = t % rulerStep === 0 || t === currentTick;
                return (
                  <button
                    key={t}
                    type="button"
                    onClick={() => onSelectTick(t)}
                    className={`flex-1 text-left pl-1 text-[11px] font-mono border-l transition-colors cursor-pointer ${
                      currentTick === t
                        ? 'border-amber-400 text-amber-300 font-bold bg-amber-500/20'
                        : 'border-slate-800/90 text-slate-400 hover:text-slate-100 hover:bg-slate-800/50'
                    }`}
                    title={`Inspect cluster state at Tick ${t}`}
                  >
                    {showLabel ? t : ''}
                  </button>
                );
              })}
              <button
                type="button"
                onClick={() => onSelectTick(safeMakespan)}
                className={`text-[11px] font-mono pl-1.5 cursor-pointer ${
                  currentTick === safeMakespan
                    ? 'text-amber-300 font-bold'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {safeMakespan}
              </button>
            </div>
          </div>

          {/* Node Rows */}
          <div className="space-y-2.5">
            {nodes.map((node) => {
              const nodeAllocs = allocations.filter(
                (a) => a.nodeId === node.id
              );
              const lanes = assignLanes(nodeAllocs);
              const live = nodeLiveUsage.get(node.id) ?? { cpu: 0, ram: 0 };
              const cpuPct = Math.round((live.cpu / node.totalCpu) * 100);
              const ramPct = Math.round((live.ram / node.totalRam) * 100);
              const isGpuNode = node.nodeType === 'gpu';

              return (
                <div
                  key={node.id}
                  className="flex items-stretch bg-slate-950/75 border border-slate-800/90 rounded-xl p-2.5"
                >
                  {/* Node Info & Live Resource Bars at currentTick */}
                  <div className="w-52 shrink-0 pr-3 flex flex-col justify-center border-r border-slate-800/90">
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="text-xs font-bold text-slate-100 truncate">
                        {node.name}
                      </span>
                      <div className="flex items-center gap-1 shrink-0">
                        {node.rackId && (
                          <span className="px-1.5 py-0.2 rounded bg-slate-800 border border-slate-700 text-[10px] font-mono text-slate-300">
                            {node.rackId.replace('rack-', 'R')}
                          </span>
                        )}
                        {isGpuNode && (
                          <span className="px-1.5 py-0.2 rounded bg-violet-950/90 border border-violet-500/40 text-[10px] font-mono text-violet-300">
                            GPU
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="text-[11px] font-mono text-slate-400 mb-2">
                      {node.totalCpu}C · {node.totalRam}GB
                    </div>

                    {/* CPU & RAM Bars */}
                    <div className="space-y-1.5">
                      <div className="flex justify-between text-[11px] text-slate-300">
                        <span>CPU</span>
                        <span className="font-mono">
                          {live.cpu}/{node.totalCpu}C ({cpuPct}%)
                        </span>
                      </div>
                      <div className="w-full h-1.5 bg-slate-800 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-sky-500 transition-all duration-150"
                          style={{ width: `${Math.min(100, cpuPct)}%` }}
                        />
                      </div>

                      <div className="flex justify-between text-[11px] text-slate-300 pt-0.5">
                        <span>RAM</span>
                        <span className="font-mono">
                          {live.ram}/{node.totalRam}G ({ramPct}%)
                        </span>
                      </div>
                      <div className="w-full h-1.5 bg-slate-800 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-cyan-500 transition-all duration-150"
                          style={{ width: `${Math.min(100, ramPct)}%` }}
                        />
                      </div>
                    </div>
                  </div>

                  {/* Gantt Lanes */}
                  <div className="flex-1 pl-2.5 relative flex flex-col justify-center gap-1.5 min-h-[72px]">
                    {/* Vertical Gridlines */}
                    <div className="absolute inset-0 left-2.5 flex pointer-events-none">
                      {ticks.slice(0, safeMakespan).map((t) => (
                        <div
                          key={t}
                          className={`flex-1 border-l ${
                            currentTick === t
                              ? 'border-amber-400/60 bg-amber-400/5'
                              : 'border-slate-800/65'
                          }`}
                        />
                      ))}
                    </div>

                    {/* Active Playhead Needle */}
                    <div
                      aria-hidden="true"
                      style={{ left: `calc(0.625rem + (100% - 0.625rem) * ${playheadPct / 100})` }}
                      className="pointer-events-none absolute top-0 bottom-0 w-0.5 bg-amber-400/85 shadow-[0_0_8px_rgba(251,191,36,0.75)] z-20 transition-all duration-150"
                    />

                    {lanes.map((lane, laneIdx) => (
                      <div
                        key={laneIdx}
                        className="relative h-8 w-full flex items-center"
                      >
                        {lane.map((alloc) => {
                          const task = taskMap.get(alloc.taskId);
                          const leftPct =
                            (alloc.startTime / safeMakespan) * 100;
                          const widthPct =
                            ((alloc.endTime - alloc.startTime) / safeMakespan) *
                            100;
                          const colorClass =
                            taskColorMap.get(alloc.taskId) ?? TASK_COLORS[0];

                          const hasAffinity = Boolean(task?.preferredNodeId);

                          return (
                            <div
                              key={alloc.taskId}
                              style={{
                                left: `${leftPct}%`,
                                width: `${widthPct}%`,
                              }}
                              title={`${alloc.taskName} (${alloc.taskId}) | Node: ${node.name} | Time: t=${alloc.startTime}→${alloc.endTime} | Wait: ${alloc.waitTime}t | CPU: ${task?.cpuRequired}C, RAM: ${task?.ramRequired}GB`}
                              className={`absolute h-7 rounded-md border px-2 flex items-center justify-between gap-1 text-[11px] font-medium shadow-sm overflow-hidden transition-transform hover:scale-[1.01] hover:z-10 ${colorClass}`}
                            >
                              <span className="truncate font-semibold">
                                {alloc.taskName}
                                {task && (
                                  <span className="opacity-80 font-normal ml-1">
                                    ({task.cpuRequired}C)
                                  </span>
                                )}
                              </span>

                              <div className="flex items-center gap-1 shrink-0">
                                {alloc.gangId && (
                                  <span className="px-1 py-0.2 rounded bg-black/40 text-[10px] uppercase tracking-tight">
                                    Gang
                                  </span>
                                )}
                                {hasAffinity && (
                                  <span
                                    className={`px-1 py-0.2 rounded text-[10px] uppercase tracking-tight ${
                                      alloc.isLocal
                                        ? 'bg-emerald-950/85 text-emerald-200'
                                        : 'bg-amber-950/85 text-amber-200'
                                    }`}
                                  >
                                    {alloc.isLocal ? 'Local' : 'Remote'}
                                  </span>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
