/** @file CommandTreeTransferTargets.tsx — Give/Put item or money source → amount → destination cascade. */
import React from 'react';
import { Crosshair } from 'lucide-react';
import { isCurrentCommandTarget } from '../../utils/currentCommandTarget';
import { getCommandObjectTargetDisplayLabel } from '../../utils/commandTreeTargetSections';
import type { CustomButton } from '../../types';
import type { useCommandTreeController } from '../../hooks/useCommandTreeController';
import type { useCommandTree } from '../../hooks/useCommandTree';
import { useCommandTreeTransfer } from '../../hooks/useCommandTreeTransfer';
import { CommandTreeObjectTargetLabel } from './CommandTreeObjectTargetLabel';
import { CommandTreeCollapsibleSection } from './CommandTreeCollapsibleSection';
import { CommandTreeTargetHeader } from './CommandTreeTargetHeader';
import { useSecondaryTouchActivation } from '../../hooks/useSecondaryTouchActivation';
import { heldTargetPreviewRef } from '../../utils/heldTargetPreview';
import { DesktopCommandTargetPin } from './DesktopCommandTargetPin';
import { MobileCommandTargetSections } from './MobileCommandTargetSections';

const formatContainerPillLabel = (target: { keyword?: string; value: string; label: string }) => {
    const raw = target.keyword?.trim() || target.value.replace(/^\d+\./, '').trim() || target.label;
    return raw ? `${raw.charAt(0).toUpperCase()}${raw.slice(1)}` : target.label;
};

