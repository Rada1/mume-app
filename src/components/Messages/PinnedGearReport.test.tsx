// @vitest-environment jsdom
/** @file PinnedGearReport.test.tsx - Pinned server gear reports. */
import React from 'react';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { PinnedGearReport } from './PinnedGearReport';
import { usePinnedGearReportStore } from '../../stores/usePinnedGearReportStore';

const mocks = vi.hoisted(() => ({ request: vi.fn(), toggle: vi.fn(), execute: vi.fn(), inventory: null as null | Array<{id:string; text:string; html:string; isHeader?:boolean; isItem?:boolean}>, status:'ready', atShop:false, isMobile:true, selectedId:'', contents: {} as Record<string, Array<{id:string; text:string; isHeader?:boolean; isItem?:boolean}>>, entries: [] as Array<{id:string; label:string; context:string; keyword:string; category:string; group:string; scope:string}> }));
vi.mock('../../context/GameContext', () => ({ useUI: () => ({
    displayEqLines: [{ id: 'helm', text: 'a helmet', prefix: '<head> ', html: 'a helmet', isItem: true }],
    displayInventoryLines: mocks.inventory || [{ id: 'bread', text: 'some bread', html: 'some bread', isItem: true }, { id:'bag', text:'leather backpack', html:'leather backpack', isItem:true }],
}) }));
vi.mock('../../hooks/usePanelData', () => ({ usePanelData: () => ({ request: mocks.request, revision: 0, status: { equipment: 'ready', inventory: mocks.status } }) }));
vi.mock('../../hooks/useGearPanel', () => ({ useGearPanel: () => ({ containerContents:mocks.contents, expandedContainers:new Set(), toggleContainer:mocks.toggle, refreshContainer:vi.fn(), executeCommand:mocks.execute }) }));
vi.mock('../../hooks/useCommandTreeController', () => ({useCommandTreeController: () => ({shop:{atShop:mocks.atShop},entries:mocks.entries,activeState:{entityId:mocks.selectedId},actionGroups:[{buttons:[{id:'drop',label:'Drop',command:'drop %n'}]}],menuButtons:[],game:{viewport:{isMobile:mocks.isMobile},entities:{}},vitals:{},previewEntity:vi.fn()})}));
vi.mock('../../utils/actionUtils', () => ({isButtonValidForEntity: () => true}));
vi.mock('../HUD/CommandTreeAction', () => ({CommandTreeAction: ({button}:{button:{label:string}}) => <button>{button.label}</button>}));
vi.mock('../Drawers/LineItem', () => ({ LineItem: ({ line, onToggleExpand }: { line: { text: string; isItem?:boolean }, onToggleExpand?: () => void }) => <div><span className={line.isItem ? 'inline-btn' : undefined} data-action="menu">{line.text}</span>{line.text === 'leather backpack' && <button onClick={onToggleExpand}>Open container</button>}</div> }));

