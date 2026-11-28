// storeDay.js is an ES module (the Function's format); babel-jest handles the import.
import { startOfNextStoreDay } from '../functions/auto-assignment/src/storeDay.js';

test('winter (CST, UTC-6): 8 pm Chicago -> next local midnight', () => {
  expect(startOfNextStoreDay(new Date('2026-12-02T02:00:00Z')).toISOString()).toBe('2026-12-02T06:00:00.000Z');
});
test('summer (CDT, UTC-5): 11:59 pm Chicago -> a minute later', () => {
  expect(startOfNextStoreDay(new Date('2026-07-02T04:59:00Z')).toISOString()).toBe('2026-07-02T05:00:00.000Z');
});
test('just after local midnight -> a full day ahead', () => {
  expect(startOfNextStoreDay(new Date('2026-12-02T06:00:01Z')).toISOString()).toBe('2026-12-03T06:00:00.000Z');
});
