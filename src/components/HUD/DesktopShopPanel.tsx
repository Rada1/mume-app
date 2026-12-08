/** @file DesktopShopPanel.tsx — Item-first desktop shop workspace. */
import React from 'react';
import { createPortal } from 'react-dom';
import type { useCommandTreeController } from '../../hooks/useCommandTreeController';
import { useDesktopShopWorkspace } from '../../hooks/useDesktopShopWorkspace';
import { useDesktopShopActionPopover } from '../../hooks/useDesktopShopActionPopover';
import { GearItemLabel } from '../GearItemLabel';
import { CommandShopStock } from './CommandShopStock';
import { CommandShopActions } from './CommandShopActions';
import { CapturedDetailsCard } from '../Popovers/StandardMenu/CapturedDetailsCard';
import { useSettingsStore } from '../../stores/useSettingsStore';
import { getShopProductCount } from '../../utils/shopVariantParser';
import { useMountCargoActions } from '../../hooks/useMountCargoActions';
import { buildSelectedGearCommands, hasInventorySnapshot } from '../../utils/selectedGearBatch';
import { sendAndWait } from '../../hooks/useCorpseLootActions';
import type { ShopItem } from '../../types';
import type { CommandActionTargetEntry } from '../../objects/commandActionTargetModel';
import './DesktopShopPanel.css';

