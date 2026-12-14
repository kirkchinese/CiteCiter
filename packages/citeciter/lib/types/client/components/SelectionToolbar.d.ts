import type { SnapshotSelectorHook } from '@deepseek-ai/dsh-client-store';
import { type CiteAction } from '../../actions.ts';
import type { ActionSource } from '../action-controller.ts';
import type { CompanionSnapshot } from '../companion-controller.ts';
import type { SelectionToolbarSnapshot } from '../selection-toolbar.ts';
/** Toolbar callbacks; the controllers stay with the Client plugin. */
export interface SelectionToolbarActions {
    readonly dismiss: () => void;
    readonly run: (source: ActionSource, action: CiteAction, x: number, y: number, newTopic?: boolean) => void;
    readonly quote: (source: Extract<ActionSource, {
        kind: 'conversation' | 'quote';
    }>) => void;
}
/**
 * Actions for the current selection: the first configured actions inline with Quote second, the
 * rest and "Ask in a new Topic" under a menu. Pressing a button never moves focus or clears the selection first.
 */
export declare function SelectionToolbar({ useToolbar, useCompanion, toolbar }: {
    readonly useToolbar: SnapshotSelectorHook<SelectionToolbarSnapshot>;
    readonly useCompanion: SnapshotSelectorHook<CompanionSnapshot>;
    readonly toolbar: SelectionToolbarActions;
}): import("react").JSX.Element | null;
