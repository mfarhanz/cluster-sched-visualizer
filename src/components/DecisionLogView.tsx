import { useMemo, useState } from 'react';
import type {
  ClusterNode,
  DecisionEventType,
  DecisionLog,
} from '../types/scheduler';

interface DecisionLogViewProps {
  logs: DecisionLog[];
  nodes: ClusterNode[];
  currentTick: number;
  onSelectTick: (tick: number) => void;
}

const EVENT_BADGE_STYLES: Record<DecisionEventType, string> = {
  ARRIVED: 'bg-slate-800 text-slate-200 border-slate-700',
  SCHEDULED: 'bg-emerald-950/80 text-emerald-300 border-emerald-500/40',
  DELAYED_LOCALITY: 'bg-amber-950/80 text-amber-300 border-amber-500/40',
  GANG_BLOCKED: 'bg-rose-950/80 text-rose-300 border-rose-500/40',
  COMPLETED: 'bg-sky-950/80 text-sky-300 border-sky-500/40',
};

export function DecisionLogView({
  logs,
  nodes,
  currentTick,
  onSelectTick,
}: DecisionLogViewProps) {
  const [eventFilter, setEventFilter] = useState<string>('ALL');
  const [nodeFilter, setNodeFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');

  const filteredLogs = useMemo(() => {
    return logs.filter((log) => {
      if (eventFilter !== 'ALL' && log.eventType !== eventFilter) {
        return false;
      }
      if (nodeFilter !== 'ALL' && log.nodeId !== nodeFilter) {
        return false;
      }
      if (searchQuery.trim() !== '') {
        const q = searchQuery.toLowerCase();
        const matchesMessage = log.message.toLowerCase().includes(q);
        const matchesTask = log.taskId?.toLowerCase().includes(q);
        if (!matchesMessage && !matchesTask) return false;
      }
      return true;
    });
  }, [logs, eventFilter, nodeFilter, searchQuery]);

  const eventCounts = useMemo(() => {
    const counts: Record<string, number> = { ALL: logs.length };
    for (const log of logs) {
      counts[log.eventType] = (counts[log.eventType] ?? 0) + 1;
    }
    return counts;
  }, [logs]);

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4">
      {/* Header & Filter Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-white">
            Decision Trace Log
          </h2>
          <p className="text-sm text-slate-300 mt-0.5">
            Showing {filteredLogs.length} of {logs.length} discrete simulation
            events. Click any row to jump timeline to that tick.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 text-sm">
          {/* Event Type Filter */}
          <select
            value={eventFilter}
            onChange={(e) => setEventFilter(e.target.value)}
            className="bg-slate-950 border border-slate-700 rounded-lg px-3 py-1.5 text-slate-100 focus:outline-none focus:border-blue-500"
          >
            <option value="ALL">All Events ({eventCounts.ALL ?? 0})</option>
            <option value="SCHEDULED">
              SCHEDULED ({eventCounts.SCHEDULED ?? 0})
            </option>
            <option value="DELAYED_LOCALITY">
              DELAYED_LOCALITY ({eventCounts.DELAYED_LOCALITY ?? 0})
            </option>
            <option value="GANG_BLOCKED">
              GANG_BLOCKED ({eventCounts.GANG_BLOCKED ?? 0})
            </option>
            <option value="ARRIVED">
              ARRIVED ({eventCounts.ARRIVED ?? 0})
            </option>
            <option value="COMPLETED">
              COMPLETED ({eventCounts.COMPLETED ?? 0})
            </option>
          </select>

          {/* Node Filter */}
          <select
            value={nodeFilter}
            onChange={(e) => setNodeFilter(e.target.value)}
            className="bg-slate-950 border border-slate-700 rounded-lg px-3 py-1.5 text-slate-100 focus:outline-none focus:border-blue-500"
          >
            <option value="ALL">All Nodes</option>
            {nodes.map((n) => (
              <option key={n.id} value={n.id}>
                {n.name}
              </option>
            ))}
          </select>

          {/* Task / Keyword Search */}
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filter by task ID or keyword..."
            className="bg-slate-950 border border-slate-700 rounded-lg px-3 py-1.5 text-slate-100 placeholder-slate-400 focus:outline-none focus:border-blue-500 w-56"
          />
        </div>
      </div>

      {/* Log Stream */}
      <div className="bg-slate-950 border border-slate-800/80 rounded-lg divide-y divide-slate-800/70 max-h-96 overflow-y-auto font-mono text-sm">
        {filteredLogs.length === 0 ? (
          <div className="p-6 text-center text-slate-400 font-sans">
            No trace events match the active filters.
          </div>
        ) : (
          filteredLogs.map((log, idx) => {
            const isCurrentTick = log.tick === currentTick;
            return (
              <button
                key={idx}
                type="button"
                onClick={() => onSelectTick(log.tick)}
                className={`w-full text-left px-3.5 py-2.5 flex items-center gap-3.5 transition-colors cursor-pointer ${
                  isCurrentTick
                    ? 'bg-amber-500/15 hover:bg-amber-500/20'
                    : 'hover:bg-slate-900/85'
                }`}
              >
                <span
                  className={`w-16 shrink-0 ${
                    isCurrentTick
                      ? 'text-amber-300 font-bold'
                      : 'text-slate-400'
                  }`}
                >
                  [t={log.tick}]
                </span>

                <span
                  className={`w-40 shrink-0 text-center px-2.5 py-0.5 rounded border text-xs font-semibold tracking-wide ${
                    EVENT_BADGE_STYLES[log.eventType]
                  }`}
                >
                  {log.eventType}
                </span>

                <span className="text-slate-100 flex-1 leading-snug">
                  {log.message}
                </span>
              </button>
            );
          })
        )}
      </div>
    </div>
  );
}