// --- Render Section ---
export const CommandTreeTransferTargets = ({controller, tree, command, heldMenu = false}: {
    controller: ReturnType<typeof useCommandTreeController>; tree: ReturnType<typeof useCommandTree>; command: CustomButton; heldMenu?: boolean;
}) => {
    const transfer = useCommandTreeTransfer(controller, command);
    const touchActivation = useSecondaryTouchActivation();
    const isPortraitMobilePut = transfer.label === 'Put' && controller.game.viewport?.isMobile === true && !controller.game.viewport?.isLandscape;
    const [mobileContainerKey, setMobileContainerKey] = React.useState<string | null>(null);
    const activeContainer = transfer.containers.find(container => container.key === mobileContainerKey) || transfer.containers[0] || null;
    if (isPortraitMobilePut) {
        const puttableSources = transfer.sources.filter(source =>
            !activeContainer || (source.key !== activeContainer.key && (!source.objectId || source.objectId !== activeContainer.objectId))
        );
        return <MobileCommandTargetSections label="Put targets" heldMenu={heldMenu}
            options={transfer.containers.map(container => ({key: container.key, label: formatContainerPillLabel(container)}))}
            selectedKey={activeContainer?.key || ''}
            onSelect={key => {
                setMobileContainerKey(key);
                const chosen = transfer.containers.find(container => container.key === key);
                if (chosen) controller.game.setCommandPreview?.(`put <item> ${chosen.value}`);
            }}>
            <div className="command-tree-location-content command-tree-section-commands" role="group" aria-label="Inventory items to put" tabIndex={0}>
                {activeContainer && puttableSources.map(source => <button key={source.key} type="button" data-menu-item="true" className="command-tree-row"
                    ref={heldTargetPreviewRef(() => controller.game.setCommandPreview?.(`put ${source.value} ${activeContainer.value}`))}
                    disabled={transfer.disabled} title={`Put ${source.label} in ${activeContainer.label}`}
                    onClick={event => transfer.transferDirect(source, activeContainer, event)}>
                    <span className={`command-tree-row-label${source.value === 'all' ? '' : ' is-gear-target'}`}>{source.value === 'all'
                        ? source.label : <CommandTreeObjectTargetLabel label={source.label} location={source.meta}>{getCommandObjectTargetDisplayLabel(source.value, source.label)}</CommandTreeObjectTargetLabel>}</span>
                </button>)}
                {!activeContainer && <p className="command-tree-section-empty">{transfer.emptyLabel}</p>}
                {activeContainer && !puttableSources.length && <p className="command-tree-section-empty">No inventory objects available.</p>}
            </div>
        </MobileCommandTargetSections>;
    }
    const branchClass = `command-tree-branch terminal-inline-popover${heldMenu ? ' command-tree-held-command-targets' : ''}`;
    const isTargetDestination = (value: string) => transfer.label === 'Give' && controller.entries.some(entry => entry.context === value && isCurrentCommandTarget(entry, controller.vitals.target));
    const renderDestinations = (section: (typeof transfer.sections)[number]) => <div className="command-tree-section-commands" role="group" aria-label={`${section.label} destinations`} tabIndex={0}>
        {section.targets.map(destination => {
            const entry = controller.entries.find(item => item.id === destination.key || (item.context === destination.value && (transfer.label === 'Give' ? ['players','npcs'].includes(item.group) : ['inventory','worn','objects'].includes(item.group))));
            const row = <button type="button" data-menu-item="true" className={`command-tree-row${isTargetDestination(destination.value) ? ' command-tree-current-target' : ''}`}
            ref={heldTargetPreviewRef(() => transfer.previewDestination(destination))}
            disabled={transfer.disabled || Boolean(transfer.currency && (!transfer.amountValid || !transfer.amountSelected))} title={destination.label}
            onPointerEnter={event => { if (event.pointerType === 'mouse') transfer.previewDestination(destination); }} onFocus={event => { if (event.currentTarget.matches(':focus-visible')) transfer.previewDestination(destination); }}
            onClick={event => transfer.transfer(destination, event)}>
            <span className={`command-tree-row-label${transfer.label === 'Put' ? ' is-gear-target' : ''}`} style={transfer.label === 'Give' ? {color: transfer.recipientColor(destination)} : undefined}>{transfer.label === 'Put'
                ? <CommandTreeObjectTargetLabel label={destination.label} location={destination.meta}>{getCommandObjectTargetDisplayLabel(destination.value, destination.label)}</CommandTreeObjectTargetLabel>
                : destination.label}</span>
            {isTargetDestination(destination.value) && <Crosshair size={14} className="command-tree-target-crosshair" aria-label="Current target"/>}
        </button>;
            return entry && controller.game.viewport?.isMobile === false && !heldMenu ? <DesktopCommandTargetPin key={destination.key} characterName={controller.game.characterName} command={`${command.command}::destination`} entry={entry}>{row}</DesktopCommandTargetPin> : <React.Fragment key={destination.key}>{row}</React.Fragment>;
        })}
    </div>;
    return <>
        <section className={branchClass} aria-label={`${transfer.label} objects`} {...touchActivation}>
            <CommandTreeTargetHeader/>
            <CommandTreeCollapsibleSection label="Inventory">
                <div className="command-tree-section-commands" role="group" aria-label="Inventory objects" tabIndex={0}>
                    {transfer.sources.map(source => {
                        const entry = controller.entries.find(item => item.group === 'inventory' && (item.id === source.objectId || item.context === source.value));
                        const row = <button type="button" className="command-tree-row"
                        aria-expanded={transfer.selected?.key === source.key} title={source.label}
                        onPointerEnter={event => { if (event.pointerType === 'mouse') tree.defer(() => transfer.chooseSource(source)); }} onMouseLeave={tree.cancelPreview}
                        onFocus={event => { if (event.currentTarget.matches(':focus-visible')) transfer.chooseSource(source); }} onClick={() => transfer.chooseSource(source)}>
                        <span className={`command-tree-row-label${source.value === 'all' ? '' : ' is-gear-target'}`}>{source.value === 'all'
                            ? source.label : <CommandTreeObjectTargetLabel label={source.label} location={source.meta}>{getCommandObjectTargetDisplayLabel(source.value, source.label)}</CommandTreeObjectTargetLabel>}</span><span className="command-tree-row-chevron" aria-hidden="true">&#8249;</span>
                    </button>;
                        return entry && controller.game.viewport?.isMobile === false && !heldMenu ? <DesktopCommandTargetPin key={source.key} characterName={controller.game.characterName} command={`${command.command}::source`} entry={entry}>{row}</DesktopCommandTargetPin> : <React.Fragment key={source.key}>{row}</React.Fragment>;
                    })}
                </div>
            </CommandTreeCollapsibleSection>
            {transfer.label === 'Give' && <CommandTreeCollapsibleSection label="Money">
                <div className="command-tree-section-commands" role="group" aria-label="Currency">
                    {transfer.currencies.map(currency => <button key={currency.key} type="button" className="command-tree-row"
                        aria-expanded={transfer.currency?.key === currency.key}
                        onPointerEnter={event => { if (event.pointerType === 'mouse') tree.defer(() => transfer.chooseCurrency(currency.key)); }}
                        onFocus={event => { if (event.currentTarget.matches(':focus-visible')) transfer.chooseCurrency(currency.key); }} onClick={() => transfer.chooseCurrency(currency.key)}>
                        <span className="command-tree-row-label">{currency.label}</span>
                        <span className="command-tree-row-chevron" aria-hidden="true">&#8249;</span>
                    </button>)}
                </div>
            </CommandTreeCollapsibleSection>}
            {!transfer.sources.length && <p className="command-tree-section-empty">No inventory objects available.</p>}
        </section>
        {transfer.currency && !transfer.amountSelected && <section className={branchClass} aria-label={`Amount of ${transfer.currency.label}`} onMouseEnter={tree.cancelPreview} {...touchActivation}>
            <CommandTreeCollapsibleSection label="Common amounts">
                <div className="command-tree-money-presets" role="group" aria-label="Common amounts">
                    {[1, 5, 10, 20, 50, 100].map(amount => <button key={amount} type="button" data-held-target-navigation
                        onClick={() => transfer.chooseAmount(String(amount))}>
                        {amount} {transfer.currency?.value}
                    </button>)}
                </div>
            </CommandTreeCollapsibleSection>
            <div className="command-tree-money-amount">
                <label htmlFor="command-tree-give-amount">Custom amount</label>
                <input id="command-tree-give-amount" type="text" inputMode="numeric" pattern="[0-9]*" value={transfer.amount}
                    aria-label={`Custom amount of ${transfer.currency.label}`} aria-invalid={!transfer.amountValid}
                    onChange={event => transfer.updateAmount(event.target.value.replace(/\D/g, ''))}
                    onKeyDown={event => { if (event.key === 'Enter') transfer.confirmAmount(); }}/>
                <button type="button" className="command-tree-money-confirm" disabled={!transfer.amountValid}
                    data-held-target-navigation
                    onClick={transfer.confirmAmount}>Use {transfer.amountValid ? transfer.amount : 'amount'}</button>
            </div>
        </section>}
        {(transfer.selected || (transfer.currency && transfer.amountSelected)) && <section className={branchClass} aria-label={transfer.destinationLabel} onMouseEnter={tree.cancelPreview} {...touchActivation}>
            <CommandTreeTargetHeader/>
            {transfer.label === 'Put' ? renderDestinations({label: 'Containers', meta: 'all', targets: transfer.sections.flatMap(section => section.targets)})
                : transfer.sections.map(section => <CommandTreeCollapsibleSection key={section.label} label={section.label}>
                {renderDestinations(section)}
            </CommandTreeCollapsibleSection>)}
            {!transfer.sections.length && <p className="command-tree-section-empty">{transfer.emptyLabel}</p>}
        </section>}
    </>;
};
