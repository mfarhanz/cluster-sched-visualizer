import { useState } from 'react';
import type { ClusterNode } from '../types/scheduler';
import {
  TopologyNodeCard,
  type ActiveNodeTask,
} from './TopologyNodeCard';

interface TopologyRackProps {
  rackId: string;
  rackIndex: number;
  nodes: ClusterNode[];
  activeTasksByNode: Map<string, ActiveNodeTask[]>;
  currentTick: number;
  receivingNodeIds: Set<string>;
  localitySourceNodeIds: Set<string>;
  activeGangNodeIds: Set<string>;
  hasIntraRackTraffic?: boolean;
}

export function TopologyRack({
  rackId,
  rackIndex,
  nodes,
  activeTasksByNode,
  currentTick,
  receivingNodeIds,
  localitySourceNodeIds,
  activeGangNodeIds,
  hasIntraRackTraffic = false,
}: TopologyRackProps) {
  const [switchHovered, setSwitchHovered] = useState(false);

  const isRackReceiving = nodes.some((n) => receivingNodeIds.has(n.id));
  const isRackActive = isRackReceiving || hasIntraRackTraffic;

  const totalRackCpu = nodes.reduce((s, n) => s + n.totalCpu, 0);
  const usedRackCpu = nodes.reduce((s, n) => {
    const active = activeTasksByNode.get(n.id) ?? [];
    return s + active.reduce((acc, t) => acc + t.task.cpuRequired, 0);
  }, 0);

  // Pair nodes into rows of [leftNode, rightNode?] around the central spine
  const rows: Array<{ left: ClusterNode; right?: ClusterNode }> = [];
  for (let i = 0; i < nodes.length; i += 2) {
    rows.push({
      left: nodes[i],
      right: nodes[i + 1],
    });
  }

  return (
    <div
      className={`relative rounded-2xl border bg-slate-900/55 p-3.5 pt-4 transition-colors duration-300 ${
        isRackActive
          ? 'border-sky-500/45 bg-slate-900/75'
          : 'border-slate-800/90'
      }`}
    >
      {/* Top Inbound Connector Port (Cluster Switch -> Rack Switch) */}
      <span
        data-rack-in={rackId}
        aria-hidden="true"
        className={`absolute -top-2 left-1/2 -translate-x-1/2 w-3.5 h-3.5 rounded-full border-2 z-20 transition-colors duration-200 ${
          isRackReceiving
            ? 'bg-sky-400 border-sky-200 shadow-[0_0_10px_rgba(56,189,248,0.85)]'
            : 'bg-slate-950 border-slate-500'
        }`}
      />

      {/* Rack Header Label */}
      <div className="flex items-center justify-between text-[11px] mb-2.5 px-0.5">
        <span className="font-bold uppercase tracking-wider text-slate-300">
          Rack {rackIndex + 1}{' '}
          <span className="font-mono font-normal text-slate-500">({rackId})</span>
        </span>
        <span className="font-mono text-slate-400">
          {usedRackCpu}/{totalRackCpu}C
        </span>
      </div>

      {/* Top-of-Rack (ToR) Switch */}
      <div
        data-rack-switch={rackId}
        onMouseEnter={() => setSwitchHovered(true)}
        onMouseLeave={() => setSwitchHovered(false)}
        className={`relative mx-auto mb-3 max-w-[230px] rounded-lg border px-3 py-1.5 text-center transition-all duration-200 cursor-default ${
          isRackReceiving
            ? 'bg-sky-950/70 border-sky-400/70 shadow-[0_0_16px_rgba(56,189,248,0.35)]'
            : hasIntraRackTraffic
            ? 'bg-amber-950/50 border-amber-400/60 shadow-[0_0_14px_rgba(251,191,36,0.25)]'
            : 'bg-slate-950/90 border-slate-700/80 hover:border-slate-500'
        }`}
      >
        <div className="flex items-center justify-center gap-2">
          <span
            className={`w-2 h-2 rounded-full ${
              isRackReceiving
                ? 'bg-sky-400 animate-ping'
                : hasIntraRackTraffic
                ? 'bg-amber-400 animate-pulse'
                : 'bg-slate-600'
            }`}
          />
          <span className="text-[11px] font-semibold tracking-wide text-slate-200">
            Rack Switch {rackIndex + 1}
          </span>
        </div>

        {/* Bottom Outbound Port into Rack Spine */}
        <span
          aria-hidden="true"
          className={`absolute -bottom-1.5 left-1/2 -translate-x-1/2 w-2.5 h-2.5 rounded-full border transition-colors ${
            isRackActive
              ? 'bg-sky-400 border-sky-200'
              : 'bg-slate-900 border-slate-500'
          }`}
        />

        {/* Rack Switch Hover Tooltip */}
        <div
          className={`pointer-events-none absolute left-1/2 -translate-x-1/2 bottom-[calc(100%+8px)] w-56 rounded-lg bg-slate-900/98 border border-slate-600 p-2.5 text-left shadow-xl z-40 transition-all duration-150 ${
            switchHovered
              ? 'opacity-100 translate-y-0'
              : 'opacity-0 translate-y-1 invisible'
          }`}
        >
          <div className="text-[11px] font-bold text-white mb-0.5">
            Top-of-Rack Switch ({rackId})
          </div>
          <p className="text-[10px] text-slate-300 leading-relaxed">
            Routes tasks arriving from the Cluster Switch to nodes in this rack,
            and handles fast 1-hop intra-rack data transfers.
          </p>
        </div>
      </div>

      {/* Two-Column Nodes Flanking the Central Spine Bus */}
      <div className="relative space-y-3">
        {rows.map((row, rowIdx) => {
          const leftActive =
            receivingNodeIds.has(row.left.id) ||
            localitySourceNodeIds.has(row.left.id);
          const rightActive = row.right
            ? receivingNodeIds.has(row.right.id) ||
              localitySourceNodeIds.has(row.right.id)
            : false;
          const rowSpineActive = leftActive || rightActive || isRackActive;

          return (
            <div
              key={row.left.id}
              className="relative grid grid-cols-[1fr_28px_1fr] items-center"
            >
              {/* Left Column Node (Plugs Right into Spine) */}
              <div className="min-w-0">
                <TopologyNodeCard
                  node={row.left}
                  activeTasks={activeTasksByNode.get(row.left.id) ?? []}
                  currentTick={currentTick}
                  portSide="right"
                  isReceivingTask={receivingNodeIds.has(row.left.id)}
                  isLocalitySource={localitySourceNodeIds.has(row.left.id)}
                  isGangActive={activeGangNodeIds.has(row.left.id)}
                />
              </div>

              {/* Central Vertical Spine + Rounded Horizontal Branches */}
              <div className="relative h-full flex items-center justify-center">
                <svg
                  className="w-7 h-full overflow-visible"
                  viewBox="0 0 28 64"
                  preserveAspectRatio="none"
                  aria-hidden="true"
                >
                  {/* Vertical spine trunk */}
                  <line
                    x1="14"
                    y1={rowIdx === 0 ? -12 : -8}
                    x2="14"
                    y2={rowIdx === rows.length - 1 ? 32 : 72}
                    stroke={rowSpineActive ? '#38bdf8' : '#334155'}
                    strokeWidth={rowSpineActive ? 2.2 : 1.5}
                    strokeOpacity={rowSpineActive ? 0.85 : 0.65}
                  />
                  {/* Smooth curved branch to left node */}
                  <path
                    d="M 14 22 Q 14 32 2 32"
                    fill="none"
                    stroke={leftActive ? '#38bdf8' : '#334155'}
                    strokeWidth={leftActive ? 2.2 : 1.5}
                    strokeOpacity={leftActive ? 0.95 : 0.65}
                  />
                  {/* Smooth curved branch to right node (if present) */}
                  {row.right && (
                    <path
                      d="M 14 22 Q 14 32 26 32"
                      fill="none"
                      stroke={rightActive ? '#38bdf8' : '#334155'}
                      strokeWidth={rightActive ? 2.2 : 1.5}
                      strokeOpacity={rightActive ? 0.95 : 0.65}
                    />
                  )}
                </svg>
              </div>

              {/* Right Column Node (Plugs Left into Spine) */}
              <div className="min-w-0">
                {row.right ? (
                  <TopologyNodeCard
                    node={row.right}
                    activeTasks={activeTasksByNode.get(row.right.id) ?? []}
                    currentTick={currentTick}
                    portSide="left"
                    isReceivingTask={receivingNodeIds.has(row.right.id)}
                    isLocalitySource={localitySourceNodeIds.has(row.right.id)}
                    isGangActive={activeGangNodeIds.has(row.right.id)}
                  />
                ) : (
                  <div className="h-full rounded-xl border border-dashed border-slate-800/60 flex items-center justify-center py-4">
                    <span className="text-[10px] text-slate-600">Open Bay</span>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}