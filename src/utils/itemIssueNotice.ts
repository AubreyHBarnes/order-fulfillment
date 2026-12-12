/**
 * Decides whether a change to an order's itemIssues is news for the customer.
 * A new out-of-stock item or a new substitute awaiting approval is; the
 * customer's own approve/reject, or a shopper undoing an issue, is not.
 * A pending substitute wins when both appear, since it needs an answer.
 */
import { parseItemIssues } from './orderItems';

export type ItemNotice = { kind: 'sub' | 'oos'; productId: string };

export const newItemNotice = (previous: string, next: string): ItemNotice | null => {
  const before = parseItemIssues(previous);
  const after = parseItemIssues(next);
  const had = (kind: 'sub' | 'oos', productId: string, subProductId?: string): boolean =>
    before.some(
      (i) =>
        i.productId === productId &&
        i.kind === kind &&
        (i.kind === 'oos' || (i.status === 'pending' && i.subProductId === subProductId))
    );

  let oos: ItemNotice | null = null;
  for (const issue of after) {
    if (issue.kind === 'sub' && issue.status === 'pending' && !had('sub', issue.productId, issue.subProductId)) {
      return { kind: 'sub', productId: issue.productId };
    }
    if (issue.kind === 'oos' && !oos && !had('oos', issue.productId)) {
      oos = { kind: 'oos', productId: issue.productId };
    }
  }
  return oos;
};
