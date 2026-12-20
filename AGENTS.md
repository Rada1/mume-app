# MUME client development

## 🧠 System Mental Model
The MUME Client is an **AI-Native, Hook-Driven Mobile Client** for the MUME MUD.
- **State First:** `GameContext.tsx` is the single source of truth for HP, Mana, Target, and Inventory.
- **Headless Logic:** Business logic (parsing, telnet, commands) MUST live in custom hooks (`src/hooks/`).
- **Thin UI:** Components are for rendering only. If you see logic in a component, refactor it into a hook.

## 🛠️ Essential AI Constraints (From ARCHITECTURE.md)
1.  **300-Line Mandate:** No file exceeds 300 lines. If it does, decompose it.
2.  **Zero-Any Policy:** Use `src/types/index.ts` for all interface definitions. Never use `any`.
3.  **Self-Explaining Code:** Every file requires a `@file` header and clear `// --- Logic Section ---` separators.

## Where to start

Read the relevant sections below for the area you change. The linked guides contain the project rules and behavior to preserve. Search them by filename or feature when work crosses areas.

- [File map](docs/agent-guides/file-map.md) lists entry points for UI, game logic, environment, audio, settings, mapping and tools.
- [Performance](docs/agent-guides/performance.md) covers theme and ANSI colors, command caches, hover, tutorials, viewport ownership, log scrolling, virtualization and map startup. Use [capture instructions](docs/client-performance-capture.md) for /perf.
- [Mapper and networking](docs/agent-guides/mapper-network.md) covers movement confirmation, room identity, GMCP, vitals and ordered text processing.
- [Gameplay](docs/agent-guides/gameplay.md) covers login, pager, panel captures, Parley, shops, containers, MUME 2.0 and Shaper access. Keep Shaper hidden unless canAccessShaper() allows access.
- [Panels](docs/agent-guides/panels.md) covers reports, loot, docks, targeting, character controls, map controls and chat.
- [Mobile and Retro](docs/agent-guides/mobile.md) covers held gestures, layout, mobile menus, shop, terminal suggestions and abilities.
- [Commands](docs/agent-guides/commands.md) covers V2 navigation, command groups, target workspace, transfers, practice and access rules. Inline actions always follow entity -> category -> traits -> buttons.

## Shared gameplay controls

Retro desktop uses DesktopTerminalDeck beside the log, sharing mobile terminal command families and suggested target resolution. Desktop tile clicks run the primary action, its browse chevron opens the shared action/target picker in place of the tiles and movement pad, and right-click on an action toggles its pin. Use the same gameplay controls for Regular, Obsidian, Immersion, Retro, light and dark styles. Choose the deck by gameplay state, viewport and the explicit Mobile Terminal Deck preference in Appearance (persisted as retroMobileTerminalDeck). Keep palette and decoration choices independent of command dispatch. The terminal-controls class owns shared gameplay layout.

Start with src/index.tsx for mode classes and stylesheet order, src/components/Layout/MainContentLayer.tsx for composition, and src/components/HUD/ for DesktopTerminalDeck and MobileTerminalDeckPicker. Trace shared behavior through src/hooks/useMobileTerminalDeck.ts and src/utils/mobileTerminalSuggested.ts. Verify shared changes in the affected desktop and mobile paths.

## 🛠️ Team Lead Skill (Orchestrator Only)
Antigravity acts as the **Team Lead**, delegating background tasks to **Jules** via the Gemini CLI.
- **Skill**: `team-lead` (defined in `.gemini/skills/team-lead/SKILL.md`).
- **Delegation**:
  - **Antigravity (Tactical)**: UI, interactive debugging, immediate state fixes, code review.
  - **Jules (Background)**: Large refactors (>300 lines), full test suites, dependency audits.
- **Workflow**:
  1. `gemini -p "/jules [TASK]"` to launch.
  2. `git fetch origin && git merge origin/[JULES_BRANCH]` to integrate.
  3. Validate with `npm run build`.

## 🧪 Automated Testing Skill (Agent Only)
The Antigravity agent can log in autonomously to verify UI and logic changes.
- **Config**: Root `config.agent.json` (gitignored). Contains `account`, `password`, and `play_command`.
- **Character**: Use `ellessar` (God character) for testing.
- **Boot Sequence**:
  1. Open `http://localhost:3000`.
  2. Wait for `By what name...?`. 
  3. Enter Account Name.
  4. Wait for `Password:`. 
  5. Enter Password.
  6. Handle paginators/MOTD by sending empty newlines.
  7. Type `play ellessar` at the account prompt.
- **Verification**: Check `MessageLog.tsx` or the browser console for successful login triggers.

## 🚀 Efficiency Shortcuts for AI
- **GMCP over Text:** Always prefer GMCP data updates over regex-parsing game text when possible.
- **Surgical Edits:** Use the `replace` tool by targeting the `// --- Section ---` comments.
- **Validation:** Always verify changes by checking for TypeScript errors and running a build.

## 🔄 Self-Updating Requirement
When you add a major feature or change a core API, you **MUST** update:
1.  `ARCHITECTURE.md` (if standards change)
2.  `GEMINI.md` (if CLI-specific discovery paths change)
3.  This file (`AGENTS.md`) (if the "Mental Model" or "Strategic Map" changes)
