// @vitest-environment jsdom
/** @file useMobileTerminalGestures.filters.test.tsx - Suggested tiles open their own ability filter. */
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import type React from 'react';
import { useMobileTerminalGestures } from './useMobileTerminalGestures';
import { createButton } from '../utils/buttonFactory';
import { MOBILE_TERMINAL_ALL_FAMILIES, MOBILE_TERMINAL_TILES, createMobileTerminalTileButton } from '../utils/mobileTerminalDeck';
import type { SuggestedTerminalTile } from '../utils/mobileTerminalSuggested';
import { useUIStore } from '../stores/useUIStore';

// --- Suggested ability filters ---
const press = (coordinate: number) => ({
    currentTarget: document.createElement('button'), button: 0, pointerId: 1,
    clientX: coordinate, clientY: coordinate,
} as React.PointerEvent<HTMLButtonElement>);
afterEach(() => { cleanup(); vi.useRealTimers(); vi.unstubAllGlobals(); });
it('selects the food command under a held prediction gesture and executes it on release', () => {
    vi.useFakeTimers();
    vi.stubGlobal('requestAnimationFrame', vi.fn(() => 1));
    vi.stubGlobal('cancelAnimationFrame', vi.fn());
    const eat = createButton({ id: 'eat', label: 'Eat', command: 'eat %n', setId: 'items' });
    const drink = createButton({ id: 'drink', label: 'Drink', command: 'drink %n', setId: 'items' });
    const spec = MOBILE_TERMINAL_TILES.find(tile => tile.id === 'food')!;
    const base = { ...spec, commands: [eat, drink], button: createMobileTerminalTileButton(spec, [eat, drink]) };
    const tile: SuggestedTerminalTile = { ...base, suggestedKey: 'sug-food', suggestedLabel: 'Food', suggestedAccent: '', suggestedCommand: eat };
    const picker = document.createElement('div'); picker.className = 'mobile-terminal-picker';
    const verb = document.createElement('button'); verb.dataset.terminalVerb = drink.command; picker.append(verb);
    Object.defineProperty(document, 'elementFromPoint', { configurable: true, value: () => verb });
    const execute = vi.fn();
    const { result } = renderHook(() => useMobileTerminalGestures({ tiles: [base], getSwipeCommand: () => null,
        getTileTargets: () => [], getValidTargetsForCommand: () => [], onExecuteQuick: execute, onExecutePair: vi.fn(), haptic: vi.fn() }));
    act(() => result.current.handlers(tile, { scrollable: true }).onPointerDown(press(0)));
    act(() => vi.advanceTimersByTime(260));
    const pointer = (type: string) => Object.assign(new Event(type), { pointerId: 1, clientX: 20, clientY: 20 });
    act(() => window.dispatchEvent(pointer('pointermove')));
    expect(result.current.selectedCommand?.command).toBe(drink.command);
    act(() => window.dispatchEvent(pointer('pointerup')));
    expect(execute).toHaveBeenCalledWith(drink, expect.anything(), 'food');
});
it('switches food commands after the held finger crosses an incompatible target', () => {
    vi.useFakeTimers();
    vi.stubGlobal('requestAnimationFrame', vi.fn(() => 1));
    vi.stubGlobal('cancelAnimationFrame', vi.fn());
    const eat = createButton({ id: 'eat', label: 'Eat', command: 'eat %n', setId: 'items' });
    const drink = createButton({ id: 'drink', label: 'Drink', command: 'drink %n', setId: 'items' });
    const apple = { id: 'apple', label: 'apple', keyword: 'apple', context: 'apple', category: 'cat-inventory-object', group: 'inventory' as const, scope: 'self' as const };
    const spec = MOBILE_TERMINAL_TILES.find(tile => tile.id === 'food')!;
    const base = { ...spec, commands: [eat, drink], button: createMobileTerminalTileButton(spec, [eat, drink]) };
    const tile: SuggestedTerminalTile = { ...base, suggestedKey: 'sug-food', suggestedLabel: 'Food', suggestedAccent: '', suggestedCommand: eat };
    const picker = document.createElement('div'); picker.className = 'mobile-terminal-picker';
    const target = document.createElement('button'); target.dataset.terminalTarget = apple.id; picker.append(target);
    const verb = document.createElement('button'); verb.dataset.terminalVerb = drink.command; picker.append(verb);
    let hit: Element = target;
    Object.defineProperty(document, 'elementFromPoint', { configurable: true, value: () => hit });
    const { result } = renderHook(() => useMobileTerminalGestures({ tiles: [base], getSwipeCommand: () => null,
        getTileTargets: () => [apple], getValidTargetsForCommand: (_, cmd) => cmd.command === eat.command ? [apple] : [],
        onExecuteQuick: vi.fn(), onExecutePair: vi.fn(), haptic: vi.fn() }));
    act(() => result.current.handlers(tile, { scrollable: true }).onPointerDown(press(0)));
    act(() => vi.advanceTimersByTime(260));
    const move = () => window.dispatchEvent(Object.assign(new Event('pointermove'), { pointerId: 1, clientX: 20, clientY: 20 }));
    act(move);
    expect(result.current.selectedTarget?.id).toBe('apple');
    hit = verb;
    act(move);
    expect(result.current.selectedCommand?.command).toBe(drink.command);
    expect(result.current.selectedTarget).toBeNull();
});
it('scrolls predictions when dragging food before the hold opens', () => {
    vi.useFakeTimers();
    const eat = createButton({ id: 'eat', label: 'Eat', command: 'eat %n', setId: 'items' });
    const spec = MOBILE_TERMINAL_TILES.find(tile => tile.id === 'food')!;
    const base = { ...spec, commands: [eat], button: createMobileTerminalTileButton(spec, [eat]) };
    const tile: SuggestedTerminalTile = { ...base, suggestedKey: 'sug-food', suggestedLabel: 'Food', suggestedAccent: '', suggestedCommand: eat };
    const strip = document.createElement('div'); strip.className = 'mobile-terminal-prediction-scroll'; strip.scrollLeft = 100;
    const button = document.createElement('button'); strip.append(button);
    const execute = vi.fn();
    const { result } = renderHook(() => useMobileTerminalGestures({ tiles: [base], getSwipeCommand: () => null,
        getTileTargets: () => [], getValidTargetsForCommand: () => [], onExecuteQuick: execute, onExecutePair: vi.fn(), haptic: vi.fn() }));
    act(() => result.current.handlers(tile, { scrollable: true }).onPointerDown({ ...press(0), currentTarget: button }));
    act(() => window.dispatchEvent(Object.assign(new Event('pointermove'), { pointerId: 1, clientX: 30, clientY: 0 })));
    expect(strip.scrollLeft).toBe(70);
    act(() => window.dispatchEvent(Object.assign(new Event('pointerup'), { pointerId: 1, clientX: 30, clientY: 0 })));
    expect(execute).not.toHaveBeenCalled();
});
it('keeps the selected entity targeted when releasing a held ability', () => {
    vi.useFakeTimers();
    const cmd = createButton({ id: 'missile', label: 'Magic missile', command: "cast 'magic missile' %n", setId: 'Mage' });
    const spec = MOBILE_TERMINAL_TILES.find(tile => tile.id === 'spells')!;
    const base = { ...spec, commands: [cmd], button: createMobileTerminalTileButton(spec, [cmd]) };
    const tile: SuggestedTerminalTile = { ...base, suggestedKey: 'fixed-damage', suggestedLabel: 'Damage', suggestedAccent: '', suggestedCommand: cmd };
    const target = { id:'orc', label:'an orc', context:'orc', keyword:'orc', category:'cat-enemy', group:'npcs' as const, scope:'room' as const };
    useUIStore.setState({ selectedTarget: { id:'orc', context:'orc', category:'cat-enemy' } });
    const picker = document.createElement('div'); picker.className = 'mobile-terminal-picker';
    Object.defineProperty(document, 'elementFromPoint', { configurable:true, value:() => picker });
    const pair = vi.fn();
    const { result } = renderHook(() => useMobileTerminalGestures({ tiles:[base], getSwipeCommand:() => null,
        getTileTargets:() => [target], getValidTargetsForCommand:() => [target], onExecuteQuick:vi.fn(), onExecutePair:pair, haptic:vi.fn() }));
    act(() => result.current.handlers(tile).onPointerDown(press(0)));
    act(() => vi.advanceTimersByTime(260));
    act(() => window.dispatchEvent(Object.assign(new Event('pointerup'), { pointerId:1, clientX:0, clientY:0 })));
    expect(pair).toHaveBeenCalledWith(cmd, target, expect.anything());
    useUIStore.setState({ selectedTarget: null });
});
it('retains a prediction target when holding and releasing its button', () => {
    vi.useFakeTimers();
    const cmd = createButton({ id:'prediction-drain-corpse', label:'Drain', command:'drain %n', setId:'trait-corpse' });
    const spec = MOBILE_TERMINAL_ALL_FAMILIES.find(tile => tile.id === 'loot')!;
    const target = { id:'corpse', label:'a corpse', context:'corpse', keyword:'corpse', category:'cat-corpse', group:'objects' as const, scope:'room' as const };
    const base = { ...spec, commands:[cmd], button:createMobileTerminalTileButton(spec, [cmd]) };
    const tile: SuggestedTerminalTile = { ...base, suggestedKey:'sug-drain', suggestedLabel:'Drain', suggestedAccent:'', suggestedCommand:cmd, suggestedTarget:target };
    const picker = document.createElement('div'); picker.className = 'mobile-terminal-picker';
    Object.defineProperty(document, 'elementFromPoint', { configurable:true, value:() => picker });
    const pair = vi.fn();
    const { result } = renderHook(() => useMobileTerminalGestures({ tiles:[base], getSwipeCommand:() => null,
        getTileTargets:() => [target], getValidTargetsForCommand:() => [target], onExecuteQuick:vi.fn(), onExecutePair:pair, haptic:vi.fn() }));
    act(() => result.current.handlers(tile).onPointerDown(press(0)));
    act(() => vi.advanceTimersByTime(260));
    act(() => window.dispatchEvent(Object.assign(new Event('pointerup'), { pointerId:1, clientX:0, clientY:0 })));
    expect(pair).toHaveBeenCalledWith(cmd, target, expect.anything());
});
it('tracks a held finger over mount grid actions and opens cargo on release', () => {
    vi.useFakeTimers();
    vi.stubGlobal('requestAnimationFrame', vi.fn(() => 1));
    vi.stubGlobal('cancelAnimationFrame', vi.fn());
    const ride = createButton({id:'ride', label:'Ride', command:'ride', setId:'mount'});
    const lead = createButton({id:'lead', label:'Lead', command:'lead', setId:'mount'});
    const spec = MOBILE_TERMINAL_TILES.find(tile => tile.id === 'mount')!;
    const tile = {...spec, commands:[ride, lead], button:createMobileTerminalTileButton(spec, [ride, lead])};
    const picker = document.createElement('div'); picker.className = 'mobile-terminal-picker';
    const verb = document.createElement('button'); verb.dataset.terminalVerb = 'lead'; picker.append(verb);
    const cargo = document.createElement('button'); cargo.dataset.terminalCargo = 'true'; picker.append(cargo);
    const click = vi.fn(); cargo.addEventListener('click', click);
    let hit: Element = verb;
    Object.defineProperty(document, 'elementFromPoint', { configurable:true, value:() => hit });
    const execute = vi.fn();
    const {result} = renderHook(() => useMobileTerminalGestures({tiles:[tile], getSwipeCommand:() => null,
        getTileTargets:() => [], getValidTargetsForCommand:() => [], onExecuteQuick:execute, onExecutePair:vi.fn(), haptic:vi.fn()}));
    act(() => result.current.handlers(tile).onPointerDown(press(0)));
    act(() => vi.advanceTimersByTime(260));
    const pointer = (type:string) => Object.assign(new Event(type), {pointerId:1,clientX:10,clientY:10});
    act(() => window.dispatchEvent(pointer('pointermove')));
    expect(result.current.hoveredCommand).toBe('lead');
    hit = cargo;
    act(() => window.dispatchEvent(pointer('pointermove')));
    expect(result.current.hoveredCommand).toBe('__mount_cargo__');
    act(() => window.dispatchEvent(pointer('pointerup')));
    expect(click).toHaveBeenCalledOnce();
    expect(execute).not.toHaveBeenCalled();
    expect(result.current.openTileId).toBe('mount');
});
it('cancels prediction actions when dragging but still opens the menu on hold', () => {
    vi.useFakeTimers();
    vi.stubGlobal('requestAnimationFrame', vi.fn(() => 1));
    vi.stubGlobal('cancelAnimationFrame', vi.fn());
    Object.defineProperty(document, 'elementFromPoint', { configurable:true, value:() => null });
    const cmd = createButton({id:'eat', label:'Eat', command:'eat', setId:'items'});
    const spec = MOBILE_TERMINAL_TILES.find(tile => tile.id === 'food')!;
    const base = {...spec, commands:[cmd], button:createMobileTerminalTileButton(spec, [cmd])};
    const tile: SuggestedTerminalTile = {...base, suggestedKey:'sug-food', suggestedLabel:'Food', suggestedAccent:'', suggestedCommand:cmd};
    const execute = vi.fn(), swipe = vi.fn();
    const {result} = renderHook(() => useMobileTerminalGestures({tiles:[base], getSwipeCommand:swipe, getTileTargets:() => [],
        getValidTargetsForCommand:() => [], onExecuteQuick:execute, onExecutePair:vi.fn(), haptic:vi.fn()}));
    const down = () => result.current.handlers(tile, {scrollable:true}).onPointerDown(press(0));
    const pointer = (type:string, x:number) => Object.assign(new Event(type), {pointerId:1, clientX:x, clientY:0});
    act(() => { down(); window.dispatchEvent(pointer('pointermove', 30)); window.dispatchEvent(pointer('pointerup', 30)); vi.advanceTimersByTime(300); });
    expect(execute).not.toHaveBeenCalled();
    expect(swipe).not.toHaveBeenCalled();
    expect(result.current.openTileId).toBeNull();
    act(() => { down(); vi.advanceTimersByTime(260); });
    expect(result.current.openTileId).toBe('food');
});
it.each([['fireball', 'damage'], ['armour', 'buffs'], ['cure light', 'heal'], ['sleep', 'control']])(
    'opens the %s suggestion in %s', (name, group) => {
        vi.useFakeTimers();
        const cmd = createButton({ id: name, label: name, command: `cast '${name}' %n`, setId: 'Mage' });
        const spec = MOBILE_TERMINAL_TILES.find(tile => tile.id === 'spells')!;
        const base = { ...spec, commands: [cmd], button: createMobileTerminalTileButton(spec, [cmd]) };
        const tile: SuggestedTerminalTile = { ...base, suggestedKey: `sug-${group}`, suggestedLabel: group, suggestedAccent: '', suggestedCommand: cmd };
        const { result } = renderHook(() => useMobileTerminalGestures({ tiles: [base], getSwipeCommand: () => null,
            getTileTargets: () => [], getValidTargetsForCommand: () => [], onExecuteQuick: vi.fn(), onExecutePair: vi.fn(), haptic: vi.fn() }));
        act(() => result.current.handlers(tile).onPointerDown(press(0)));
        act(() => vi.advanceTimersByTime(260));
        expect(result.current.activeGroupId).toBe(group);
        expect(result.current.selectedCommand?.command).toBe(cmd.command);
        act(() => result.current.setActiveGroupId('travel'));
        expect(result.current.activeGroupId).toBe('travel');
    },
);

