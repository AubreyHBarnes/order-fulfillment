jest.mock('../src/config/appwrite', () => ({ databases: {}, config: {} }), { virtual: true });
import { getAvailableTimeSlots, isPastSameDayCutoff } from '../src/services/orderService';

const at = (h: number, m: number) => {
  jest.useFakeTimers().setSystemTime(new Date(2026, 11, 2, h, m));
  return getAvailableTimeSlots();
};
afterEach(() => jest.useRealTimers());

test('7:29 pm still offers today', () => {
  expect(at(19, 29)[0].label).toMatch(/^Today/);
});
test('7:30 pm and later offers only tomorrow, from 9 am', () => {
  const slots = at(19, 30);
  expect(slots[0].label).toMatch(/^Tomorrow, 9:00/);
  expect(slots.every((s) => s.label.startsWith('Tomorrow'))).toBe(true);
});

test('rush shares the 7:30 pm cutoff', () => {
  expect(isPastSameDayCutoff(new Date(2026, 11, 2, 19, 29))).toBe(false);
  expect(isPastSameDayCutoff(new Date(2026, 11, 2, 19, 30))).toBe(true);
});
