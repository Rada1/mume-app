// @vitest-environment jsdom
/** @file MobileTerminalStrip.test.tsx - Edit activation while another finger holds a tile. */
import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import type { useCommandTreeController } from '../../hooks/useCommandTreeController';
import { MobileTerminalStrip } from './MobileTerminalStrip';

// --- Secondary touch ---
it('activates Edit on a second touch without requiring a browser-generated click', () => {
    const edit = vi.fn();
    render(<MobileTerminalStrip controller={{} as ReturnType<typeof useCommandTreeController>} character="test" deckMode="suggested"
        onChangeDeckMode={vi.fn()} bindMode={false} editingTile={null} selectedSlot="center" onEnterBind={edit}
        onExitBind={vi.fn()} onBackToTiles={vi.fn()} onClearSlot={vi.fn()} onResetTile={vi.fn()} />);
    const button = screen.getByRole('button', { name: 'Edit tiles' });
    Object.defineProperty(document, 'elementFromPoint', { configurable: true, value: () => button });
    const dispatchPointer = (type: string) => {
        const event = new MouseEvent(type, { bubbles: true, button: 0, clientX: 10, clientY: 10 });
        Object.defineProperties(event, { pointerType: { value: 'touch' }, isPrimary: { value: false }, pointerId: { value: 2 } });
        fireEvent(button, event);
    };
    dispatchPointer('pointerdown');
    dispatchPointer('pointerup');
    expect(edit).toHaveBeenCalledTimes(1);
});
