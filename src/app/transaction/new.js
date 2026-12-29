import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useEffect, useRef, useState } from 'react';
import { EmptyState, ErrorState, LoadingState } from '../../components/basics/ScreenStates';
import { TransactionForm } from '../../components/form/TransactionForm';
import { INCOME } from '../../constants/categories';
import { listAccounts } from '../../db/accounts';
import { listCategories } from '../../db/categories';
import {
  addDetectedAsTransaction,
  dismissSamePaymentMatch,
  findWaitingMatch,
  getPendingDetected,
  saveAsSamePayment,
} from '../../db/detected';
import { checkReturnAmount, listPeopleNames } from '../../db/people';
import { getLastPaymentMethod } from '../../db/suggestions';
import { createTransaction } from '../../db/transactions';
import { samePaymentQuestion } from '../../domain/doubleEntry';
import { isValidLoanType, LOAN_TYPES, takesDueDate } from '../../domain/entryTypes';
import { detectedPaymentMethod } from '../../domain/reviewChoices';
import { emptyTransactionForm } from '../../domain/transactionForm';
import { formatINR, paiseToInputString } from '../../utils/money';
import { askChoice, showMessage } from '../../utils/notify';
import { paymentSourceText } from '../../utils/sourceApps';

/** The short message after saving. */
function savedMessage(values) {
  if (values.loanType) {
    return 'Saved';
  }
  return values.direction === 'credit' ? 'Income saved' : 'Expense saved';
}

// Opened from Review for a payment that was added or ignored meanwhile.
const ALREADY_HANDLED = 'This payment was already added or ignored.';

