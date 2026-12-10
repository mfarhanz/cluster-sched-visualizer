import type { TooltipId } from "../data/tooltips";

export interface ActiveTooltipState {
    id: TooltipId;
    x: number;
    y: number;
    placement: 'top' | 'bottom';
    visible: boolean;
}