it('keeps the held suggested tile’s actual tap and swipe bindings in its picker', () => {
    vi.useFakeTimers();
    const heal = createButton({ id: 'heal', label: 'Heal', command: "cast 'heal' %n", setId: 'Mage' });
    const cure = createButton({ id: 'cure', label: 'Cure Light', command: "cast 'cure light' %n", setId: 'Mage' });
    const spec = MOBILE_TERMINAL_TILES.find(tile => tile.id === 'spells')!;
    const base = { ...spec, commands: [heal, cure], button: { ...createMobileTerminalTileButton(spec, [heal, cure]), command: cure.command, swipeCommands: { up: heal.command } } };
    const tile: SuggestedTerminalTile = { ...base, button: { ...base.button, command: heal.command, swipeCommands: { right: cure.command } }, suggestedKey: 'fixed-heal', suggestedLabel: 'Heal', suggestedAccent: '', suggestedCommand: heal };
    const { result } = renderHook(() => useMobileTerminalGestures({ tiles: [base], getSwipeCommand: () => null,
        getTileTargets: () => [], getValidTargetsForCommand: () => [], onExecuteQuick: vi.fn(), onExecutePair: vi.fn(), haptic: vi.fn() }));
    act(() => result.current.handlers(tile).onPointerDown(press(0)));
    act(() => vi.advanceTimersByTime(260));
    expect(result.current.pickerTile?.button.command).toBe(heal.command);
    expect(result.current.pickerTile?.button.swipeCommands).toEqual({ right: cure.command });
});

