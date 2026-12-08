/**
 * @file gmcp.ts
 * @description GMCP protocol-specific interfaces.
 */

export interface GmcpCharVitals {
    hp?: number;
    maxhp?: number;
    hits?: number;
    maxhits?: number;
    health?: number;
    maxhealth?: number;
    h?: number;
    H?: number;
    mana?: number;
    maxmana?: number;
    m?: number;
    M?: number;
    'mana-string'?: string;
    mana_status?: string;
    'mana-status'?: string;
    sp?: number;
    maxsp?: number;
    s?: number;
    S?: number;
    'sp-string'?: string;
    move?: number;
    maxmove?: number;
    v?: number;
    V?: number;
    mp?: number;
    maxmp?: number;
    moves?: number;
    maxmoves?: number;
    mv?: number;
    maxmv?: number;
    'mp-string'?: string;
    'move-string'?: string;
    'moves-string'?: string;
    'mv-string'?: string;
    moves_status?: string;
    'moves-status'?: string;
    stamina?: number;
    maxstamina?: number;
    position?: string;
    waiting?: boolean;
    status?: string | null;
    state?: string | null;
    conditions?: Record<string, boolean> | string[] | string | null;
    mood?: string;
    opponent?: string | null;
    'opponent-hits'?: string;
    'opponent-hp'?: string;
    hp_status?: string;
    'hp-string'?: string;
    'health-string'?: string;
    buff?: string | null;
    weather?: string | null;
    w?: string | null;
    fog?: string | null;
    f?: string | null;
    light?: string | null;
    terrain?: string | null;
    move_status?: string;
    stamina_status?: string;
    wimpy?: number;
    xp?: number;
    xp_max?: number;
    'next-level-xp'?: number;
    tp?: number;
    tp_max?: number;
    'next-level-tp'?: number;
    alertness?: string | null;
    'spell-effort'?: string | null;
    carrying?: string | null;
    ridden?: boolean | null;
    ride?: boolean | null;
    climb?: string | null;
    sneak?: string | null;
    hidden?: boolean | null;
    swim?: boolean | null;
    'mount-moves'?: string | null;
    'buffer-hits'?: string | null;
    isSnooped?: boolean;
}

export interface GmcpExitInfo {
    name: string;
    flags?: string[];
    id?: number;
    door?: number;
    to_vnum?: number;
}

export interface GmcpRoomInfo {
    num?: number;
    id?: number;
    vnum?: number;
    name?: string;
    desc?: string;
    area?: string;
    zone?: string;
    terrain?: string | null;
    environment?: string | null;
    weather?: string | null;
    w?: string | null;
    light?: string | number | null;
    l?: string | number | null;
    sundeath?: boolean;
    exits?: Record<string, GmcpExitInfo | number | false>;
    details?: string[];
    spectating?: boolean;
    isSnooped?: boolean;
}

export interface GmcpUpdateExits {
    exits: Record<string, GmcpExitInfo | number | false>;
    isSnooped?: boolean;
}

export interface GmcpOccupant {
    id?: string | number;
    /** Stable client-side identity for an object occurrence across room/inventory moves. */
    objectId?: string;
    name?: string;
    short?: string;
    shortdesc?: string;
    keyword?: string;
    desc?: string;
    type?: string;
    pc?: boolean | number;
    category?: string;
    level?: number;
    hp?: number;
    maxhp?: number;
    status?: string;
    fighting?: string | number | null;
    labels?: string[];
    flags?: string[];
    // Client-side tag: the room number this occupant was last reported in.
    // Used to evict stale occupants on room change without wiping every entry,
    // which would race with Room.Chars.Add for followers entering the new room.
    _roomNum?: number | string | null;
    /** Client-side order from the latest authoritative Room.Chars roster. */
    _roomOrder?: number;
    /** Order observed in the latest visible room description. */
    _visibleRoomOrder?: number;
    /** Display name observed in the latest visible room description. */
    _visibleRoomLabel?: string;
    /** Latest presence sentence reliably associated with this occupant. */
    _visibleRoomPresence?: { line: string; timestamp: number };
}

export interface VisibleRoomSubject {
    id: string | null;
    label: string;
    line: string;
    timestamp?: number;
}

export interface GmcpRoomPlayers extends Array<string | GmcpOccupant> {}
export interface GmcpRoomNpcs extends Array<string | GmcpOccupant> {}

export interface GmcpCharInfo {
    name?: string;
    fullname?: string;
    level?: number;
    xp?: number;
    xp_max?: number;
    tnl?: number;
    'next-level-xp'?: number;
    tp?: number;
    tp_max?: number;
    tpnl?: number;
    'next-level-tp'?: number;
    race?: string;
    subrace?: string;
    subclass?: string;
    class?: string;
    title?: string;
    gold?: number;
    age?: string | number;
    height?: string | number;
    citizenships?: number;
    'war-fame'?: number;
    warFame?: number;
    description?: string;
    whois?: string;
    isSnooped?: boolean;
}

export interface GmcpMumeDocument {
    title: string;
    text?: string;
    content?: string;
    body?: string;
    key?: string;
    id?: number | string;
}

export type GmcpMumeEdit = GmcpMumeDocument;
export type GmcpMumeView = GmcpMumeDocument;

export interface GroupMember {
    id: string | number;
    name: string;
    label?: string; // fallback
    type?: string;
    pc?: boolean | number;
    isNpc?: boolean;
    hp: number | string;
    'hp-string'?: string;
    mana?: number | string;
    'mana-string'?: string;
    mp?: number | string;
    'mp-string'?: string;
    vits?: {
        hp: number | string;
        maxhp: number | string;
        mana: number | string;
        maxmana: number | string;
        moves: number | string;
        maxmoves: number | string;
    };
    room?: string;
    position?: string;
    fighting?: boolean;
    waiting?: boolean;
    bashed?: boolean;
    poison?: boolean;
    wound?: boolean;
    blind?: boolean;
    snared?: boolean;
    slept?: boolean;
    sanctuary?: boolean;
    hungry?: boolean;
    thirsty?: boolean;
    mapid?: string | number;
}
