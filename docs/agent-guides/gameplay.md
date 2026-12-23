# Gameplay

Enemy encounter music uses `useEnemyEncounterMusic.ts` and `EnemyEncounterMusic.ts`: confirmed GMCP enemy players start the resumable `pvp.mp3` track, which holds for five seconds after the last enemy leaves and fades out. NPCs do not trigger it. The Sound settings provide a separate toggle and volume; master and music volumes still apply.

## MUME 2.0 experiment

Settings → General → Experiments → MUME 2.0 uses a dedicated full-screen shell during live player gameplay. `MumeTwoMode.tsx` stacks the live map and room in the left column alongside a persistent event log, with a full-width command bar below. `useMumeTwoScene.ts` projects existing room, exit, target, and message state. The room pane shows weather, exits, people, objects, and their observed descriptions; speech, social actions, combat, and movement remain in the event log. `useMumeTwoRoomChanges.ts` compares settled snapshots within the current room for arrival and departure cues. The event log follows the message store history, while the transcript retains the unfiltered output. Manual server viewers reveal the transcript automatically.

## Inline Action Model

MUME 2.0 room targets open shared quick actions in a floating panel on the right. The scene owns requests marked with `sceneInlineTarget` and shows full inspection replies in the same panel. Keep those requests out of the floating target workspace and match captured replies to the inspection command.
Communication choices in the input suggestion panel enter the shared Parley composer through `src/hooks/useCommunicationSuggestionComposer.ts`. The command bar chat icon opens the same `ParleyChannelChip` channel and recipient picker; the Social tile uses three mobile columns for themes, socials and targets, and Group commands remain available under Interact. Channel and recipient belong to Parley state; the editable input contains only message text. Directed channels open the existing recipient picker when no recipient is selected. Do not create generic inline argument chips for these communication choices.

On desktop, the command-bar Parley chip opens a horizontal channel row above the input and opens the single Chat history in `ClientPanelStack.tsx`. Directed channels open their recipient list above the row. `ParleyHistory.tsx` filters the transcript by channel, and replies return to the command-bar composer. Mobile and other Parley pickers retain their existing layout.

The game calendar accepts pre-login MSSP Telnet status through `src/utils/telnet/msspTime.ts` and `onMsspTime` in the GMCP handler bundle. Use the epoch clock as fallback and keep manual time/clock and Event.Sun calibration; do not send `time` during login. MSSP has hour precision and uses zero-based game days.

Panel snapshots load on demand through `src/stores/usePanelDataStore.ts` and `src/hooks/usePanelData.ts`. Skills require explicit session sync via `SkillsSyncPrompt`; inventory/equipment load when their sections open. Successful manual captures also satisfy readiness. Keep spectate captures isolated from player readiness, and do not add login snapshot requests. Requests are serialized to protect the shared capture pipeline.

Mobile login owns its private controlled field and submits literal raw responses through `useCommandController.ts`, never through game command middleware or command history. One response per server prompt sequence; a timeout offers a fresh connection, not a resend. New sockets reset protocol, text framing and queued text generations. Login diagnostics record only prompt type, sequence and send/timeout status. Login credential fields use distinct browser autofill identities from the gameplay command bar; clear the shared input on authentication completion and before gameplay renders.

Account character-entry restrictions are recognized before character-list parsing by `accountCharacterLoginNotice.ts` and displayed in guided and classic account views through `AccountCharacterNotice.tsx`. Preserve the server's wording and transcript entry; do not turn a wait message into a character row or infer a countdown from it.

Account-menu Info, Practice, Time, Link, and Lag reports share `accountCaptureQueue.ts`: send one request at a time, capture through `Account>`, and keep only the latest queued selection. Results must match the selected character and report; captured pagers advance with raw Return. A delayed response shows feedback without assigning a later response to the wrong request.

Preserve the server pager preference at login. `src/hooks/GameParser/useGameplayPager.ts` sends raw Return for active panel snapshots and silent captures; pager prompts must be intercepted before game-prompt boundary handling. Manual and snooped viewers stay interactive. Do not wrap captures in `change page off/simple` commands.
`useGameplayPagerStore.ts` tracks the player's active viewer until the real game prompt. `CaptureMiddleware.ts` must preserve capture buffers and pending flags for manual viewer Return/back/redisplay/quit/view controls, so continuing a paged practice list does not publish a partial skills snapshot.
Button/UI-origin commands carry pager auto-advance ownership from `useCommandController.ts` through `useCommandExecutor.ts` to `useGameplayPagerStore.ts`. Advance their viewers with raw Return until the final prompt; typed input stays interactive, and snooped viewers never auto-advance.

Opening the shop requests stock and a silent tracked `info %g` balance check through the panel snapshot queue. Reopening its dropdown checks gold again; buy/sell/mend responses refresh gold before stock. Gear sections start collapsed; shop transactions invalidate inventory readiness, refreshing immediately only if its subsection is visible and otherwise on the next subsection open.

Shop commands use the shared trait action header and syntax rows through `src/hooks/useCommandShopActions.ts`. Buy quantities reset on selection and are bounded by stock/server limits; `src/utils/shopPurchaseUtils.ts` calculates normalized coin totals, shown as upper estimates for grouped stock.

Inline log actions must always follow:

```text
inline entity -> category -> traits -> buttons
```

Categories classify entities and own default trait IDs. Traits own button IDs. Do not attach buttons or button sets directly to categories; legacy `inline-*` IDs are compatibility aliases during migration.
Give recipient rows in both command-tree and gear transfer menus use each target's category color through `useCommandTargetSelection.colorFor`. Communication text shares the sent-command background highlight, while its wrapper must remain fully opaque so nested ANSI and entity colors are not dimmed.

`src/components/Popovers/StandardMenu/InlineContainerGetAction.tsx` adds an optional Contents selector to Get on container targets. It loads contents with a silent tracked `look in`, always offers All, maps that choice to `get all from <container>`, and maps item choices to `get <item> <container>`. Container targets use this selector instead of a separate G/All action; worn containers also expose Get.

Inline container targets keep Look in the normal Examine trait. Its optional In toggle sends `look in <container>`; with the toggle off, Look sends `look <container>`.

## Shaper Mode
Shaper Mode is a privileged concept-building workspace, not a normal player-facing client mode. Keep its domain model, validation, collaboration, and deploy logic under `src/shaper/` as headless logic with thin components. Its entry point must remain hidden unless `canAccessShaper()` allows access.
