/**
 * @file ShopItemGroup.tsx
 * @description Shop product row and its individual stock entries.
 */

import React from 'react';
import { ChevronRight } from 'lucide-react';
import type { ShopItem, ShopVariant } from '../../types';
import { getShopProductCount } from '../../utils/shopVariantParser';
import { ItemConditionText } from '../Messages/ItemConditionText';
import { formatMumePrice } from '../../utils/gameUtils';
import { CommandTreeObjectTargetLabel } from '../HUD/CommandTreeObjectTargetLabel';
import { useSettingsStore } from '../../stores/useSettingsStore';

export const renderRetroCoinPrice = (raw: string): React.ReactNode => {
    const formatted = formatMumePrice(raw);
    const parts = formatted.match(/\d+\s*(?:gold|silver|copper|lauren|celebs?|busc(?:a|i)?|g|s|c)\b/gi);
    if (!parts || parts.length === 0) return formatted;
    return parts.map((part, index) => {
        const match = part.match(/^(\d+)\s*([a-z]+)/i);
        if (!match) return <React.Fragment key={index}>{index > 0 ? ' ' : ''}{part}</React.Fragment>;
        const [, amount, unit] = match;
        const lower = unit.toLowerCase();
        const code = lower.startsWith('g') || lower.startsWith('l') ? 'g'
            : lower.startsWith('s') || lower.startsWith('ce') ? 's'
            : 'c';
        return (
            <React.Fragment key={index}>
                {index > 0 ? ' ' : ''}
                <span className={`shop-coin-${code}`}>{amount}{code}</span>
            </React.Fragment>
        );
    });
};

type ShopItemGroupProps = {
    item: ShopItem;
    variants?: ShopVariant[];
    expanded: boolean;
    loading: boolean;
    selectedNum: number | null;
    selectedNums?: number[];
    compareNum: number | null;
    targeting: boolean;
    selectOnRelease?: boolean;
    selectOnClick?: boolean;
    compact?: boolean;
    objectColorTargets?: boolean;
    showInspect?: boolean;
    onSelect: (item: ShopItem) => void;
    onToggle: (num: number) => void;
    onInspect: (num: number) => void;
};

