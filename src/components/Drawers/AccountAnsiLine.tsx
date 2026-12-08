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
}

export const AccountAnsiLine: React.FC<AccountAnsiLineProps> = ({ line, className = 'char-data-line', inline = false }) => {
    const html = React.useMemo(() => sanitizeMumeHtml(ansiConvert.toHtml(line)), [line]);
    return React.createElement(inline ? 'span' : 'div', { className, dangerouslySetInnerHTML: { __html: html } });
};
