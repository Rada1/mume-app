// @vitest-environment jsdom
/** @file CatalogInlineActions.test.tsx - Practice selections remain open after commands. */
import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { CatalogInlineActions } from './CatalogInlineActions';

afterEach(cleanup);
it('keeps practice actions open while sending practice and help commands', () => {
    const executeCommand = vi.fn(), close = vi.fn();
    render(<CatalogInlineActions state={{x:0,y:0,setId:'practice-skill',context:'bash'}} executeCommand={executeCommand} close={close}/>);
    fireEvent.click(screen.getByRole('menuitem', {name:'Practice'}));
    fireEvent.click(screen.getByRole('menuitem', {name:'Help'}));
    expect(executeCommand.mock.calls).toEqual([['practice bash'], ['help bash']]);
    expect(close).not.toHaveBeenCalled();
    expect(screen.getByRole('menu', {name:'Practice actions'})).toBeTruthy();
});
