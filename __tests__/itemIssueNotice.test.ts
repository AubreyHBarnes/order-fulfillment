import { newItemNotice } from '../src/utils/itemIssueNotice';

describe('newItemNotice', () => {
  test('new out-of-stock item -> oos notice', () => {
    expect(newItemNotice('', 'a:oos')).toEqual({ kind: 'oos', productId: 'a' });
  });
  test('new pending substitute -> sub notice', () => {
    expect(newItemNotice('', 'a:sub:b:pending')).toEqual({ kind: 'sub', productId: 'a' });
  });
  test('pending substitute wins over a simultaneous out-of-stock', () => {
    expect(newItemNotice('', 'a:oos,c:sub:d:pending')).toEqual({ kind: 'sub', productId: 'c' });
  });
  test('only the new issue counts', () => {
    expect(newItemNotice('a:oos', 'a:oos,c:oos')).toEqual({ kind: 'oos', productId: 'c' });
  });
  test('a shopper re-proposing a different substitute is news again', () => {
    expect(newItemNotice('a:sub:b:rejected', 'a:sub:e:pending')).toEqual({ kind: 'sub', productId: 'a' });
  });
  test("customer's own approve/reject, an undo, or no change -> nothing", () => {
    expect(newItemNotice('a:sub:b:pending', 'a:sub:b:approved')).toBeNull();
    expect(newItemNotice('a:sub:b:pending', 'a:sub:b:rejected')).toBeNull();
    expect(newItemNotice('a:oos', '')).toBeNull();
    expect(newItemNotice('a:sub:b:pending', 'a:sub:b:pending')).toBeNull();
    expect(newItemNotice('', '')).toBeNull();
  });
});