it('does not execute a held command after entering edit mode', () => {
    vi.useFakeTimers();
    const cmd = createButton({ id: 'eat', label: 'Eat', command: 'eat', setId: 'items' });
    const spec = MOBILE_TERMINAL_TILES.find(tile => tile.id === 'food')!;
    const tile = { ...spec, commands: [cmd], button: createMobileTerminalTileButton(spec, [cmd]) };
    const execute = vi.fn();
    const { result } = renderHook(() => useMobileTerminalGestures({ tiles: [tile], getSwipeCommand: () => null,
        getTileTargets: () => [], getValidTargetsForCommand: () => [], onExecuteQuick: execute, onExecutePair: vi.fn(), haptic: vi.fn() }));
    act(() => result.current.handlers(tile).onPointerDown(press(0)));
    act(() => vi.advanceTimersByTime(260));
    act(() => { result.current.markRightHandFired(); result.current.closePicker(); });
    const release = Object.assign(new Event('pointerup'), { pointerId: 1, clientX: 0, clientY: 0 });
    act(() => window.dispatchEvent(release));
    expect(execute).not.toHaveBeenCalled();
});

it('shows an empty swipe direction and sends nothing on release', () => {
    vi.useFakeTimers();
    vi.stubGlobal('requestAnimationFrame', vi.fn(() => 1));
    vi.stubGlobal('cancelAnimationFrame', vi.fn());
    Object.defineProperty(document, 'elementFromPoint', { configurable: true, value: () => null });
    const cmd = createButton({ id: 'eat', label: 'Eat', command: 'eat', setId: 'items' });
    const spec = MOBILE_TERMINAL_TILES.find(tile => tile.id === 'food')!;
    const tile = { ...spec, commands: [cmd], button: createMobileTerminalTileButton(spec, [cmd]) };
    const execute = vi.fn();
    const { result } = renderHook(() => useMobileTerminalGestures({ tiles: [tile], getSwipeCommand: () => null,
        getTileTargets: () => [], getValidTargetsForCommand: () => [], onExecuteQuick: execute, onExecutePair: vi.fn(), haptic: vi.fn() }));
    act(() => result.current.handlers(tile).onPointerDown(press(0)));
    const pointer = (type: string) => Object.assign(new Event(type), { pointerId: 1, clientX: 30, clientY: 0 });
    act(() => window.dispatchEvent(pointer('pointermove')));
    expect(result.current.activeSwipe?.direction).toBe('right');
    expect(result.current.activeSwipe?.command).toBeNull();
    expect(result.current.activeSwipe?.showTargets).toBe(false);
    act(() => window.dispatchEvent(pointer('pointerup')));
    expect(execute).not.toHaveBeenCalled();
    expect(result.current.openTileId).toBeNull();
});

