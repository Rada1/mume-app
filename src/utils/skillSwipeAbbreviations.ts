/** @file skillSwipeAbbreviations.ts - Shared short labels for skill, spell, and condition swipes. */

// --- Data Section ---
const SWIPE_ABBREVIATIONS: Record<string, string> = {
    backstab: 'bs', disengage: 'dis', consider: 'con', dismount: 'dsm', unsaddle: 'uns',
    saddle: 'sad', 'burning hands': 'brn', 'magic missile': 'mis', 'cure light': 'cli',
    'cure serious': 'cse', 'cure critic': 'ccr', 'cure critical': 'crc',
    'create light': 'lgt', 'create food': 'fod', 'create water': 'wat', armour: 'arm',
    armor: 'arm', bless: 'bls', strength: 'str', 'breath of briskness': 'bob',
    earthquake: 'qke', 'giant strength': 'gstr', butcher: 'btc', 'get from': 'frm', 'tell group': 'gtl',
    sneak: 'snk', track: 'trk', reveal: 'rev', bandage: 'bnd', shoot: 'sht',
    rescue: 'res', assist: 'ass', knock: 'knk', unlock: 'unl', examine: 'exm',
    remove: 'rem', sheath: 'shh', scalp: 'scp', search: 'src', scout: 'sct',
};

// --- Logic Section ---
export const getSkillSwipeAbbreviation = (label: string): string => {
    const normalized = label.trim().toLowerCase();
    if (!normalized) return '';
    return SWIPE_ABBREVIATIONS[normalized]
        || normalized.replace(/[^a-z0-9]/g, '').slice(0, 3)
        || normalized.slice(0, 3);
};
