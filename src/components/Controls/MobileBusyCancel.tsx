/** @file MobileBusyCancel.tsx - Large command-bar cancel target during a busy action. */
import React from 'react';
import { X } from 'lucide-react';
import { useActionTimerStore } from '../../stores/useActionTimerStore';
import './MobileBusyCancel.css';

// --- Mobile cancel control ---
export const MobileBusyCancel = ({ onCancel }: { onCancel: () => void }) => {
 const active = useActionTimerStore(state => state.activeTimer);
 const busyCommand = useActionTimerStore(state => state.busyCommand);
 const name = active && !active.isFinished ? active.name.trim() : '';
 const action = busyCommand || (/^bash$/i.test(name) ? 'Bashing' : name || 'Busy');
 return <button type="button" className="mobile-busy-cancel" aria-label="Cancel current action"
  onPointerDown={event => event.stopPropagation()} onClick={event => { event.stopPropagation(); onCancel(); }}>
  <span className="mobile-busy-cancel-status"><span className="mobile-busy-spinner" aria-hidden="true" />
   <span className="mobile-busy-action">{action}…</span></span>
  <span className="mobile-busy-cancel-label"><X size={16} aria-hidden="true" /> Cancel</span>
 </button>;
};
