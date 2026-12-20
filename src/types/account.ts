/**
 * @file account.ts
 * @description Account and character selection stages.
 */

export type AccountStage = 'login' | 'account-menu' | 'character-creation' | 'stat-editing' | 'account-confirmation' | 'none';

export interface CharacterEntry {
    index?: number;
    name: string;
    race: string;
    class?: string;
    sublevel?: string;
    level: string | number;
    logon: string;
    area: string;
    rent: string;
    status?: string;
    host?: string;
    rawLine?: string;
}

export interface MobileAccountCharacterListProps {
    accountState: AccountState;
    onSelect: (entry: CharacterEntry) => void;
    onPlay?: (entry: CharacterEntry) => void;
    onRefresh: () => void;
}

export interface CreationOption {
    id: string;
    label: string;
}

export interface CreationPrompt {
    title: string;
    titleAnsi?: string;
    sectionTitle?: string;
    sectionTitleAnsi?: string;
    description: string;
    descriptionAnsiLines?: string[];
    options: CreationOption[];
    footer?: string;
}

export interface AccountState {
    stage: AccountStage;
    characters: CharacterEntry[];
    selectedCharacter: CharacterEntry | null;
    creationPrompt?: CreationPrompt;
    lastCreatedCharacterName?: string;
    currentPrompt?: string;
    promptSeq?: number;
    loginError?: string;
    characterLoginNotice?: { kind: 'wait' | 'online'; message: string };
    isCreatingAccount?: boolean;
    isGathering?: boolean;
    stats?: Record<string, number>;
    pointsLeft?: number;
    charSelectTab?: 'info' | 'practice' | null;
    charCapture?: { type: 'info' | 'practice' | 'link' | 'lag' | 'time' } | null;
    charInfoLines?: string[];
    charPracticeLines?: string[];
    linkLines?: string[];
    lagLines?: string[];
    timeLines?: string[];
    selectedMenuCommand?: string | null;
}
