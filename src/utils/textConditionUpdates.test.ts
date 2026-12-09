/** @file textConditionUpdates.test.ts - Player condition messages. */
import { expect, it } from 'vitest';
import { getTextConditionUpdate } from './textConditionUpdates';

// --- Condition detection ---
it('recognizes condition messages and their recovery without matching other characters', () => {
 expect(getTextConditionUpdate('You are hungry.')).toEqual({name:'hungry', active:true});
 expect(getTextConditionUpdate('You are thirsty.')).toEqual({name:'thirsty', active:true});
 expect(getTextConditionUpdate('You bleed from open wounds.')).toEqual({name:'wound', active:true});
 expect(getTextConditionUpdate('You stop bleeding.')).toEqual({name:'wound', active:false});
 expect(getTextConditionUpdate('A wolf is hungry.')).toBeNull();
});
