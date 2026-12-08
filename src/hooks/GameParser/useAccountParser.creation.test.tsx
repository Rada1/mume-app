/** @file useAccountParser.creation.test.tsx — Refresh the account roster after character creation. */
// @vitest-environment jsdom
import React from 'react';
import { act, renderHook } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { useAccountParser } from './useAccountParser';
import type { AccountState, AccountStage, GameState } from '../../types';

it('keeps a wrapped creation question together and excludes the option prompt from prose', () => {
 const stageRef = {current:'character-creation' as AccountStage};
 const {result} = renderHook(() => {
  const [accountState,setAccountState] = React.useState<AccountState>({stage:'character-creation',characters:[],selectedCharacter:null});
  const parser = useAccountParser({accountState,setAccountState,accountStageRef:stageRef,gameState:'account',setGameState:vi.fn(),
   sendCommand:vi.fn(),executeCommandRef:{current:vi.fn()},isMobile:true,setIsPasswordMode:vi.fn(),captureStage:{current:'none'}});
  return {accountState,parser};
 });
 for (const line of ['Choose Your Archetype', 'What kind of character do you want to', 'Option, "back">', 'be?']) {
  act(() => result.current.parser.parseAccountLine(line));
 }
 expect(result.current.accountState.creationPrompt?.description).toBe('What kind of character do you want to\nbe?');
 expect(result.current.accountState.creationPrompt?.title).toBe('Option, "back">');
});

it('enters the game if a welcome arrives during a pending character list', () => {
 vi.useFakeTimers();
 try {
  const stageRef = {current:'login' as AccountStage};
  const {result} = renderHook(() => {
   const [accountState,setAccountState] = React.useState<AccountState>({stage:'login',characters:[],selectedCharacter:null});
   const [gameState,setGameState] = React.useState<GameState>('account');
   const parser = useAccountParser({accountState,setAccountState,accountStageRef:stageRef,gameState,setGameState,
    sendCommand:vi.fn(),executeCommandRef:{current:vi.fn()},isMobile:true,setIsPasswordMode:vi.fn(),captureStage:{current:'none'}});
   return {accountState,gameState,parser};
  });
  act(() => result.current.parser.parseAccountLine('Account>'));
  expect(result.current.accountState.isGathering).toBe(true);
  act(() => result.current.parser.parseAccountLine('Welcome to the land of Middle-earth'));
  expect(result.current.gameState).toBe('playing');
  expect(result.current.accountState.isGathering).toBe(false);
 } finally { vi.useRealTimers(); }
});

// --- Account roster refresh ---
it.each([true, false])('refreshes once after creation for mobile=%s', isMobile => {
 vi.useFakeTimers();
 try {
  const send = vi.fn();
  const stageRef = {current:'character-creation' as AccountStage};
  const {result} = renderHook(() => {
   const [accountState,setAccountState] = React.useState<AccountState>({stage:'character-creation',characters:[{name:'Old',race:'Elf',level:25,logon:'now',area:'Bree',rent:'free'}],selectedCharacter:null});
   const [gameState,setGameState] = React.useState<GameState>('account');
   const parser = useAccountParser({accountState,setAccountState,accountStageRef:stageRef,gameState,setGameState,
    sendCommand:vi.fn(),executeCommandRef:{current:send},isMobile,setIsPasswordMode:vi.fn(),captureStage:{current:'none'}});
   return {accountState,parser};
  });
  act(() => result.current.parser.parseAccountLine('Creation in progress'));
  act(() => result.current.parser.parseAccountLine('Account>'));
  act(() => vi.advanceTimersByTime(50));
  expect(send).toHaveBeenCalledExactlyOnceWith('list',true);
  act(() => result.current.parser.parseAccountLine('Old Elf Scout 25 now Bree free'));
  act(() => result.current.parser.parseAccountLine('Falathor Elf Scout 1 now Bree free'));
  act(() => result.current.parser.parseAccountLine('Account>'));
  expect(result.current.accountState.characters.map(character => character.name)).toEqual(['Old','Falathor']);
  act(() => vi.advanceTimersByTime(100));
  expect(send).toHaveBeenCalledOnce();
 } finally { vi.useRealTimers(); }
});