export default function NewTransactionScreen() {
  const db = useSQLiteContext();
  const router = useRouter();
  // detectedId: opened with "Edit" from Review Payments (loanType: what was chosen on the card,
  // categoryId: the category picked there, name: the name typed on the card, used instead of
  // the one in the bank message).
  // loanType, person, amountPaise: opened from the Given & Taken tab or a person page.
  // direction: 'credit' opens the form for income (Home's "Add income").
  const { detectedId, loanType, categoryId, name, person, amountPaise, direction } = useLocalSearchParams();
  const [state, setState] = useState({ data: null, error: null });
  const [attempt, setAttempt] = useState(0);
  // The answer to "Is this the same payment?" asked just before saving:
  // { detectedId, same } or null when no bank payment matched.
  const samePayment = useRef(null);

  // Loaded once when the screen opens (not on every focus): the form keeps its own
  // state from here on, and the default time should not change while typing.
  const loadFormData = useCallback(async () => {
    const [categories, accounts, lastPaymentMethod, knownPeople] = await Promise.all([
      listCategories(db),
      listAccounts(db),
      getLastPaymentMethod(db),
      listPeopleNames(db),
    ]);
    let initialValues = emptyTransactionForm(lastPaymentMethod);

    if (detectedId) {
      const detected = await getPendingDetected(db, Number(detectedId), categories);
      if (!detected) {
        throw new Error(ALREADY_HANDLED);
      }
      initialValues = {
        ...initialValues,
        amountText: paiseToInputString(detected.amountPaise),
        direction: detected.direction,
        loanType: isValidLoanType(loanType || null, detected.direction) ? loanType || null : null,
        accountId: detected.accountId,
        categoryId:
          categories.find((category) => category.id === Number(categoryId))?.id ?? detected.suggestedCategoryId,
        occurredAt: detected.postedAt,
        paymentMethod: detectedPaymentMethod(detected),
        merchant: name || detected.counterparty || '',
        reference: detected.reference ?? '',
        sourceText: paymentSourceText(detected.sourcePackage, detected.accountBank),
      };
      return { categories, accounts, knownPeople, initialValues };
    }

    if (direction === 'credit') {
      const income = categories.find((category) => category.name === INCOME);
      initialValues = { ...initialValues, direction: 'credit', categoryId: income?.id ?? null };
    }
    // Opened from the Given & Taken tab or a person page: start with that type
    // (and its Paid/Received side), and the person's name and amount when given.
    if (loanType && LOAN_TYPES[loanType]) {
      initialValues = { ...initialValues, loanType, direction: LOAN_TYPES[loanType].direction };
      if (person) {
        initialValues.merchant = person;
      }
      if (Number(amountPaise) > 0) {
        initialValues.amountText = paiseToInputString(Number(amountPaise));
      }
    }
    return { categories, accounts, knownPeople, initialValues };
  }, [db, detectedId, loanType, categoryId, name, person, amountPaise, direction]);

  useEffect(() => {
    let active = true;
    loadFormData()
      .then((data) => active && setState({ data, error: null }))
      .catch((error) => {
        console.error(error);
        if (active) {
          setState({ data: null, error });
        }
      });
    return () => {
      active = false;
    };
  }, [loadFormData, attempt]);

  function retry() {
    setState({ data: null, error: null });
    setAttempt((count) => count + 1);
  }

  async function handleSubmit(values) {
    const answer = samePayment.current;
    samePayment.current = null;
    if (detectedId) {
      await addDetectedAsTransaction(db, Number(detectedId), values);
    } else if (answer?.same) {
      await saveAsSamePayment(db, answer.detectedId, values);
    } else {
      await createTransaction(db, values);
    }
    if (answer && !answer.same) {
      // The entry is already saved, so a failure here must not show "Could not save".
      await dismissSamePaymentMatch(db, answer.detectedId).catch((error) => console.error(error));
    }
    showMessage(savedMessage(values));
    // New money given or taken opens the person's page, so you see the remaining
    // amount straight away. From a person's page, going back shows it already.
    if (takesDueDate(values.loanType) && !detectedId && !person) {
      router.replace({ pathname: '/person/[name]', params: { name: values.merchant } });
    } else {
      router.back();
    }
  }

  // Money received back or returned always belongs to the person it was opened for.
  const lockPerson = Boolean(person) && Boolean(loanType) && !takesDueDate(loanType);

  async function checkBeforeSave(values) {
    const tooMuch = await checkReturnAmount(db, values);
    if (tooMuch) {
      return { amount: tooMuch };
    }
    samePayment.current = null;
    // An entry typed by hand may be a bank payment already waiting on Review.
    // A bank payment opened from Review is that payment, so it is not asked.
    if (detectedId) {
      return null;
    }
    const match = await findWaitingMatch(db, values);
    if (!match) {
      return null;
    }
    const question = samePaymentQuestion(match);
    const same = await askChoice(question.title, question.message, [
      { text: 'No, keep both', value: false },
      { text: 'Yes, same', value: true },
    ]);
    if (same === null) {
      // Closed without an answer: nothing is saved and the form stays.
      return {};
    }
    samePayment.current = { detectedId: match.id, same };
    return null;
  }

  if (state.error?.message === ALREADY_HANDLED) {
    // Trying again would fail the same way.
    return (
      <EmptyState
        title="Already handled"
        message={ALREADY_HANDLED}
        actionLabel="Go back"
        onAction={() => router.back()}
      />
    );
  }
  if (state.error) {
    return <ErrorState message={state.error.message} onRetry={retry} />;
  }
  if (!state.data) {
    return <LoadingState />;
  }
  return (
    <TransactionForm
      categories={state.data.categories}
      accounts={state.data.accounts}
      knownPeople={state.data.knownPeople}
      initialValues={state.data.initialValues}
      submitLabel="Save"
      onSubmit={handleSubmit}
      lockPerson={lockPerson}
      amountHint={lockPerson && Number(amountPaise) > 0 ? `Remaining amount: ${formatINR(Number(amountPaise))}` : null}
      checkBeforeSave={checkBeforeSave}
      lockSide={Boolean(detectedId)}
    />
  );
}