it('cancels when a held tile moves from a command to an empty grid cell', () => {
    vi.useFakeTimers();
    const cmd = createButton({ id: 'eat', label: 'Eat', command: 'eat', setId: 'items' });
    const spec = MOBILE_TERMINAL_TILES.find(tile => tile.id === 'food')!;
    const tile = { ...spec, commands: [cmd], button: createMobileTerminalTileButton(spec, [cmd]) };
    const execute = vi.fn();
    const picker = document.createElement('div'); picker.className = 'mobile-terminal-picker';
    const command = document.createElement('button'); command.dataset.terminalVerb = 'eat'; picker.append(command);
    const empty = document.createElement('div'); empty.className = 'mobile-terminal-swipe-empty'; picker.append(empty);
    let hit: Element = command;
    Object.defineProperty(document, 'elementFromPoint', { configurable: true, value: () => hit });
    const { result } = renderHook(() => useMobileTerminalGestures({ tiles: [tile], getSwipeCommand: () => null,
        getTileTargets: () => [], getValidTargetsForCommand: () => [], onExecuteQuick: execute, onExecutePair: vi.fn(), haptic: vi.fn() }));
    act(() => result.current.handlers(tile).onPointerDown(press(0)));
    act(() => vi.advanceTimersByTime(260));
    const pointer = (type: string) => Object.assign(new Event(type), { pointerId: 1, clientX: 10, clientY: 10 });
    act(() => window.dispatchEvent(pointer('pointermove')));
    hit = empty;
    act(() => window.dispatchEvent(pointer('pointerup')));
    expect(execute).not.toHaveBeenCalled();
});