// --- Report switching ---
afterEach(() => { cleanup(); usePinnedGearReportStore.setState({ report:null, pending:null, results:{equipment:[],inventory:[]} }); mocks.request.mockClear(); mocks.execute.mockClear(); mocks.inventory = null; mocks.status = 'ready'; mocks.atShop = false; mocks.isMobile = true; mocks.selectedId = ''; mocks.entries = []; });
it('supports desktop multi-select and select all', () => {
    mocks.isMobile = false;
    mocks.inventory = [{id:'header',text:'You are carrying:',html:'You are carrying:',isHeader:true}, {id:'bread',text:'some bread',html:'some bread',isItem:true}, {id:'bag',text:'leather backpack',html:'leather backpack',isItem:true}];
    usePinnedGearReportStore.getState().toggle('inventory');
    render(<PinnedGearReport onLogClick={vi.fn()} />);
    fireEvent.click(screen.getByText('some bread'));
    fireEvent.click(screen.getByText('leather backpack'));
    expect(screen.getByRole('button', {name:'Clear (2)'})).toBeTruthy();
    fireEvent.click(screen.getByRole('button', {name:'(all)'}));
    expect(screen.queryByRole('button', {name:'Clear (2)'})).toBeNull();
});
it('opens container contents with the server header and returns to inventory', () => {
    mocks.contents = {};
    usePinnedGearReportStore.getState().toggle('inventory');
    const { rerender } = render(<PinnedGearReport onLogClick={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', {name:'Open container'}));
    expect(mocks.toggle).toHaveBeenCalled();
    expect(screen.getByRole('status').textContent).toContain('Loading');
    expect(screen.getByText('some bread')).toBeTruthy();
    mocks.contents = { bag:[{id:'header', text:'In your leather backpack (worn on back):', isHeader:true}, {id:'food', text:'some food', isItem:true}] };
    rerender(<PinnedGearReport onLogClick={vi.fn()} />);
    expect(screen.getByText('In your leather backpack (worn on back):')).toBeTruthy();
    expect(screen.getByText('some food')).toBeTruthy();
    expect(screen.queryByText('some bread')).toBeNull();
    fireEvent.click(screen.getByRole('button', {name:/Back/}));
    expect(screen.getByText('some bread')).toBeTruthy();
    mocks.contents = {};
});
it('selects multiple inventory items', () => {
    usePinnedGearReportStore.getState().toggle('inventory');
    const onLogClick = vi.fn();
    render(<PinnedGearReport onLogClick={onLogClick} />);
    const item = screen.getByText('some bread');
    fireEvent.click(item.parentElement!.parentElement!);
    fireEvent.click(screen.getByText('leather backpack'));
    expect(screen.getByRole('button', {name:'Clear (2)'})).toBeTruthy();
    expect(onLogClick).not.toHaveBeenCalled();
});
it('keeps the selected report visible and lets the user switch and dismiss it', () => {
    usePinnedGearReportStore.getState().toggle('equipment');
    render(<PinnedGearReport onLogClick={vi.fn()} />);
    expect(screen.getByText('a helmet')).toBeTruthy();
    expect(mocks.request).toHaveBeenCalledWith('equipment', true);
    usePinnedGearReportStore.getState().toggle('inventory');
    return screen.findByText('some bread').then(() => {
        expect(mocks.request).toHaveBeenCalledWith('inventory', true);
        fireEvent.click(screen.getByRole('button', { name: 'Close pinned gear' }));
        expect(screen.queryByLabelText('Pinned inventory')).toBeNull();
    });
});

it('shows item action responses below the report after the menu closes', () => {
    usePinnedGearReportStore.getState().toggle('inventory');
    render(<PinnedGearReport onLogClick={vi.fn()} />);
    act(() => { usePinnedGearReportStore.getState().beginAction('examine bread');
        usePinnedGearReportStore.getState().finishAction('examine bread', ['Fresh bread.']); });
    expect(screen.getByText('examine bread')).toBeTruthy();
    expect(screen.getByText('Fresh bread.')).toBeTruthy();
    act(() => { usePinnedGearReportStore.getState().beginAction('taste bread');
        usePinnedGearReportStore.getState().finishAction('taste bread', ['It tastes good.']); });
    expect(screen.queryByText('Fresh bread.')).toBeNull();
    expect(screen.getByText('It tastes good.')).toBeTruthy();
});
it('batches selected mail from a captured inventory report when readiness is idle', () => {
    mocks.inventory = [
        {id:'header',text:'You are carrying:',html:'You are carrying:',isHeader:true},
        {id:'mail1',text:'a chain mail hauberk',html:'a chain mail hauberk',isItem:true},
        {id:'mail2',text:'a pair of chain mail sleeves',html:'a pair of chain mail sleeves',isItem:true},
        {id:'boots',text:'a pair of soft leather boots',html:'a pair of soft leather boots',isItem:true},
        {id:'ring',text:'a ring',html:'a ring',isItem:true}
    ];
    mocks.status = 'idle'; mocks.selectedId = 'mail1';
    usePinnedGearReportStore.getState().toggle('inventory');
    render(<PinnedGearReport onLogClick={vi.fn()} />);
    fireEvent.click(screen.getByText('a chain mail hauberk'));
    fireEvent.click(screen.getByText('a pair of chain mail sleeves'));
    fireEvent.click(screen.getByText('a pair of soft leather boots'));
    fireEvent.click(screen.getByRole('button',{name:'Drop'}));
    expect(mocks.execute.mock.calls.map(call => call[0])).toEqual(['drop all.mail','drop boots']);
});
it('shows Give dropdown for selected inventory items and gives to chosen recipient', () => {
    mocks.entries = [{id:'npc-1',label:'A pack horse (job)',context:'horse',keyword:'horse',category:'cat-mount',group:'npcs',scope:'room'}];
    usePinnedGearReportStore.getState().toggle('inventory');
    render(<PinnedGearReport onLogClick={vi.fn()} />);
    fireEvent.click(screen.getByText('some bread'));
    fireEvent.click(screen.getByText('leather backpack'));
    fireEvent.click(screen.getByRole('button',{name:'Give'}));
    fireEvent.click(screen.getByRole('menuitem',{name:'A pack horse (job)'}));
    expect(mocks.execute.mock.calls.map(call => call[0])).toEqual(['give bread horse', 'give backpack horse']);
});
it('gives money with chosen currency, amount, and recipient from Inventory', () => {
    mocks.entries = [{id:'plr-1',label:'Bob',context:'bob',keyword:'bob',category:'cat-player',group:'players',scope:'room'}];
    usePinnedGearReportStore.getState().toggle('inventory');
    render(<PinnedGearReport onLogClick={vi.fn()} />);
    fireEvent.click(screen.getByRole('button',{name:'Money'}));
    fireEvent.click(screen.getByRole('button',{name:'Give'}));
    fireEvent.click(screen.getByRole('button',{name:'20'}));
    fireEvent.click(screen.getByRole('menuitem',{name:'Bob'}));
    expect(mocks.execute.mock.calls.map(call => call[0])).toEqual(['give 20 gold bob']);
});

it('offers shop actions for selected inventory only at a shop', () => {
    usePinnedGearReportStore.getState().toggle('inventory');
    const {rerender} = render(<PinnedGearReport onLogClick={vi.fn()} />);
    fireEvent.click(screen.getByText('some bread'));
    fireEvent.click(screen.getByText('leather backpack'));
    expect(screen.queryByRole('button',{name:'Sell'})).toBeNull();
    mocks.atShop = true;
    rerender(<PinnedGearReport onLogClick={vi.fn()} />);
    expect(screen.getByRole('button',{name:'Sell'})).toBeTruthy();
    expect(screen.getByRole('button',{name:'Mend'})).toBeTruthy();
    fireEvent.click(screen.getByRole('button',{name:'Value'}));
    expect(mocks.execute.mock.calls).toHaveLength(2);
    expect(mocks.execute.mock.calls.every(call => call[0].startsWith('value ') && !call[0].includes('all.'))).toBe(true);
});
it('selects and deselects every inventory row from the header', () => {
    mocks.inventory = [{id:'header',text:'You are carrying:',html:'You are carrying:',isHeader:true}, {id:'bread',text:'some bread',html:'some bread',isItem:true}, {id:'bag',text:'leather backpack',html:'leather backpack',isItem:true}];
    usePinnedGearReportStore.getState().toggle('inventory');
    render(<PinnedGearReport onLogClick={vi.fn()} />);
    fireEvent.click(screen.getByRole('button',{name:'(all)'}));
    expect(screen.getByRole('button',{name:'Clear (2)'})).toBeTruthy();
    fireEvent.click(screen.getByRole('button',{name:'(all)'}));
    expect(screen.queryByRole('button',{name:'Clear (2)'})).toBeNull();
});
