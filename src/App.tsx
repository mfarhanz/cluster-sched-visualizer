import { useState } from 'react';
import { runSimulation } from './engine/simulator';
import { independentSchedulers } from './engine/strategies/independent';
import { greedySchedulers } from './engine/strategies/greedy';
import { gangScheduler } from './engine/strategies/gang';
import { delayScheduler } from './engine/strategies/delay';
import type { ClusterNode, SchedulerStrategy, Task } from './types/scheduler';

/**
 * just a minimal test harness within App.tsx for now to run fcfsStrategy, sjfStrategy, and priorityStrategy 
 * on a small sample workload and print the decisions + metrics
 */

const SAMPLE_NODES: ClusterNode[] = [
  // Ordered Large -> Small so First-Fit and Best-Fit make opposite choices (just for demo purpose for now)
  { id: 'node-1', name: 'Large-Node (16C)', totalCpu: 16, totalRam: 32, availableCpu: 16, availableRam: 32 },
  { id: 'node-2', name: 'Small-Node (8C)', totalCpu: 8, totalRam: 16, availableCpu: 8, availableRam: 16 },
];

const SAMPLE_TASKS: Task[] = [
  // Tick 0: Two 4-CPU tasks arrive
  { id: 'T1', name: 'Setup-A', arrivalTime: 0, duration: 3, cpuRequired: 4, ramRequired: 8, priority: 2 },
  { id: 'T2', name: 'Setup-B', arrivalTime: 0, duration: 3, cpuRequired: 4, ramRequired: 8, priority: 2 },

  // Tick 1: Large 12-CPU job + competing tasks with varied durations & priorities
  { id: 'T3', name: 'Big-ML-Train', arrivalTime: 1, duration: 5, cpuRequired: 12, ramRequired: 24, priority: 1 },
  { id: 'T4', name: 'Worker-1', arrivalTime: 1, duration: 4, cpuRequired: 6, ramRequired: 12, priority: 4 },
  { id: 'T5', name: 'Worker-2', arrivalTime: 1, duration: 4, cpuRequired: 6, ramRequired: 12, priority: 4 },
  { id: 'T6', name: 'Urgent-Ping', arrivalTime: 1, duration: 1, cpuRequired: 2, ramRequired: 4, priority: 10 },
  { id: 'T7', name: 'MPI-Worker-1', arrivalTime: 1, duration: 4, cpuRequired: 6, ramRequired: 12, priority: 4, gangId: 'MPI-Gang', preferredNodeId: 'node-1' },
  { id: 'T8', name: 'MPI-Worker-2', arrivalTime: 1, duration: 4, cpuRequired: 6, ramRequired: 12, priority: 4, gangId: 'MPI-Gang', preferredNodeId: 'node-2' },

  // Tick 2
    { id: 'T9', name: 'Image-Processing', arrivalTime: 2, duration: 5, cpuRequired: 6, ramRequired: 12, priority: 3, preferredNodeId: 'node-1' },
    { id: 'T10', name: 'ML-Stuff', arrivalTime: 2, duration: 10, cpuRequired: 10, ramRequired: 20, priority: 10, preferredNodeId: 'node-1' },
];

const STRATEGIES: SchedulerStrategy[] = [
  ...independentSchedulers,
  ...greedySchedulers,
  gangScheduler,
  delayScheduler
];

export function App() {
  const [selectedId, setSelectedId] = useState<string>(STRATEGIES[0].id);

  const activeStrategy =
    STRATEGIES.find((s) => s.id === selectedId) ?? STRATEGIES[0];

  const result = runSimulation(activeStrategy, SAMPLE_TASKS, SAMPLE_NODES);

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 p-6 font-mono text-sm">
      <div className="max-w-4xl mx-auto space-y-6">
        <header className="border-b border-slate-800 pb-4">
          <h1 className="text-xl font-bold text-white">
            Cluster Scheduling Visualizer — Engine Verification
          </h1>
          <p className="text-slate-400 text-xs mt-1">
            Phase 1: Verifying discrete-event engine & decision trace logs
          </p>
        </header>

        {/* Strategy Selector */}
        <div className="flex gap-2">
          {STRATEGIES.map((strategy) => (
            <button
              key={strategy.id}
              onClick={() => setSelectedId(strategy.id)}
              className={`px-3 py-1.5 rounded border text-xs cursor-pointer ${
                selectedId === strategy.id
                  ? 'bg-blue-600 border-blue-500 text-white font-semibold'
                  : 'bg-slate-900 border-slate-700 text-slate-300 hover:bg-slate-800'
              }`}
            >
              {strategy.name}
            </button>
          ))}
        </div>

        {/* Metrics Summary */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-slate-900 p-4 rounded border border-slate-800">
          <div>
            <div className="text-slate-400 text-xs">Makespan</div>
            <div className="text-lg font-bold text-emerald-400">
              {result.metrics.makespan} ticks
            </div>
          </div>
          <div>
            <div className="text-slate-400 text-xs">Avg Wait Time</div>
            <div className="text-lg font-bold text-amber-400">
              {result.metrics.avgWaitTime} ticks
            </div>
          </div>
          <div>
            <div className="text-slate-400 text-xs">CPU / RAM Util</div>
            <div className="text-lg font-bold text-sky-400">
              {result.metrics.cpuUtilization}% / {result.metrics.ramUtilization}%
            </div>
          </div>
          <div>
            <div className="text-slate-400 text-xs">Efficiency Score</div>
            <div className="text-lg font-bold text-purple-400">
              {result.metrics.efficiencyScore}%
            </div>
          </div>
        </div>

        {/* Decision Trace Log */}
        <div className="bg-slate-900 rounded border border-slate-800 p-4">
          <h2 className="text-xs uppercase tracking-wider text-slate-400 mb-3">
            Decision Trace Log ({result.logs.length} events)
          </h2>
          <div className="space-y-1 max-h-96 overflow-y-auto">
            {result.logs.map((log, idx) => (
              <div
                key={idx}
                className="flex gap-3 text-xs py-1 border-b border-slate-800/60"
              >
                <span className="text-slate-500 w-16 shrink-0">
                  [Tick {log.tick}]
                </span>
                <span
                  className={`w-32 shrink-0 font-semibold ${
                    log.eventType === 'SCHEDULED'
                      ? 'text-emerald-400'
                      : log.eventType === 'COMPLETED'
                      ? 'text-sky-400'
                      : 'text-slate-400'
                  }`}
                >
                  {log.eventType}
                </span>
                <span className="text-slate-200">{log.message}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export default App;
