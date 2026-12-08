/** @file CommandShopStock.tsx — Shop products alongside inventory and equipment in the target column. */
import React from 'react';
import { ChevronRight, ShoppingBag } from 'lucide-react';
import type { CommandShopProps } from '../../types';
import { useCommandShopCatalog } from '../../hooks/useCommandShopCatalog';
import { ShopItemGroup } from '../Shop/ShopItemGroup';
import { ShopBrowseNavigation } from '../Shop/ShopBrowseNavigation';
import { CommandTreeCollapsibleSection } from './CommandTreeCollapsibleSection';
import { useSettingsStore } from '../../stores/useSettingsStore';
import '../Shop/ShopPanel.css';
import './CommandShop.css';

// --- Render Section ---
interface CommandShopStockProps extends CommandShopProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    inline?: boolean;
    selectOnClick?: boolean;
    panel?: boolean;
    selectedNums?: number[];
}

export const CommandShopStock: React.FC<CommandShopStockProps> = ({ shop, open, onOpenChange, inline = false, selectOnClick = false, panel = false, selectedNums }) => {
    const isRetro = useSettingsStore(s => s.isRetroMode && s.theme === 'dark' && !s.isClassicMode);
    const catalog = useCommandShopCatalog(shop, panel);
    if (!shop.available) return null;
    const stockContent = <>
        <div className="command-shop-stock-tools">
            <span>{shop.keeperName}</span>
            {!inline && <button type="button" disabled={Boolean(shop.pendingCommand) || shop.stockPending} onClick={() => shop.browse()}>Refresh stock</button>}
        </div>
        <div className="chat-communication-bar command-shop-search-bar" role="search" aria-label="Search shop inventory">
            <span className="docked-prompt-symbol" aria-hidden="true">&gt;</span>
            <span className="command-shop-search-chip" aria-label="Command: list">list</span>
            <input className="chat-communication-input command-shop-search-input" type="search" value={catalog.search} onChange={event => catalog.setSearch(event.target.value)} aria-label="Search shop stock" placeholder="Search stock…" />
        </div>
        <ShopBrowseNavigation activeCategory={catalog.category} activeFilter={catalog.filter} categories={catalog.categories}
            onCategorySelect={catalog.selectCategory} onFilterSelect={catalog.selectFilter} />
        {panel && isRetro && catalog.items.length > 0 && <div className="retro-shop-ledger-head" aria-hidden="true">
            <span className="retro-shop-col-num">#</span>
            <span className="retro-shop-col-item">ITEM</span>
            <span className="retro-shop-col-qty">QTY</span>
            <span className="retro-shop-col-price">PRICE</span>
        </div>}
        {catalog.items.length ? catalog.items.map(item => <ShopItemGroup key={item.num} item={item} objectColorTargets
            variants={shop.variants[item.num]} expanded={catalog.expanded === item.num} loading={catalog.variantLoading}
            selectedNum={shop.selectedStock?.num ?? null} selectedNums={selectedNums} compareNum={shop.compareFirst?.num ?? null}
            targeting={Boolean(shop.compareFirst)} compact selectOnClick={selectOnClick || panel} showInspect={!selectOnClick} onSelect={shop.selectStock} onToggle={catalog.toggleProduct}
            onInspect={num => shop.runShow(num)} />)
            : <p className="command-action-target-empty">{catalog.search.trim() ? 'No items match your search.' : 'No stock listed. Choose another shop category.'}</p>}
    </>;
    if (panel) return <div className="command-shop-stock">{stockContent}</div>;
    if (inline) return <CommandTreeCollapsibleSection className="command-action-target-group command-shop-stock command-shop-stock-inline" label="Shop">
        {stockContent}
    </CommandTreeCollapsibleSection>;
    return <details className="command-action-target-group command-shop-stock" open={open}
        onMouseEnter={() => { onOpenChange(true); if (!shop.browsing) shop.browse(); else shop.refreshBalance(); }}
        onMouseLeave={() => onOpenChange(false)}
        onToggle={event => { onOpenChange(event.currentTarget.open); if (event.currentTarget.open) {
            if (!shop.browsing) shop.browse(); else shop.refreshBalance();
        } }} aria-label="Shop">
        <summary><ChevronRight className="command-action-target-chevron" size={12} aria-hidden="true" /><ShoppingBag size={12} aria-hidden="true" /><span>Shop</span><small>{shop.shopItems.length}</small></summary>
        {stockContent}
    </details>;
};