it.each([['sug-food', true], ['fixed-food', false]])('applies a predicted target for %s: %s', (key, autoTarget) => {
    vi.useFakeTimers();
    const cmd = createButton({ id: 'eat', label: 'Eat', command: 'eat %n', setId: 'items' });
    const spec = MOBILE_TERMINAL_TILES.find(tile => tile.id === 'food')!;
    const base = { ...spec, commands: [cmd], button: createMobileTerminalTileButton(spec, [cmd]) };
    const target = { id: 'apple', label: 'apple', keyword: 'apple', context: 'apple', category: 'cat-inventory-object', group: 'inventory' as const, scope: 'self' as const };
    const tile: SuggestedTerminalTile = { ...base, suggestedKey: key, suggestedLabel: 'Food', suggestedAccent: '', suggestedCommand: cmd, suggestedTarget: target };
    const quick = vi.fn(), pair = vi.fn();
    const { result } = renderHook(() => useMobileTerminalGestures({ tiles: [base], getSwipeCommand: () => null,
        getTileTargets: () => [], getValidTargetsForCommand: () => [], onExecuteQuick: quick, onExecutePair: pair, haptic: vi.fn() }));
    act(() => result.current.handlers(tile).onPointerDown(press(0)));
    act(() => window.dispatchEvent(Object.assign(new Event('pointerup'), { pointerId: 1, clientX: 0, clientY: 0 })));
    expect(pair).toHaveBeenCalledTimes(autoTarget ? 1 : 0);
    expect(quick).toHaveBeenCalledTimes(autoTarget ? 0 : 1);
});

