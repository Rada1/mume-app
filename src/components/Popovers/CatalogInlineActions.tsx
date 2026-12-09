/** @file CatalogInlineActions.tsx - Actions for shop stock and practice entries. */
import React from 'react';
import type { PopoverState } from '../../types';
import { useInputStore } from '../../stores/useInputStore';
import { beginInlinePracticeResponse } from '../../utils/inlinePracticeResponse';

// --- Catalog actions ---
export const CatalogInlineActions = ({ state, executeCommand, close }: { state: PopoverState; executeCommand: (command: string) => void; close: () => void }) => {
    const shopItem = state.setId === 'inline-shopitem' || state.category === 'cat-shop-stock';
    const target = state.context || '';
    const actions = shopItem ? ['buy', 'show', 'compare'] : ['practice', 'help'];
    return <div className="standard-menu-popover inline-action-compact" role="menu" aria-label={shopItem ? 'Shop actions' : 'Practice actions'}>
        {actions.map(action => <button key={action} type="button" role="menuitem" className="catalog-action-pill" onClick={event => {
            event.stopPropagation();
            if (action === 'compare') {
                useInputStore.getState().setInput(`compare ${target} `);
                requestAnimationFrame(() => document.querySelector<HTMLInputElement>('.input-field')?.focus());
            } else {
                if (!shopItem && action === 'practice') beginInlinePracticeResponse();
                executeCommand(`${action} ${target}`);
            }
            if (shopItem) close();
        }}>{action[0].toUpperCase() + action.slice(1)}</button>)}
    </div>;
};
