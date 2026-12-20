// @vitest-environment jsdom
/** @file InlineCategoryTypography.test.tsx — Per-category typography settings. */
import React from 'react';
import { afterEach, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useSettingsStore } from '../../stores/useSettingsStore';
import { InlineCategoryTypography } from './InlineCategoryTypography';

// --- Logic Section ---
afterEach(() => { cleanup(); useSettingsStore.getState().setCategoryOverrides([]); });
it('updates styles independently and preserves category settings when resetting', () => {
    useSettingsStore.getState().setCategoryOverrides([{ id: 'cat-enemy', color: '#123456' }]);
    const Settings = () => {
        const overrides = useSettingsStore(state => state.categoryOverrides);
        const setOverrides = useSettingsStore(state => state.setCategoryOverrides);
        return <InlineCategoryTypography categoryId="cat-enemy" label="Enemy" kind="player" overrides={overrides} setOverrides={setOverrides} />;
    };
    render(<Settings />);
    fireEvent.change(screen.getByLabelText('Enemy bold'), { target: { value: 'on' } });
    fireEvent.change(screen.getByLabelText('Enemy italic'), { target: { value: 'off' } });
    expect(useSettingsStore.getState().categoryOverrides[0]).toMatchObject({ color: '#123456', bold: true, italic: false });
    expect(useSettingsStore.getState().inlineCategories[0]).toMatchObject({ bold: true, italic: false });
    fireEvent.change(screen.getByLabelText('Enemy bold'), { target: { value: 'default' } });
    expect(useSettingsStore.getState().categoryOverrides[0]).toMatchObject({ color: '#123456', italic: false });
    expect(useSettingsStore.getState().categoryOverrides[0].bold).toBeUndefined();
});