it('clears shared credentials at account and gameplay boundaries', () => {
 const setInput = vi.fn();
 const stageRef = {current:'login' as AccountStage};
 const {result} = renderHook(() => {
  const [accountState,setAccountState] = React.useState<AccountState>({stage:'login',characters:[],selectedCharacter:null});
  const [gameState,setGameState] = React.useState<GameState>('account');
  return useAccountParser({accountState,setAccountState,accountStageRef:stageRef,gameState,setGameState,
   sendCommand:vi.fn(),executeCommandRef:{current:vi.fn()},isMobile:false,setIsPasswordMode:vi.fn(),captureStage:{current:'none'},rememberLogin:true,loginPassword:'test-only',setInput});
 });
 act(() => result.current.parseAccountLine('Password:'));
 expect(setInput).toHaveBeenLastCalledWith('test-only');
 act(() => result.current.parseAccountLine('Account>'));
 expect(setInput).toHaveBeenLastCalledWith('');
 act(() => result.current.parseAccountLine('Welcome to the land of Middle-earth'));
 expect(setInput).toHaveBeenLastCalledWith('');
});

it('keeps subrace prose on the confirmation and resets context at Your Character', () => {
 const stageRef = {current:'character-creation' as AccountStage};
 const {result} = renderHook(() => {
  const [accountState,setAccountState] = React.useState<AccountState>({stage:'character-creation',characters:[],selectedCharacter:null});
  const parser = useAccountParser({accountState,setAccountState,accountStageRef:stageRef,gameState:'account',setGameState:vi.fn(),
   sendCommand:vi.fn(),executeCommandRef:{current:vi.fn()},isMobile:true,setIsPasswordMode:vi.fn(),captureStage:{current:'none'}});
  return {accountState,parser};
 });
 for (const line of ['Morruhk Orc', 'The Morruhk are a small tribe of Orcs.', ' * They feel empowered.', 'You will be a Morruhk Orc.']) {
  act(() => result.current.parser.parseAccountLine(line));
 }
 expect(result.current.accountState.creationPrompt?.description).toContain('The Morruhk are a small tribe of Orcs.');
 expect(result.current.accountState.creationPrompt?.description).toContain('* They feel empowered.');
 for (const line of ['Choose Your Name', 'Here are some suggestions:', 'Your Character', 'Name:        Urzamulg']) {
  act(() => result.current.parser.parseAccountLine(line));
 }
 const prompt = result.current.accountState.creationPrompt;
 expect(prompt?.sectionTitle).toBe('Your Character');
 expect(prompt?.description).toBe('Name:        Urzamulg');
});

it('selects the newly created character once the refreshed list arrives', () => {
 vi.useFakeTimers();
 try {
  const stageRef = {current:'character-creation' as AccountStage};
  const {result} = renderHook(() => {
   const [accountState,setAccountState] = React.useState<AccountState>({stage:'character-creation',characters:[],selectedCharacter:null});
   const parser = useAccountParser({accountState,setAccountState,accountStageRef:stageRef,gameState:'account',setGameState:vi.fn(),
    sendCommand:vi.fn(),executeCommandRef:{current:vi.fn()},isMobile:true,setIsPasswordMode:vi.fn(),captureStage:{current:'none'}});
   return {accountState,parser};
  });
  for (const line of ['Your Character', 'Name:        Urzamulg', 'Account>']) act(() => result.current.parser.parseAccountLine(line));
  expect(result.current.accountState.lastCreatedCharacterName).toBe('Urzamulg');
  act(() => result.current.parser.parseAccountLine('Urzamulg  Orc  Mor  1  now  Mordor  free'));
  expect(result.current.accountState.selectedCharacter?.name).toBe('Urzamulg');
  expect(result.current.accountState.lastCreatedCharacterName).toBeUndefined();
 } finally { vi.useRealTimers(); }
});
