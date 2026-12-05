import {
    createContext,
    useCallback,
    useContext,
    useEffect,
    useRef,
    useState,
    type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import { TOOLTIP_CONTENT, type TooltipId } from '../data/tooltips';

interface ActiveTooltipState {
    id: TooltipId;
    x: number;
    y: number;
    placement: 'top' | 'bottom';
    visible: boolean;
}

interface TooltipContextValue {
    showTooltip: (id: TooltipId, anchorEl: HTMLElement) => void;
    hideTooltip: () => void;
}

const TooltipContext = createContext<TooltipContextValue | null>(null);

export function TooltipProvider({ children }: { children: ReactNode }) {
    const [state, setState] = useState<ActiveTooltipState | null>(null);
    const hideTimerRef = useRef<number | null>(null);
    const swapTimerRef = useRef<number | null>(null);

    const clearTimers = () => {
        if (hideTimerRef.current !== null) {
            window.clearTimeout(hideTimerRef.current);
            hideTimerRef.current = null;
        }
        if (swapTimerRef.current !== null) {
            window.clearTimeout(swapTimerRef.current);
            swapTimerRef.current = null;
        }
    };

    const computeCoords = (el: HTMLElement) => {
        const rect = el.getBoundingClientRect();
        const tooltipWidth = 280;
        const margin = 12;

        // Horizontal center clamped inside viewport
        const rawCenterX = rect.left + rect.width / 2;
        const clampedX = Math.max(
            tooltipWidth / 2 + margin,
            Math.min(window.innerWidth - tooltipWidth / 2 - margin, rawCenterX)
        );

        // Prefer above target unless too close to top edge
        const placement: 'top' | 'bottom' = rect.top < 140 ? 'bottom' : 'top';
        const y = placement === 'top' ? rect.top - 10 : rect.bottom + 10;

        return { x: clampedX, y, placement };
    };

    const showTooltip = useCallback((id: TooltipId, anchorEl: HTMLElement) => {
        clearTimers();
        const { x, y, placement } = computeCoords(anchorEl);

        setState((prev) => {
            // If already visible on another element: fade out briefly, reposition & swap text, then fade in
            if (prev && prev.visible && prev.id !== id) {
                swapTimerRef.current = window.setTimeout(() => {
                    setState({ id, x, y, placement, visible: true });
                }, 90);
                return { ...prev, visible: false };
            }

            // Fresh open or re-entering same element
            requestAnimationFrame(() => {
                setState({ id, x, y, placement, visible: true });
            });
            return { id, x, y, placement, visible: false };
        });
    }, []);

    const hideTooltip = useCallback(() => {
        clearTimers();
        setState((prev) => (prev ? { ...prev, visible: false } : null));
        hideTimerRef.current = window.setTimeout(() => {
            setState(null);
        }, 150);
    }, []);

    useEffect(() => {
        return () => clearTimers();
    }, []);

    const entry = state ? TOOLTIP_CONTENT[state.id] : null;

    return (
        <TooltipContext.Provider value={{ showTooltip, hideTooltip }}>
            {children}
            {state &&
                entry &&
                createPortal(
                    <div
                        role="tooltip"
                        style={{
                            left: `${state.x}px`,
                            top: `${state.y}px`,
                            transform:
                                state.placement === 'top'
                                    ? `translate(-50%, ${state.visible ? '-100%' : 'calc(-100% + 4px)'})`
                                    : `translate(-50%, ${state.visible ? '0%' : '-4px'})`,
                        }}
                        className={`fixed z-50 w-[280px] pointer-events-none rounded-lg bg-slate-800/95 backdrop-blur-md border border-slate-600/80 px-3.5 py-2.5 shadow-2xl transition-all duration-150 ease-out ${state.visible ? 'opacity-100' : 'opacity-0'
                            }`}
                    >
                        {/* Directional Pointer Triangle */}
                        <span
                            className={`absolute left-1/2 -translate-x-1/2 w-2.5 h-2.5 bg-slate-800 border-slate-600/80 rotate-45 ${state.placement === 'top'
                                ? '-bottom-[6px] border-r border-b'
                                : '-top-[6px] border-l border-t'
                                }`}
                        />

                        <div className="text-xs font-semibold text-blue-300 tracking-wide mb-1">
                            {entry.title}
                        </div>
                        <p className="text-xs text-slate-200 leading-relaxed font-normal">
                            {entry.body}
                        </p>
                    </div>,
                    document.body
                )}
        </TooltipContext.Provider>
    );
}

interface InfoHintProps {
    id: TooltipId;
    children?: ReactNode;
    showIcon?: boolean;
}

/**
 * Attach to any label or pill. Only hovering this specific inline element triggers the tooltip.
 */
export function InfoHint({ id, children, showIcon = true }: InfoHintProps) {
    const ctx = useContext(TooltipContext);
    const ref = useRef<HTMLSpanElement>(null);

    return (
        <span
            ref={ref}
            onMouseEnter={() => {
                if (ref.current && ctx) ctx.showTooltip(id, ref.current);
            }}
            onMouseLeave={() => ctx?.hideTooltip()}
            className="inline-flex items-start gap-0.5 cursor-help group"
        >
            {children}
            {showIcon && (
                <span
                    aria-hidden="true"
                    className="relative -top-1 inline-flex items-center justify-center w-3.5 h-3.5 rounded-full bg-slate-800 text-[9px] font-bold text-slate-400 group-hover:text-blue-300 transition-colors select-none"
                >
                    ?
                </span>
            )}
        </span>
    );
}
