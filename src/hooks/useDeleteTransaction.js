import { useSQLiteContext } from 'expo-sqlite';
import { useCallback } from 'react';
import { checkPeopleChange } from '../db/people';
import { checkShopChange } from '../db/shopAccounts';
import { deleteTransactions } from '../db/transactions';
import { activityTitle } from '../domain/entryTypes';
import { formatDateTime } from '../utils/dates';
import { formatINR } from '../utils/money';
import { askChoice, showError, showMessage, showProblem } from '../utils/notify';

/** Why these entries cannot be deleted (money back or a shop would go wrong), or null. */
async function whyNotDelete(db, ids) {
  return (await checkPeopleChange(db, { removeIds: ids })) ?? (await checkShopChange(db, { removeIds: ids }));
}

/** "Delete this entry?" with the entry as a receipt. Resolves 'one', or null when cancelled. */
function confirmDelete(transaction) {
  const purpose = transaction.merchant && transaction.purpose ? `\n${transaction.purpose}` : '';
  return askChoice(
    'Delete this entry?',
    'This cannot be undone.',
    [
      { text: 'Cancel', value: null, style: 'cancel' },
      { text: 'Delete', value: 'one', style: 'destructive', icon: 'trash' },
    ],
    {
      entry: transaction,
      plainMessage: `${activityTitle(transaction)} · ${formatINR(transaction.amountPaise)}${purpose}\n${formatDateTime(transaction.occurredAt)}\n\nThis cannot be undone.`,
    },
  );
}

/**
 * Returns deleteWithConfirm(transaction), used by every list and the edit
 * screen: asks first, deletes, then calls onDeleted (usually a reload).
 * A delete that would leave money back too large, or a shop with more paid than taken, is refused.
 * Resolves to true once deleted, false when refused, canceled or failed.
 */
export function useDeleteTransaction(onDeleted) {
  const db = useSQLiteContext();
  return useCallback(
    async (transaction) => {
      try {
        // The reason is shown before asking, so you are not asked for nothing.
        const reason = await whyNotDelete(db, [transaction.id]);
        if (reason) {
          showProblem('Cannot delete', reason);
          return false;
        }
        if (!(await confirmDelete(transaction))) {
          return false;
        }
        await deleteTransactions(db, [transaction.id]);
        showMessage('Transaction deleted');
        onDeleted?.();
        return true;
      } catch (error) {
        showError('Could not delete', error);
        return false;
      }
    },
    [db, onDeleted],
  );
}
