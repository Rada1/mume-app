/** @file MobileTerminalShopPicker.tsx — Full-width mobile shop targets with contextual action popovers. */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { CustomButton, ShopItem } from '../../types';
import type { CommandActionTargetEntry } from '../../objects/commandActionTargetModel';
import type { useCommandTreeController } from '../../hooks/useCommandTreeController';
import { useCommandTreeShopTargets } from '../../hooks/useCommandTreeShopTargets';
import { useCommandShopCatalog } from '../../hooks/useCommandShopCatalog';
import { useMountCargoActions } from '../../hooks/useMountCargoActions';
import { useVitalsStore } from '../../stores/useVitalsStore';
import { useCommandShopStore } from '../../stores/useCommandShopStore';
import { COMMAND_TREE_SHOP_BUTTONS } from '../../utils/commandTreeShop';
import { getShopProductCount } from '../../utils/shopVariantParser';
import { renderRetroCoinPrice } from '../Shop/ShopItemGroup';
import { sanitizeMumeHtml } from '../../utils/securityUtils';
import { sendAndWait } from '../../hooks/useCorpseLootActions';
import { usePanelDataStore } from '../../stores/usePanelDataStore';
import { buildSelectedGearCommands, hasInventorySnapshot } from '../../utils/selectedGearBatch';

type ShopTab = 'stock' | 'inventory';
type PopoverTarget = { kind: 'stock'; item: ShopItem } | { kind: 'inventory'; entry: CommandActionTargetEntry };

interface MobileTerminalShopPickerProps {
    controller: ReturnType<typeof useCommandTreeController>;
    selected: CustomButton;
    onSelect: (button: CustomButton) => void;
    onClose: () => void;
}