// --- Render Section ---
export const DesktopShopPanel = ({ controller }: { controller: ReturnType<typeof useCommandTreeController> }) => {
    const isRetro = useSettingsStore(s => s.isRetroMode && s.theme === 'dark' && !s.isClassicMode);
    const { isBusy: cargoBusy, status: cargoStatus, sellMountLoot } = useMountCargoActions({
        executeCommand: controller.game.executeCommand,
        inventoryLines: controller.ui.displayInventoryLines || []
    });
    const { shop } = controller;
    const visible = shop.browsing && shop.available && controller.game.viewport?.isMobile === false;
    const workspace = useDesktopShopWorkspace(visible);
    const [selectedStock, setSelectedStock] = React.useState<ShopItem[]>([]);
    const [selectedGear, setSelectedGear] = React.useState<CommandActionTargetEntry[]>([]);
    const [batchStatus, setBatchStatus] = React.useState('');
    const batch = React.useRef<AbortController | null>(null);
    React.useEffect(() => () => batch.current?.abort(), []);
    React.useEffect(() => { batch.current?.abort(); setSelectedStock([]); setSelectedGear([]); setBatchStatus(''); }, [controller.game.roomNum, visible]);
    const inlineReport = shop.outputVisible && (/^show\s/i.test(shop.pendingCommand || shop.completedCommand || '') || shop.outputTitle.includes(' ↔ '));
    const actions = useDesktopShopActionPopover(visible, Boolean(shop.pendingCommand) && !inlineReport);
    if (!visible || typeof document === 'undefined') return null;
    const target = document.getElementById('client-panel-shop-slot');
    if (!target) return null;
    const popupTarget = document.querySelector<HTMLElement>('.app-container') || document.body;
    const stock = { ...shop, selectStock: (item: ShopItem) => {
        if (shop.compareFirst) { shop.selectStock(item); return; }
        setSelectedStock(previous => previous.some(entry => entry.num === item.num) ? previous.filter(entry => entry.num !== item.num) : [...previous, item]);
        shop.selectStock(item);
    }, browse: (command?: string) => {
        const first = shop.compareFirst; shop.browse(command); if (first) shop.setCompareFirst(first);
    } };
    const switchView = (view: 'stock' | 'gear') => {
        if (view === workspace.view) return;
        actions.close(); setSelectedStock([]); setSelectedGear([]); shop.setOutputOpen(false); workspace.setView(view);
    };
    const inventoryEntries = controller.entries.filter(entry => entry.group === 'inventory');
    const isGearSelected = (entry: (typeof inventoryEntries)[number]) => selectedGear.some(item => item.id === entry.id);
    const runBatch = (action: 'buy' | 'sell' | 'mend' | 'value') => {
        if (batch.current) return;
        const commands = action === 'buy' ? [...selectedStock].sort((a,b) => b.num - a.num).map(item => `buy ${item.num}`)
            : buildSelectedGearCommands(`${action} %n`, selectedGear, inventoryEntries, hasInventorySnapshot(controller.ui.displayInventoryLines || [], workspace.data.status.inventory));
        const aborter = new AbortController(); batch.current = aborter;
        void (async () => { try {
            for (const [index, command] of commands.entries()) {
                setBatchStatus(`${command} (${index + 1}/${commands.length})`);
                await sendAndWait(command, value => controller.game.executeCommand(value, false, false, false, false, {fromUi:true, shouldFocus:false}), aborter.signal);
            }
            setSelectedStock([]); setSelectedGear([]); setBatchStatus('Finished. See the log for results.');
        } catch { if (!aborter.signal.aborted) setBatchStatus('Stopped; check the log before retrying.'); }
        finally { if (batch.current === aborter) batch.current = null; } })();
    };
    const gearSlotLabel = (index: number) => `#${index < 26 ? String.fromCharCode(97 + index) : index + 1}`;
    const selectedGearIndex = inventoryEntries.findIndex(isGearSelected);
    const selectedStockLabel = shop.selectedStock
        ? `#${shop.selectedStock.num} ${getShopProductCount(shop.selectedStock.name) ? shop.selectedStock.name.replace(/^\S+\s+/, '') : shop.selectedStock.name}`
        : null;
    const selectedGearLabel = shop.inventoryTarget
        ? `${selectedGearIndex >= 0 ? `${gearSlotLabel(selectedGearIndex)} ` : ''}${controller.game.popoverState?.displayName || String(shop.inventoryTarget)}`
        : null;
    const retroSelectedLabel = workspace.view === 'stock' ? selectedStockLabel : selectedGearLabel;
    return <>{createPortal(<aside className="desktop-shop-panel" aria-label="Shop panel">
        <header className="desktop-shop-heading"><strong>Shop</strong>
            <button type="button" className="shop-sell-loot" disabled={cargoBusy || Boolean(shop.pendingCommand)} onClick={sellMountLoot}>{cargoBusy ? 'Selling' : 'Sell loot'}</button>
            <button type="button" aria-label="Close shop" onClick={shop.closeWorkspace}>×</button>
        </header>
        {cargoStatus && <div className="shop-cargo-status" role="status">{cargoStatus}</div>}
        {batchStatus && <div className="shop-cargo-status" role="status">{batchStatus}</div>}
        <nav className="desktop-shop-views" aria-label="Shop item sources">
            <button type="button" disabled={Boolean(shop.pendingCommand)} aria-pressed={workspace.view === 'stock'} onClick={() => switchView('stock')}>Shop inventory</button>
            <button type="button" disabled={Boolean(shop.pendingCommand)} aria-pressed={workspace.view === 'gear'} onClick={() => switchView('gear')}>Your inventory</button>
        </nav>
        {shop.compareFirst && <div className="desktop-shop-compare-hint" role="status">
            <span>Compare <strong>{shop.compareFirst.name}</strong> with another item in the shop or your inventory.</span>
            <button type="button" onClick={() => shop.setCompareFirst(null)}>Cancel</button>
        </div>}
        <div className="desktop-shop-content" onClick={event => {
            if (shop.pendingCommand || !(event.target instanceof Element)) return;
            const row = event.target.closest<HTMLElement>('.shop-item-row, .shop-variant-row, .desktop-shop-gear');
            if (!row || (event.target.closest('button') && !row.matches('button')) || row.matches(':disabled')) return;
            if (!shop.compareFirst) shop.setOutputOpen(false);
            actions.close();
        }}>
            {workspace.view === 'stock' ? <CommandShopStock shop={stock} open panel selectOnClick selectedNums={selectedStock.map(item => item.num)} onOpenChange={() => undefined} />
                : <section aria-label="Your inventory items">
                        <div className="command-shop-stock-tools">
                            <span>Carried items</span>
                        </div>
                        {isRetro && inventoryEntries.length > 0 && <div className="retro-shop-ledger-head" aria-hidden="true">
                            <span className="retro-shop-col-num">#</span>
                            <span className="retro-shop-col-item">ITEM</span>
                            <span className="retro-shop-col-qty">QTY</span>
                            <span className="retro-shop-col-price">PRICE</span>
                        </div>}
                        {inventoryEntries.map((entry, index) => <button type="button" key={entry.id}
                            className={`desktop-shop-gear${isGearSelected(entry) ? ' selected' : ''}`}
                            disabled={Boolean(shop.pendingCommand)}
                            onClick={() => { if (!shop.tryCompare(entry)) { setSelectedGear(previous => previous.some(item => item.id === entry.id) ? previous.filter(item => item.id !== entry.id) : [...previous, entry]); controller.selectEntity(entry); } }}>
                            {isRetro && <span className="shop-item-num">{gearSlotLabel(index)}</span>}
                            <span className="shop-item-name">{entry.gearRow ? <GearItemLabel row={entry.gearRow} category={entry.category} /> : entry.label}</span>
                            {isRetro && <span className="shop-stock-inline"><span className="shop-stock-inline-count">{entry.gearRow?.count ?? 1}</span></span>}
                            {isRetro && <span className="shop-item-price retro-shop-price-unknown" title="Use value to appraise">?</span>}
                        </button>)}
                        {!inventoryEntries.length && <p>{workspace.data.status.inventory === 'loading' ? 'Loading…' : 'No items available.'}</p>}
                    </section>}
        </div>
        {(workspace.view === 'stock' ? selectedStock.length : selectedGear.length) > 0 && <div className="mobile-gear-selection-actions" aria-label="Selected shop item actions">
            <button type="button" onClick={() => { setSelectedStock([]); setSelectedGear([]); actions.close(); }}>Clear ({workspace.view === 'stock' ? selectedStock.length : selectedGear.length})</button>
            {(workspace.view === 'stock' ? ['buy'] as const : ['sell','mend','value'] as const).map(action => <button type="button" key={action} disabled={Boolean(batch.current)} onClick={() => runBatch(action)}>{action[0].toUpperCase() + action.slice(1)}</button>)}
            {workspace.view === 'stock' && selectedStock.length === 1 && <><button type="button" onClick={() => shop.runStockAction('show', selectedStock[0])}>Show</button><button type="button" onClick={() => shop.runStockAction('compare', selectedStock[0])}>Compare</button></>}
        </div>}
        {isRetro && !selectedStock.length && !selectedGear.length && <footer className="retro-shop-bottom-bar" aria-label="Selected item actions">
            {retroSelectedLabel ? <>
                <div className="retro-shop-bottom-target">{retroSelectedLabel}:</div>
                <CommandShopActions shop={{ ...shop, showBrowse: false }} isHelpMode={controller.isHelpMode} onRequestHelp={controller.executeHelp} hideSyntax flat />
            </> : <div className="retro-shop-bottom-hint">Select an item to show, compare, or {workspace.view === 'stock' ? 'buy' : 'sell'}.</div>}
        </footer>}
    </aside>, target)}
    {!isRetro && actions.anchor && createPortal(<div ref={actions.popoverRef} className="desktop-shop-action-popover" role="dialog" aria-label="Item actions"
        style={{ left: actions.position?.left ?? 0, top: actions.position?.top ?? 0, visibility: actions.position ? 'visible' : 'hidden' }}>
        <button type="button" className="desktop-shop-action-close" aria-label="Close item actions" onClick={actions.close}>×</button>
        <CommandShopActions shop={{ ...shop, showBrowse: false }} isHelpMode={controller.isHelpMode} onRequestHelp={controller.executeHelp} hideSyntax flat />
        {inlineReport && <CapturedDetailsCard shopLines={shop.outputLines} shopTitle={shop.outputTitle} isShopPending={Boolean(shop.pendingCommand)} />}
    </div>, popupTarget)}</>;
};
