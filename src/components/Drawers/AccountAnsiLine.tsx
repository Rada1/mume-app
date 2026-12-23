/**
 * @file AccountAnsiLine.tsx
 * @description Renders account capture lines while preserving MUME ANSI colors.
 */

import React from 'react';
import { ansiConvert } from '../../utils/ansi';
import { sanitizeMumeHtml } from '../../utils/securityUtils';

// --- Logic Section ---

interface AccountAnsiLineProps {
    line: string;
    className?: string;
    inline?: boolean;
    style?: React.CSSProperties;
}

export const AccountAnsiLine: React.FC<AccountAnsiLineProps> = ({ line, className = 'char-data-line', inline = false, style }) => {
    const html = React.useMemo(() => sanitizeMumeHtml(ansiConvert.toHtml(line)), [line]);
    return React.createElement(inline ? 'span' : 'div', { className, style, dangerouslySetInnerHTML: { __html: html } });
};