// --- Full-Width Mobile Shop Picker ---
export const MobileTerminalShopPicker: React.FC<MobileTerminalShopPickerProps> = ({
    controller,
    selected,
    onClose,
}) => {
    const activeVerb = selected.command.trim().split(/\s+/)[0]?.toLowerCase() || '';
    const [tab] = useState<ShopTab>(() => (['sell', 'value', 'mend'].includes(activeVerb) ? 'inventory' : 'stock'));
    const [selection, setSelection] = useState<PopoverTarget[]>([]);
    const [batchStatus, setBatchStatus] = useState('');
    const batch = useRef<AbortController | null>(null);
    useEffect(() => () => { batch.current?.abort(); }, []);
    useEffect(() => { batch.current?.abort(); setSelection([]); setBatchStatus(''); }, [controller.game.roomNum]);

    const buyButton = useMemo(
        () => COMMAND_TREE_SHOP_BUTTONS.find(b => b.command.startsWith('buy')) || selected,
        [selected],
    );
    const sellButton = useMemo(
        () => COMMAND_TREE_SHOP_BUTTONS.find(b => b.command.startsWith('sell')) || selected,
        [selected],
    );
    const effectiveCommand = tab === 'inventory' ? sellButton : buyButton;

    const targets = useCommandTreeShopTargets(controller, effectiveCommand);
    const catalog = useCommandShopCatalog(controller.shop, true);
    const { shop } = controller;
    const shopPendingCommand = useCommandShopStore(s => s.pendingCommand);
    const shopCompletedCommand = useCommandShopStore(s => s.completedCommand);
    const shopOutputLines = useCommandShopStore(s => s.outputLines);
    const inventoryReady = usePanelDataStore(s => s.status.inventory === 'ready');
    const resultsRef = useRef<HTMLDivElement>(null);
    useEffect(() => {
        if ((shopPendingCommand || shopOutputLines.length) && resultsRef.current) {
            resultsRef.current.scrollTop = resultsRef.current.scrollHeight;
        }
    }, [shopPendingCommand, shopOutputLines]);

    const isRiding = useVitalsStore(s => s.isRiding);
    const hasMountInRoom = useMemo(
        () => controller.entries.some(e => e.category === 'cat-mount' || /\b(?:horse|pony|mule|mount|steed|warg|donkey|packhorse|warhorse)\b/i.test(e.label)),
        [controller.entries],
    );
    const { isBusy: cargoBusy, status: cargoStatus, sellMountLoot } = useMountCargoActions({
        executeCommand: controller.game.executeCommand,
        inventoryLines: controller.ui.displayInventoryLines || [],
    });
    const query = catalog.search.trim().toLowerCase();
    const showMountLootTarget = tab === 'inventory' && (isRiding || hasMountInRoom) && (!query || 'mount loot'.includes(query));
    const filteredInventory = useMemo(
        () => targets.inventory.filter(entry => !query || entry.label.toLowerCase().includes(query) || entry.context.toLowerCase().includes(query)),
        [query, targets.inventory],
    );

    const closePopover = () => setSelection([]);
    const openPopover = (target: PopoverTarget, _element: HTMLElement) => {
        controller.game.triggerHaptic(12);
        setSelection(previous => {
            const same = (item: PopoverTarget) => item.kind === target.kind && (item.kind === 'stock' && target.kind === 'stock' ? item.item.num === target.item.num : item.kind === 'inventory' && target.kind === 'inventory' && item.entry.id === target.entry.id);
            return previous.some(same) ? previous.filter(item => !same(item)) : [...previous, target];
        });
    };
    const runBatch = (action: 'buy' | 'sell' | 'mend') => {
        if (batch.current || !selection.length) return;
        const commands = action !== 'buy'
            ? buildSelectedGearCommands(`${action} %n`, selection.flatMap(target => target.kind === 'inventory' ? [target.entry] : []), targets.inventory, hasInventorySnapshot(controller.ui.displayInventoryLines || [], inventoryReady ? 'ready' : 'idle')).map(command => ({command}))
            : selection.flatMap(target => target.kind === 'stock' ? [{ordinal: Number(target.item.num) || 1, command:`buy ${target.item.num}`}] : []).sort((a,b) => b.ordinal - a.ordinal);
        const aborter = new AbortController(); batch.current = aborter;
        void (async () => {
            try {
                for (const [index, item] of commands.entries()) {
                    setBatchStatus(`${item.command} (${index + 1}/${commands.length})`);
                    await sendAndWait(item.command, command => controller.game.executeCommand(command, false, false, false, false, {fromUi:true, shouldFocus:false}), aborter.signal);
                }
                setBatchStatus('Finished. See the log for results.'); setSelection([]);
            } catch { if (!aborter.signal.aborted) setBatchStatus('Stopped; check the log before retrying.'); }
            finally { if (batch.current === aborter) batch.current = null; }
        })();
    };

    const runAction = (fn: () => void, removesItem = false) => {
        controller.game.triggerHaptic(16);
        if (removesItem) closePopover();
        fn();
    };

    return (
        <section
            className="command-tree-branch terminal-inline-popover mobile-terminal-picker mobile-terminal-shop-picker"
            aria-label="Shop"
            data-command-tree-persistent-shop
        >
            <header className="mobile-terminal-picker-header">
                <div className="mobile-terminal-picker-title-wrap">
                    <strong style={{ color: '#eab308' }}>Shop</strong>
                    <span className="mobile-terminal-picker-status">{shop.keeperName || 'Shopkeeper'}</span>
                </div>
                <button type="button" className="shop-sell-loot" disabled={cargoBusy || Boolean(shopPendingCommand)} onClick={sellMountLoot}>{cargoBusy ? 'Selling' : 'Sell loot'}</button>
            </header>
            {cargoStatus && <div className="shop-cargo-status" role="status">{cargoStatus}</div>}
            {batchStatus && <div className="shop-cargo-status" role="status">{batchStatus}</div>}

            {tab === 'stock' && catalog.categories && catalog.categories.length > 1 && (
                <div className="mobile-terminal-group-tabs" role="tablist" aria-label="Shop categories">
                    {catalog.categories.map(cat => (
                        <button
                            key={cat.id}
                            type="button"
                            role="tab"
                            aria-selected={catalog.category === cat.id}
                            className={`mobile-terminal-group-tab${catalog.category === cat.id ? ' is-active' : ''}`}
                            onClick={() => catalog.selectCategory(cat.id)}
                        >
                            {cat.label}
                        </button>
                    ))}
                </div>
            )}

            <div className="mobile-terminal-col mobile-terminal-col-targets" style={{ flex: '1 1 0', minHeight: 0 }}>
                <div className={`mobile-terminal-col-hdr mobile-terminal-shop-right-hdr${tab === 'stock' ? ' is-shop' : ' is-inv'}`}>
                    <span>{tab === 'stock' ? 'Shop Stock' : 'Your Inventory'}</span>
                    <input
                        type="search"
                        className="mobile-terminal-shop-search"
                        value={catalog.search}
                        onChange={e => catalog.setSearch(e.target.value)}
                        placeholder="> filter…"
                        aria-label="Filter items"
                    />
                </div>

                {shop.compareFirst && (
                    <div className="mobile-terminal-shop-compare">
                        <span>Compare #{shop.compareFirst.num} {shop.compareFirst.name} with…</span>
                        <button type="button" onClick={() => shop.setCompareFirst(null)}>×</button>
                    </div>
                )}

                <div className="mobile-terminal-col-body">
                    {tab === 'stock' ? (
                        catalog.items.length > 0 ? catalog.items.map(item => {
                            const isCmp = shop.compareFirst?.num === item.num;
                            const isSelected = selection.some(target => target.kind === 'stock' && target.item.num === item.num);
                            const qty = getShopProductCount(item.name);
                            return (
                                <button
                                    key={item.num}
                                    type="button"
                                    className={`mobile-terminal-row mobile-terminal-shop-row${isCmp || isSelected ? ' is-selected' : ''}`}
                                    disabled={targets.disabled}
                                    onClick={event => {
                                        if (shop.compareFirst) {
                                            runAction(() => shop.runStockAction('compare', item));
                                            return;
                                        }
                                        openPopover({ kind: 'stock', item }, event.currentTarget);
                                    }}
                                >
                                    <span className="mobile-terminal-shop-left">
                                        <span className="mobile-terminal-shop-num">#{item.num}</span>
                                        <span className="mobile-terminal-shop-name">{item.name}</span>
                                    </span>
                                    <span className="mobile-terminal-shop-meta">
                                        {qty > 1 && <span className="mobile-terminal-shop-qty">{qty}x</span>}
                                        <span className="mobile-terminal-shop-price">{renderRetroCoinPrice(item.price)}</span>
                                    </span>
                                </button>
                            );
                        }) : (
                            <div className="mobile-terminal-empty">
                                {shop.stockPending ? 'Loading stock…' : query ? 'No matching stock.' : 'No stock listed.'}
                            </div>
                        )
                    ) : (
                        <>
                            {showMountLootTarget && (
                                <button
                                    type="button"
                                    className="mobile-terminal-row mobile-terminal-shop-row"
                                    disabled={targets.disabled || cargoBusy}
                                    onClick={() => {
                                        controller.game.triggerHaptic(16);
                                        sellMountLoot();
                                    }}
                                >
                                    <span className="mobile-terminal-shop-left">
                                        <span className="mobile-terminal-shop-name" style={{ color: '#f5e6b3' }}>
                                            {cargoBusy ? 'Selling mount loot…' : 'Mount loot'}
                                        </span>
                                    </span>
                                    <span className="mobile-terminal-shop-qty">mount</span>
                                </button>
                            )}
                            {filteredInventory.length > 0 ? filteredInventory.map(entry => {
                                const isSelected = selection.some(target => target.kind === 'inventory' && target.entry.id === entry.id);
                                return (
                                    <button
                                        key={entry.id}
                                        type="button"
                                        className={`mobile-terminal-row mobile-terminal-shop-row${isSelected ? ' is-selected' : ''}`}
                                        disabled={targets.disabled}
                                        onClick={event => {
                                            if (shop.compareFirst) {
                                                runAction(() => shop.tryCompare(entry));
                                                return;
                                            }
                                            openPopover({ kind: 'inventory', entry }, event.currentTarget);
                                        }}
                                    >
                                        <span className="mobile-terminal-shop-left">
                                            <span className="mobile-terminal-shop-name">{entry.label}</span>
                                        </span>
                                        {entry.group === 'worn' && <span className="mobile-terminal-shop-qty">worn</span>}
                                    </button>
                                );
                            }) : (
                                <div className="mobile-terminal-empty">
                                    {query ? 'No matching items.' : 'No carried items available.'}
                                </div>
                            )}
                        </>
                    )}
                </div>
            </div>

            {(shopPendingCommand || shopCompletedCommand) && (
                <div ref={resultsRef} className="pinned-gear-results mobile-terminal-shop-results" aria-label="Shop action output">
                    <div className="pinned-gear-result">
                        <div className="pinned-gear-result-command">{shopPendingCommand || shopCompletedCommand}</div>
                        {shopPendingCommand ? <div>Waiting for response.</div> : shopOutputLines.map((line, lineIndex) => {
                            const html = typeof line === 'string' ? line : (line.html || line.text || '');
                            return <div key={`${lineIndex}:${html}`} dangerouslySetInnerHTML={{ __html: sanitizeMumeHtml(html) }} />;
                        })}
                    </div>
                </div>
            )}

            {selection.length > 0 && <div className="mobile-gear-selection-actions" aria-label="Selected shop item actions">
                <button type="button" onClick={closePopover}>Clear ({selection.length})</button>
                {selection.length > 1 ? <><button type="button" disabled={Boolean(batch.current)} onClick={() => runBatch(tab === 'stock' ? 'buy' : 'sell')}>{tab === 'stock' ? 'Buy' : 'Sell'}</button>{tab === 'inventory' && <button type="button" disabled={Boolean(batch.current)} onClick={() => runBatch('mend')}>Mend</button>}</>
                    : selection[0].kind === 'stock' ? <>
                        <button type="button" onClick={() => { const target = selection[0]; if (target.kind === 'stock') runAction(() => shop.runStockAction('buy', target.item), true); }}>Buy</button>
                        <button type="button" onClick={() => { const target = selection[0]; if (target.kind === 'stock') runAction(() => shop.runStockAction('show', target.item)); }}>Show</button>
                        <button type="button" onClick={() => { const target = selection[0]; if (target.kind === 'stock') runAction(() => shop.runStockAction('compare', target.item)); }}>Compare</button>
                    </> : <>{(['sell','value','mend'] as const).map(action => <button key={action} type="button" onClick={() => { const target = selection[0]; if (target.kind === 'inventory') runAction(() => shop.runInventoryAction(action, target.entry.context, target.entry.label), action === 'sell'); }}>{action}</button>)}</>}
            </div>}
        </section>
    );
};
