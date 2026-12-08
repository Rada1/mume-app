/** @file ShopLogText.tsx — Gives shop names and prices distinct emphasis while keeping stock counts subdued. */
import React from 'react';
import type { ShopLogTextProps } from '../../types';
import { ItemConditionText } from './ItemConditionText';
import { parseEnglishNumber } from '../../utils/gameUtils';
import { renderRetroCoinPrice } from '../Shop/ShopItemGroup';
import './ShopLogText.css';

// --- Render Section ---
export const ShopLogText: React.FC<ShopLogTextProps> = ({ line, itemContent }) => <span className={`shop-log-row${line.number && line.item ? ' shop-log-stock' : ''}`}>
    {line.number && <span className="shop-log-muted shop-log-number">#{line.number.trim().replace(/\.$/, '')}</span>}
    {line.item && <span className="shop-log-name">{itemContent ?? <ItemConditionText content={line.item} />}</span>}
    {line.quantity && <span className="shop-log-muted shop-log-quantity">x{parseEnglishNumber(line.quantity.trim())}</span>}
    {!line.number && line.connector && <span className="shop-log-muted shop-log-connector">{line.connector}</span>}
    {line.price && <span className="shop-log-price">{renderRetroCoinPrice(line.price)}</span>}
    {line.metadata && <span className="shop-log-muted shop-log-metadata">{line.metadata}</span>}
</span>;
