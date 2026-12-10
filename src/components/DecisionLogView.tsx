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
  ARRIVED: 'bg-slate-800/90 text-slate-200 border-slate-700',
  SCHEDULED: 'bg-emerald-950/80 text-emerald-300 border-emerald-500/40',
  DELAYED_LOCALITY: 'bg-amber-950/80 text-amber-300 border-amber-500/40',
  GANG_BLOCKED: 'bg-rose-950/80 text-rose-300 border-rose-500/40',
  COMPLETED: 'bg-sky-950/80 text-sky-300 border-sky-500/40',
};

const EVENT_TYPES: DecisionEventType[] = [
  'SCHEDULED',
  'DELAYED_LOCALITY',
  'GANG_BLOCKED',
  'ARRIVED',
  'COMPLETED',
];

export function DecisionLogView({
  logs,
  nodes,
  currentTick,
  onSelectTick,
}: DecisionLogViewProps) {
  const [eventFilter, setEventFilter] = useState<string>('ALL');
  const [nodeFilter, setNodeFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [currentTickOnly, setCurrentTickOnly] = useState<boolean>(false);
  const [copiedLogs, setCopiedLogs] = useState<boolean>(false);

  const filteredLogs = useMemo(() => {
    return logs.filter((log) => {
      if (currentTickOnly && log.tick !== currentTick) {
        return false;
      }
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
  }, [logs, eventFilter, nodeFilter, searchQuery, currentTickOnly, currentTick]);

  const eventCounts = useMemo(() => {
    const counts: Record<string, number> = { ALL: logs.length };
    for (const log of logs) {
      counts[log.eventType] = (counts[log.eventType] ?? 0) + 1;
    }
    return counts;
  }, [logs]);

  const handleCopyLogs = async () => {
    const text = filteredLogs
      .map((l) => `[t=${l.tick}] [${l.eventType}] ${l.message}`)
      .join('\n');
    try {
      await navigator.clipboard.writeText(text);
      setCopiedLogs(true);
      window.setTimeout(() => setCopiedLogs(false), 2000);
    } catch {
      // Ignore clipboard restriction
    }
  };

  return (
    <div className="rounded-2xl border border-slate-800/90 bg-slate-900/85 backdrop-blur-md p-5 space-y-3.5">
      {/* Header & Filter Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-bold uppercase tracking-wider text-slate-200">
            Decision Trace Log
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Showing {filteredLogs.length} of {logs.length} discrete events. Click
            any row to jump playback to that tick.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          {/* Current Tick Filter Toggle */}
          <button
            type="button"
            onClick={() => setCurrentTickOnly((prev) => !prev)}
            className={`px-2.5 py-1.5 rounded-lg border font-mono font-semibold transition-colors cursor-pointer ${
              currentTickOnly
                ? 'bg-amber-500/20 border-amber-400/60 text-amber-300'
                : 'bg-slate-950/90 border-slate-700 text-slate-300 hover:text-white'
            }`}
          >
            {currentTickOnly ? `Tick t=${currentTick} Only` : 'All Ticks'}
          </button>

          {/* Node Filter */}
          <select
            value={nodeFilter}
            onChange={(e) => setNodeFilter(e.target.value)}
            className="bg-slate-950/90 border border-slate-700 rounded-lg px-2.5 py-1.5 text-slate-100 focus:outline-none focus:border-blue-500"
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
            placeholder="Filter task ID or keyword..."
            className="bg-slate-950/90 border border-slate-700 rounded-lg px-2.5 py-1.5 text-slate-100 placeholder-slate-500 focus:outline-none focus:border-blue-500 w-48"
          />

          {/* Copy Trace Button */}
          <button
            type="button"
            onClick={handleCopyLogs}
            className={`px-2.5 py-1.5 rounded-lg border font-semibold transition-colors cursor-pointer ${
              copiedLogs
                ? 'bg-emerald-950/80 border-emerald-500/40 text-emerald-300'
                : 'bg-slate-950/90 border-slate-700 text-slate-200 hover:border-blue-500/50'
            }`}
          >
            {copiedLogs ? '✓ Copied' : 'Copy Log'}
          </button>
        </div>
      </div>

      {/* Quick Event-Type Pill Filters */}
      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={() => setEventFilter('ALL')}
          className={`px-2.5 py-1 rounded-md border text-[11px] font-mono font-semibold transition-colors cursor-pointer ${
            eventFilter === 'ALL'
              ? 'bg-blue-600 border-blue-500 text-white'
              : 'bg-slate-950/80 border-slate-800 text-slate-400 hover:text-slate-200'
          }`}
        >
          ALL ({eventCounts.ALL ?? 0})
        </button>
        {EVENT_TYPES.map((type) => (
          <button
            key={type}
            type="button"
            onClick={() =>
              setEventFilter((prev) => (prev === type ? 'ALL' : type))
            }
            className={`px-2.5 py-1 rounded-md border text-[11px] font-mono font-semibold transition-colors cursor-pointer ${
              eventFilter === type
                ? EVENT_BADGE_STYLES[type]
                : 'bg-slate-950/80 border-slate-800 text-slate-400 hover:text-slate-200'
            }`}
          >
            {type} ({eventCounts[type] ?? 0})
          </button>
        ))}
      </div>

      {/* Log Stream */}
      <div className="bg-slate-950/90 border border-slate-800/80 rounded-xl divide-y divide-slate-800/60 max-h-96 overflow-y-auto font-mono text-xs">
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
                className={`w-full text-left px-3.5 py-2 flex items-center gap-3 transition-colors cursor-pointer ${
                  isCurrentTick
                    ? 'bg-amber-500/15 hover:bg-amber-500/20'
                    : 'hover:bg-slate-900/85'
                }`}
              >
                <span
                  className={`w-14 shrink-0 ${
                    isCurrentTick
                      ? 'text-amber-300 font-bold'
                      : 'text-slate-400'
                  }`}
                >
                  [t={log.tick}]
                </span>

                <span
                  className={`w-36 shrink-0 text-center px-2 py-0.5 rounded border text-[11px] font-semibold tracking-wide ${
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