// --- Render Section ---
export const ShopItemGroup: React.FC<ShopItemGroupProps> = ({
    item, variants, expanded, loading, selectedNum, selectedNums, compareNum, targeting, selectOnRelease = false, compact = false, objectColorTargets = false,
    onSelect, onToggle, onInspect, selectOnClick = false, showInspect = true
}) => {
    const isRetro = useSettingsStore(s => s.isRetroMode && s.theme === 'dark' && !s.isClassicMode);
    const count = getShopProductCount(item.name);
    const stock = variants?.length || count;
    const variantName = count ? item.name.replace(/^\S+\s+/, '') : item.name;

    return (
        <div className={`shop-product-group${expanded ? ' expanded' : ''}`}>
            <div className={`shop-item-row${(selectedNums ? selectedNums.includes(item.num) : selectedNum === item.num) ? ' selected' : ''}${targeting ? ' targeting' : ''}${compareNum === item.num ? ' compare-selected' : ''}`}
                data-menu-item={selectOnClick ? 'true' : undefined} role={selectOnClick ? 'button' : undefined} tabIndex={selectOnClick ? 0 : undefined}
                onClick={selectOnClick ? () => onSelect(item) : undefined}
                onKeyDown={event => { if (selectOnClick && event.target === event.currentTarget && ['Enter', ' '].includes(event.key)) { event.preventDefault(); event.currentTarget.click(); } }}
                data-shop-target-value={selectOnRelease ? item.num : undefined}
                onPointerDown={event => {
                    if (selectOnClick) return;
                    if (selectOnRelease) event.stopPropagation();
                    else onSelect(item);
                }}
                onPointerUp={event => {
                    if (selectOnClick || !selectOnRelease) return;
                    event.stopPropagation();
                    onSelect(item);
                }}>
                <span className="shop-item-num">{isRetro ? `#${item.num}` : `${item.num}.`}</span>
                <span className="shop-item-name" title={compact ? `${variantName}${item.vnum ? ` <${item.vnum}>` : ''}` : undefined}>{objectColorTargets
                    ? <CommandTreeObjectTargetLabel label={variantName} location="room"><ItemConditionText content={variantName} /></CommandTreeObjectTargetLabel>
                    : <ItemConditionText content={variantName} />}{count && !compact && <small className="shop-stock-count">{count} in stock</small>}</span>
                {count && compact && <button type="button" className="shop-stock-inline" aria-expanded={expanded}
                    aria-label={`${expanded ? 'Hide' : 'Show'} ${count} in stock for ${variantName}`}
                    onPointerDown={event => event.stopPropagation()}
                    onPointerUp={event => event.stopPropagation()}
                    onClick={event => { event.stopPropagation(); onToggle(item.num); }}>
                    <span className="shop-stock-inline-count">{count}</span><span>in stock</span><ChevronRight size={10} aria-hidden="true" />
                </button>}
                {item.vnum && <span className="shop-item-vnum">&lt;{item.vnum}&gt;</span>}
                <span className="shop-item-price" title={item.price}>{isRetro ? renderRetroCoinPrice(item.price) : formatMumePrice(item.price)}</span>
            </div>
            {count && !compact && <div className="shop-product-expand-bar">
                <button type="button" className="shop-product-expand" aria-expanded={expanded}
                    onPointerDown={event => event.stopPropagation()} onClick={() => onToggle(item.num)}>
                    {expanded ? '▾ Hide stock' : `▸ Show ${stock} in stock`}
                </button>
                {expanded && <span className="shop-product-command">&gt; {loading ? `listing ${item.num}…` : `list ${item.num}`}</span>}
            </div>}
            {expanded && <div className="shop-variant-list" aria-label={`${variantName} stock`}>
                {loading ? <div className="shop-variant-empty">Loading stock…</div>
                    : variants?.length ? variants.map((variant, index) => {
                        const variantItem: ShopItem = { num: variant.num, name: variant.condition ? `${variantName} (${variant.condition})` : variantName, price: variant.price };
                        return <div key={`${variant.num}-${index}`} className={`shop-variant-row${(selectedNums ? selectedNums.includes(variant.num) : selectedNum === variant.num) ? ' selected' : ''}`}
                            data-menu-item={selectOnClick ? 'true' : undefined} role={selectOnClick ? 'button' : undefined} tabIndex={selectOnClick ? 0 : undefined}
                            onClick={selectOnClick ? () => onSelect(variantItem) : undefined}
                            onKeyDown={event => { if (selectOnClick && event.target === event.currentTarget && ['Enter', ' '].includes(event.key)) { event.preventDefault(); event.currentTarget.click(); } }}
                            data-shop-target-value={selectOnRelease ? variant.num : undefined}
                            onPointerDown={event => {
                                if (selectOnClick) return;
                                if (selectOnRelease) event.stopPropagation();
                                else onSelect(variantItem);
                            }}
                            onPointerUp={event => {
                                if (selectOnClick || !selectOnRelease) return;
                                event.stopPropagation();
                                onSelect(variantItem);
                            }}>
                            <span className="shop-item-num">{isRetro ? `#${variant.num}` : `${variant.num}.`}</span>
                            <span className="shop-variant-condition">{objectColorTargets
                                ? <CommandTreeObjectTargetLabel label={variantName} location="room">{variant.condition || variantName}</CommandTreeObjectTargetLabel>
                                : variant.condition || variantName}</span>
                            <span className="shop-item-price" title={variant.price}>{isRetro ? renderRetroCoinPrice(variant.price) : formatMumePrice(variant.price)}</span>
                            {showInspect && <button type="button" className="shop-variant-inspect" onPointerDown={event => event.stopPropagation()}
                                onClick={event => { if (selectOnClick) event.stopPropagation(); onInspect(variant.num); }}>Inspect</button>}
                        </div>;
                    }) : <div className="shop-variant-empty">No individual items returned.</div>}
            </div>}
        </div>
    );
};
