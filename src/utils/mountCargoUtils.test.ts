/** @file mountCargoUtils.test.ts — Bulk valuables do not include nonvaluable matching items. */
import {expect, it} from 'vitest';
import type {DrawerLine} from '../types';
import {getMountCargoLines, getValuableLootGroups, isLikelyCargoLine} from './mountCargoUtils';

// --- Bulk eligibility ---
it('avoids bulk collection when a matching item is not valuable', () => {
 const lines: DrawerLine[] = [
  {id:'1',text:'a steel sword',html:'',isItem:true},
  {id:'2',text:'an iron sword',html:'',isItem:true},
  {id:'3',text:'a wooden sword',html:'',isItem:true}
 ];
 const groups = getValuableLootGroups(lines);
 expect(groups).toHaveLength(1);
 expect(groups[0].keyword).toBe('sword');
 expect(groups[0].targets).toHaveLength(2);
 expect(groups[0].bulk).toBe(false);
});

it('excludes worn/equipped slot lines from mount cargo', () => {
 expect(isLikelyCargoLine({id:'eq-1',text:'<worn about body>     a leather saddle',html:'',isItem:true})).toBe(false);
 expect(isLikelyCargoLine({id:'inv-1',text:'a dark coloured flask',html:'',isItem:true})).toBe(true);
});

it('only includes items under "is carrying:" and excludes "is using:" equipment', () => {
 const lines: DrawerLine[] = [
  {id:'1',text:'A pack horse is using:',html:'',isHeader:true},
  {id:'2',text:'<worn about body>     a leather saddle',html:'',isItem:true},
  {id:'3',text:'A pack horse is carrying:',html:'',isHeader:true},
  {id:'4',text:'a dark coloured flask',html:'',isItem:true},
  {id:'5',text:'a leather saddle',html:'',isItem:true},
 ];
 expect(getMountCargoLines(lines).map(l => l.text)).toEqual(['a dark coloured flask', 'a leather saddle']);
 expect(getMountCargoLines(lines.slice(0, 2))).toEqual([]);
});
