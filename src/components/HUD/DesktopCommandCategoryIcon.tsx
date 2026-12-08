/** @file DesktopCommandCategoryIcon.tsx — Thin-line semantic icons for desktop command categories. */
import React from 'react';
import {
    BookOpen, Eye, Hand, MessageCircle,
    Sparkles, Store, Swords, Trees, Utensils, VenetianMask, Wand, type LucideIcon
} from 'lucide-react';

type CustomSvgProps = { className?: string; 'aria-hidden'?: boolean | 'true' | 'false'; strokeWidth?: number };

// --- Custom thin-line medieval icons matching Lucide stroke geometry ---
const HorseshoeIcon: React.FC<CustomSvgProps> = ({
    className, 'aria-hidden': ariaHidden, strokeWidth = 1.75
}) => (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth}
        strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden={ariaHidden}>
        <path d="M5 18v-6a7 7 0 0 1 14 0v6" />
        <path d="M8.5 18v-6a3.5 3.5 0 0 1 7 0v6" />
        <path d="M4.5 18h4.5M15 18h4.5" />
        <circle cx="6.75" cy="14" r="0.45" fill="currentColor" />
        <circle cx="17.25" cy="14" r="0.45" fill="currentColor" />
        <circle cx="7.4" cy="9.6" r="0.45" fill="currentColor" />
        <circle cx="16.6" cy="9.6" r="0.45" fill="currentColor" />
    </svg>
);

const PouchIcon: React.FC<CustomSvgProps> = ({
    className, 'aria-hidden': ariaHidden, strokeWidth = 1.75
}) => (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth}
        strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden={ariaHidden}>
        <path d="M8.5 4.2 10 8h4l1.5-3.8c-1.2.6-2.3.6-3.5 0-1.2.6-2.3.6-3.5 0Z" />
        <path d="M9.5 8C6 9.8 4.8 12.8 4.8 15.8A4.2 4.2 0 0 0 9 20h6a4.2 4.2 0 0 0 4.2-4.2c0-3-1.2-6-4.7-7.8" />
        <path d="M8.5 8.2h7" />
    </svg>
);

type CategoryIconComponent = LucideIcon | React.FC<CustomSvgProps>;

// --- Category Icon Map ---
const CATEGORY_ICONS: Record<string, CategoryIconComponent> = {
    combat: Swords,
    thief: VenetianMask,
    mage: Wand,
    cleric: Sparkles,
    ranger: Trees,
    observe: Eye,
    information: BookOpen,
    info: BookOpen,
    consume: Utensils,
    gear: PouchIcon,
    mounts: HorseshoeIcon,
    social: MessageCircle,
    interact: Hand,
    shop: Store,
};

export const DesktopCommandCategoryIcon: React.FC<{ categoryId: string }> = ({ categoryId }) => {
    const Icon = CATEGORY_ICONS[categoryId];
    if (!Icon) return null;
    return <Icon className="desktop-command-category-icon" aria-hidden="true" strokeWidth={1.75} />;
};
