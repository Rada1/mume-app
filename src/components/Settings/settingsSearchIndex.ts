/**
 * @file settingsSearchIndex.ts
 * @description Search index and matcher for navigating directly to any setting across tabs and accordions.
 */

import type { ControlsSubTabId, SettingsTabId } from '../../types/settingsNav';

// --- Types ---

export interface SettingsSearchEntry {
    id: string;
    label: string;
    description: string;
    keywords: string[];
    tab: SettingsTabId;
    tabLabel: string;
    sectionId?: string;
    sectionLabel?: string;
    controlsSubTab?: ControlsSubTabId;
}

// --- Search Index ---

export const SETTINGS_SEARCH_INDEX: SettingsSearchEntry[] = [
    // General
    { id: 'connection-login', label: 'Account & Login', description: 'Character name, password, connect status, and auto-connect.', keywords: ['account', 'login', 'password', 'character', 'connect', 'auto-connect'], tab: 'general', tabLabel: 'General' },
    { id: 'server-websocket', label: 'Server & WebSocket', description: 'Protocol, host, port, path, and full WebSocket URL.', keywords: ['server', 'host', 'port', 'url', 'websocket', 'wss', 'ws', 'mume.org'], tab: 'general', tabLabel: 'General', sectionId: 'server-websocket', sectionLabel: 'Server & WebSocket' },
    { id: 'auto-loot', label: 'Automatically loot valuables', description: 'Examine room corpses after combat and move treasure to your mount.', keywords: ['loot', 'corpse', 'treasure', 'gold', 'mount', 'auto'], tab: 'general', tabLabel: 'General' },
    { id: 'command-suggestions', label: 'Command Suggestions & Aliases', description: 'Show command, spell, and target suggestions while typing, and sync aliases.', keywords: ['suggestions', 'autocomplete', 'alias', 'aliases', 'typing', 'commands'], tab: 'general', tabLabel: 'General' },
    { id: 'fullscreen', label: 'Fullscreen', description: 'Hide browser/system bars while playing.', keywords: ['fullscreen', 'bars', 'window'], tab: 'general', tabLabel: 'General' },
    { id: 'wake-lock', label: 'Keep Screen Awake', description: 'Prevent the screen from dimming while MUME is open.', keywords: ['awake', 'screen', 'dim', 'sleep', 'battery', 'wake lock'], tab: 'general', tabLabel: 'General' },
    { id: 'mume-two', label: 'MUME 2.0', description: 'Room-first view with inline actions and transcript toggle.', keywords: ['mume 2', 'mume2', 'lab', 'experiment', 'room-first'], tab: 'general', tabLabel: 'General', sectionId: 'integrations-labs', sectionLabel: 'Integrations & Labs' },
    { id: 'debug-echoes', label: 'Debug Messages', description: 'Show technical client echoes such as mapper coordinates.', keywords: ['debug', 'echo', 'dev', 'coordinates', 'mapper', 'technical'], tab: 'general', tabLabel: 'General', sectionId: 'integrations-labs', sectionLabel: 'Integrations & Labs' },
    { id: 'discord', label: 'Discord Integration', description: 'Share character vitals, combat status, and location via Rich Presence.', keywords: ['discord', 'rich presence', 'activity', 'invite'], tab: 'general', tabLabel: 'General', sectionId: 'integrations-labs', sectionLabel: 'Integrations & Labs' },
    { id: 'data-management', label: 'Export / Import / Reset Settings', description: 'Back up, restore, or reset saved client settings to defaults.', keywords: ['export', 'import', 'backup', 'reset', 'json', 'data'], tab: 'general', tabLabel: 'General' },

    // Appearance
    { id: 'client-style', label: 'Client Style', description: 'Choose between Regular, Obsidian, and Retro Terminal visual styles.', keywords: ['style', 'regular', 'obsidian', 'retro', 'terminal', 'mode', 'focus'], tab: 'appearance', tabLabel: 'Appearance' },
    { id: 'theme-palette', label: 'Theme & Retro Color Palette', description: 'Switch Dark/Light mode or pick Classic Black, MUME Parchment, or Deep Slate.', keywords: ['theme', 'dark', 'light', 'palette', 'parchment', 'slate', 'black'], tab: 'appearance', tabLabel: 'Appearance' },
    { id: 'font-family', label: 'Main Font Family', description: 'Choose your preferred monospaced or serif typeface.', keywords: ['font', 'typeface', 'mono', 'monospace', 'iosevka', 'fira', 'jetbrains', 'georgia'], tab: 'appearance', tabLabel: 'Appearance' },
    { id: 'font-size', label: 'Font Size', description: 'Adjust the effective log font size in pixels.', keywords: ['font', 'size', 'zoom', 'text size', 'px', 'larger', 'smaller'], tab: 'appearance', tabLabel: 'Appearance' },
    { id: 'adjust-view', label: 'Adjust View', description: 'Choose automatic, desktop, portrait, or landscape layout.', keywords: ['view', 'layout', 'desktop', 'portrait', 'landscape', 'mobile', 'orientation'], tab: 'appearance', tabLabel: 'Appearance' },
    { id: 'status-bar', label: 'Character Status Bar', description: 'Show OB/PB/DB/Armor and Stance/Mood/Cast/Alert controls above the command bar.', keywords: ['status', 'bar', 'ob', 'pb', 'db', 'armor', 'stance', 'mood'], tab: 'appearance', tabLabel: 'Appearance' },
    { id: 'immersion-mode', label: 'Immersion Mode', description: 'Enable lighting, fog, embers, weather, and scene backgrounds.', keywords: ['immersion', 'atmosphere', 'lighting', 'fog', 'embers', 'scene'], tab: 'appearance', tabLabel: 'Appearance' },
    { id: 'performance-mode', label: 'Performance Mode', description: 'Disable heavy animations, shadows, transitions, and weather.', keywords: ['performance', 'lag', 'fps', 'animations', 'fast', 'smooth'], tab: 'appearance', tabLabel: 'Appearance' },
    { id: 'immersion-effects', label: 'Edge Lighting, Weather, Sky, Terrain Glow, Zone Aura & Embers', description: 'Fine-tune immersion effects, ember count, and aura sliders.', keywords: ['edge', 'lighting', 'weather', 'sky', 'vignette', 'terrain', 'glow', 'aura', 'embers', 'darkness', 'text animations'], tab: 'appearance', tabLabel: 'Appearance', sectionId: 'immersion-fine-tuning', sectionLabel: 'Immersion & Atmosphere' },
    { id: 'immersion-background', label: 'Immersion Background & Viewpoint', description: 'Background image visibility, side panel placement, brightness, blur, zoom, and per-zone framing.', keywords: ['background', 'image', 'side panel', 'blur', 'zoom', 'brightness', 'viewpoint', 'zone'], tab: 'appearance', tabLabel: 'Appearance', sectionId: 'immersion-fine-tuning', sectionLabel: 'Immersion & Atmosphere' },
    { id: 'mobile-deck', label: 'Mobile Terminal Deck', description: 'Use command tiles and swipe gestures on mobile with any visual style.', keywords: ['mobile', 'deck', 'tiles', 'swipe', 'gestures'], tab: 'appearance', tabLabel: 'Appearance', sectionId: 'mobile-layout', sectionLabel: 'Mobile & Touch Layout' },
    { id: 'mobile-pro', label: 'Mobile Pro Mode', description: 'Use full command and target panels on mobile instead of readability layout.', keywords: ['mobile', 'pro', 'readability', 'panels'], tab: 'appearance', tabLabel: 'Appearance', sectionId: 'mobile-layout', sectionLabel: 'Mobile & Touch Layout' },
    { id: 'one-handed', label: 'One-Handed Mode', description: 'Show portrait mobile command choices in one vertical list with swipe hints.', keywords: ['one handed', 'one-handed', 'thumb', 'portrait', 'mobile'], tab: 'appearance', tabLabel: 'Appearance', sectionId: 'mobile-layout', sectionLabel: 'Mobile & Touch Layout' },
    { id: 'retro-chrome', label: 'Retro Chrome & Layout', description: 'Bubble containers, dotted button underlines, large room names, and sticky room name.', keywords: ['retro', 'bubble', 'containers', 'dotted', 'underline', 'room name', 'sticky', 'large'], tab: 'appearance', tabLabel: 'Appearance', sectionId: 'retro-chrome', sectionLabel: 'Retro Chrome & Layout' },

    // Game Log & Colors
    { id: 'enhanced-prompt', label: 'Enhanced Game Prompt', description: 'Show the client vitals and combat prompt layout.', keywords: ['prompt', 'enhanced', 'vitals', 'original'], tab: 'log', tabLabel: 'Game Log & Colors' },
    { id: 'latest-prompt', label: 'Keep Only Latest Prompt', description: 'Hide older prompts from scrollback history.', keywords: ['prompt', 'latest', 'scrollback', 'hide', 'history'], tab: 'log', tabLabel: 'Game Log & Colors' },
    { id: 'compact-room', label: 'Compact / Collapse Room Details', description: 'Show shorter room descriptions and listings with an expand chevron.', keywords: ['room', 'collapse', 'compact', 'description', 'brief'], tab: 'log', tabLabel: 'Game Log & Colors' },
    { id: 'exits-order', label: 'Show Exits Before Room Contents', description: 'Place exits ahead of creatures and objects.', keywords: ['exits', 'order', 'room', 'contents', 'before'], tab: 'log', tabLabel: 'Game Log & Colors' },
    { id: 'compact-combat', label: 'Compact / Collapse Combat Details', description: 'Hide body-part and damage-flavor tails on combat hits.', keywords: ['combat', 'collapse', 'compact', 'hits', 'damage'], tab: 'log', tabLabel: 'Game Log & Colors' },
    { id: 'timestamps', label: 'Show Timestamps', description: 'Display the time beside messages in the game log.', keywords: ['time', 'timestamps', 'clock', 'log'], tab: 'log', tabLabel: 'Game Log & Colors' },
    { id: 'resource-gains', label: 'Inline XP / TP Gains', description: 'Show XP and TP gains at the end of log lines.', keywords: ['xp', 'tp', 'gains', 'inline', 'experience', 'travel'], tab: 'log', tabLabel: 'Game Log & Colors' },
    { id: 'one-line-log', label: 'Keep Log Text on One Line', description: 'Let long lines extend horizontally instead of wrapping.', keywords: ['wrap', 'one line', 'horizontal', 'scroll', 'log'], tab: 'log', tabLabel: 'Game Log & Colors' },
    { id: 'message-colors', label: 'Combat & Message Colors', description: 'Normal log opacity, hit emphasis, neutral comm phrases, and channel colors.', keywords: ['color', 'colors', 'combat', 'say', 'tell', 'group', 'yell', 'shout', 'narrate', 'opacity', 'healing', 'buffs', 'cc', 'door'], tab: 'log', tabLabel: 'Game Log & Colors', sectionId: 'message-colors', sectionLabel: 'Combat & Message Colors' },
    { id: 'entity-colors', label: 'Entity & Room Colors', description: 'Ally, enemy, neutral, NPC, mount, object, exit, room name, vanilla, and equipment colors.', keywords: ['color', 'colors', 'ally', 'enemy', 'neutral', 'npc', 'mount', 'object', 'exit', 'room', 'terrain', 'vanilla', 'equipment'], tab: 'log', tabLabel: 'Game Log & Colors', sectionId: 'entity-colors', sectionLabel: 'Entity & Room Colors' },

    // Sound
    { id: 'sound-master', label: 'Enable Sound & Volume Levels', description: 'Master, SFX, UI, and atmosphere/music volume sliders.', keywords: ['sound', 'audio', 'volume', 'mute', 'sfx', 'music', 'ui'], tab: 'sound', tabLabel: 'Sound' },
    { id: 'sound-music', label: 'Zone Music', description: 'Configure background music mappings by zone.', keywords: ['music', 'zone', 'track', 'audio'], tab: 'sound', tabLabel: 'Sound' },
    { id: 'sound-triggers', label: 'Sound Effects & Triggers', description: 'Customize game sound effects and text-triggered audio.', keywords: ['sfx', 'effects', 'triggers', 'sound', 'upload'], tab: 'sound', tabLabel: 'Sound' },

    // Controls
    { id: 'macros', label: 'Macros & Hotkeys', description: 'Saved command chains and keyboard shortcuts.', keywords: ['macro', 'macros', 'hotkey', 'hotkeys', 'keybind', 'keybinding', 'alias', 'numpad'], tab: 'controls', tabLabel: 'Controls', controlsSubTab: 'macros', sectionLabel: 'Macros & Hotkeys' },
    { id: 'triggers', label: 'Text Triggers', description: 'Automatically run commands when matching text appears.', keywords: ['trigger', 'triggers', 'pattern', 'action', 'regex', 'auto'], tab: 'controls', tabLabel: 'Controls', controlsSubTab: 'triggers', sectionLabel: 'Text Triggers' },
    { id: 'hud-buttons', label: 'HUD Buttons & Design Mode', description: 'Active button set, manage sets, snap to grid, and create buttons.', keywords: ['button', 'buttons', 'hud', 'set', 'design mode', 'grid', 'edit'], tab: 'controls', tabLabel: 'Controls', controlsSubTab: 'buttons', sectionLabel: 'HUD Buttons' },
    { id: 'inline-traits', label: 'Inline Entity Menus & Traits', description: 'Configure which action buttons appear when tapping inline entities.', keywords: ['trait', 'traits', 'inline', 'menu', 'entity', 'keyword', 'actions'], tab: 'controls', tabLabel: 'Controls', controlsSubTab: 'traits', sectionLabel: 'Inline Entity Menus' },

    // Map
    { id: 'map-brightness', label: 'Map Brightness', description: 'Adjust the overall map brightness.', keywords: ['map', 'brightness', 'dim', 'bright'], tab: 'map', tabLabel: 'Map' },
    { id: 'map-tileset', label: 'Map Tileset & Seasonal Tiles', description: 'Switch between Classic MMapper art and Retro Faceted seasonal tiles.', keywords: ['map', 'tileset', 'classic', 'retro', 'faceted', 'season', 'seasonal'], tab: 'map', tabLabel: 'Map' },
    { id: 'map-mode', label: 'Map Mode & Reveal All Rooms', description: 'Switch between Play and Edit mode or unveil unexplored rooms.', keywords: ['map', 'play', 'edit', 'reveal', 'unveil', 'rooms'], tab: 'map', tabLabel: 'Map' },
    { id: 'map-controls', label: 'Swipe Direction Letters & Session Saving', description: 'Show swipe command letters and persist mapper edits locally.', keywords: ['swipe', 'direction', 'letters', 'persistence', 'saving', 'map'], tab: 'map', tabLabel: 'Map', sectionId: 'map-controls', sectionLabel: 'Controls & Persistence' },
    { id: 'map-data', label: 'Map Data (Export / Import / MM2 / Clear)', description: 'Export or import JSON/MM2 maps or clear local map data.', keywords: ['export', 'import', 'mm2', 'mmapper', 'clear', 'map'], tab: 'map', tabLabel: 'Map', sectionId: 'map-data', sectionLabel: 'Map Data' },

    // Replays
    { id: 'auto-save-sessions', label: 'Auto-Save Sessions', description: 'Automatically record sessions on login and save to the replay archive.', keywords: ['record', 'recording', 'auto-save', 'session', 'archive', 'replay'], tab: 'replays', tabLabel: 'Replays' },
    { id: 'replays-library', label: 'Replay Library & Files', description: 'Open .mume-log files and watch or export saved sessions.', keywords: ['replay', 'library', 'log', 'watch', 'export'], tab: 'replays', tabLabel: 'Replays' },
    { id: 'spectate-tells', label: 'Spectate Tell Controls', description: 'Allow spectateon/spectateoff tells to manage your spectate queue.', keywords: ['spectate', 'snoop', 'tell', 'whisper', 'queue'], tab: 'replays', tabLabel: 'Replays', sectionId: 'spectate-controls', sectionLabel: 'Spectate Tell Controls' },

    // Help
    { id: 'help-guides', label: 'Help & Guides', description: 'Client documentation and gameplay guides.', keywords: ['help', 'guide', 'docs', 'documentation'], tab: 'help', tabLabel: 'Help' },
];

// --- Matcher ---

export function searchSettings(query: string): SettingsSearchEntry[] {
    const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
    if (!terms.length) return [];
    return SETTINGS_SEARCH_INDEX.filter(entry => {
        const haystack = [
            entry.label,
            entry.description,
            entry.tabLabel,
            entry.sectionLabel || '',
            ...entry.keywords,
        ].join(' ').toLowerCase();
        return terms.every(term => haystack.includes(term));
    });
}