it('toggles the Take picker on hold and leaves it open on release', () => {
    vi.useFakeTimers();
    Object.defineProperty(document, 'elementFromPoint', {configurable:true, value:() => document.body});
    const cmd = createButton({id:'get',label:'Get',command:'get all',setId:'items'});
    const spec = MOBILE_TERMINAL_ALL_FAMILIES.find(tile => tile.id === 'take')!;
    const tile = {...spec,commands:[cmd],button:createMobileTerminalTileButton(spec,[cmd])};
    const execute = vi.fn();
    const {result} = renderHook(() => useMobileTerminalGestures({tiles:[tile],getSwipeCommand:() => null,
        getTileTargets:() => [],getValidTargetsForCommand:() => [],onExecuteQuick:execute,onExecutePair:vi.fn(),haptic:vi.fn()}));
    const down = () => result.current.handlers(tile).onPointerDown(press(0));
    const up = () => window.dispatchEvent(Object.assign(new Event('pointerup'),{pointerId:1,clientX:0,clientY:0}));
    act(() => {down(); vi.advanceTimersByTime(260);});
    act(up);
    expect(result.current.openTileId).toBe('take');
    expect(execute).not.toHaveBeenCalled();
    act(() => {down(); vi.advanceTimersByTime(260);});
    act(up);
    expect(result.current.openTileId).toBeNull();
    expect(execute).not.toHaveBeenCalled();
});
it('runs the Take sweep on a short tap instead of targeting one object', () => {
    vi.useFakeTimers();
    const cmd = createButton({id:'get',label:'Get',command:'get %n',setId:'items'});
    const spec = MOBILE_TERMINAL_ALL_FAMILIES.find(tile => tile.id === 'take')!;
    const tile = {...spec,commands:[cmd],button:createMobileTerminalTileButton(spec,[cmd]),suggestedKey:'sug-take',suggestedLabel:'Take',suggestedAccent:'',suggestedCommand:cmd,suggestedTarget:{id:'corpse',label:'corpse',context:'corpse',keyword:'corpse',category:'cat-corpse',group:'objects' as const,scope:'room' as const}};
    const quick = vi.fn(), pair = vi.fn();
    const {result} = renderHook(() => useMobileTerminalGestures({tiles:[tile],getSwipeCommand:() => null,getTileTargets:() => [],getValidTargetsForCommand:() => [],onExecuteQuick:quick,onExecutePair:pair,haptic:vi.fn()}));
    act(() => result.current.handlers(tile).onPointerDown(press(0)));
    act(() => window.dispatchEvent(Object.assign(new Event('pointerup'),{pointerId:1,clientX:0,clientY:0})));
    expect(quick.mock.calls[0][0].id).toBe('mobile-terminal-take-all');
    expect(pair).not.toHaveBeenCalled();
});
it('allows a swipe on the permanent Mount prediction', () => {
    vi.useFakeTimers();
    vi.stubGlobal('requestAnimationFrame', vi.fn(() => 1));
    vi.stubGlobal('cancelAnimationFrame', vi.fn());
    const ride = createButton({id:'ride',label:'Ride',command:'ride %n',setId:'Mounts'});
    const lead = createButton({id:'lead',label:'Lead',command:'lead',setId:'Mounts'});
    const spec = MOBILE_TERMINAL_ALL_FAMILIES.find(tile => tile.id === 'mount')!;
    const base = {...spec,commands:[ride,lead],button:createMobileTerminalTileButton(spec,[ride,lead])};
    const tile = {...base,suggestedKey:'sug-mount',suggestedLabel:'Mount',suggestedAccent:'green',suggestedCommand:ride};
    const execute = vi.fn();
    const {result} = renderHook(() => useMobileTerminalGestures({tiles:[base],getSwipeCommand:() => lead,getTileTargets:() => [],getValidTargetsForCommand:() => [],onExecuteQuick:execute,onExecutePair:vi.fn(),haptic:vi.fn()}));
    act(() => result.current.handlers(tile,{scrollable:false}).onPointerDown(press(50)));
    act(() => window.dispatchEvent(Object.assign(new Event('pointermove'),{pointerId:1,clientX:80,clientY:50})));
    expect(result.current.activeSwipe?.direction).toBe('right');
    act(() => window.dispatchEvent(Object.assign(new Event('pointerup'),{pointerId:1,clientX:80,clientY:50})));
    expect(execute.mock.calls[0][0].command).toBe('lead');
});
