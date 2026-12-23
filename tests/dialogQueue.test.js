import assert from 'node:assert/strict';
import { test } from 'node:test';
import { answerDialog, enqueueDialog, setDialogHost, toneFor } from '../src/utils/dialogQueue.js';

const OK = [{ text: 'OK', value: true }];
const noFallback = () => assert.fail('the host should show it');

test('dialogQueue: the look follows the buttons unless one is given', () => {
  assert.equal(
    toneFor({
      buttons: [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Delete', style: 'destructive' },
      ],
    }),
    'danger',
  );
  assert.equal(toneFor({ buttons: [{ text: 'Cancel', style: 'cancel' }, { text: 'Combine' }] }), 'info');
  assert.equal(toneFor({ buttons: OK }), 'info');
  assert.equal(toneFor({ tone: 'problem', buttons: OK }), 'problem');
});

test('dialogQueue: popups show one at a time, in order, with their answers', async () => {
  const shown = [];
  const disconnect = setDialogHost((popup) => shown.push(popup?.title ?? null));
  const first = enqueueDialog({ title: 'First', buttons: OK }, noFallback);
  const second = enqueueDialog({ title: 'Second', buttons: OK }, noFallback);
  // Only the first is on screen until it is answered.
  assert.deepEqual(shown, [null, 'First']);
  answerDialog('yes');
  assert.equal(await first, 'yes');
  assert.deepEqual(shown, [null, 'First', 'Second']);
  // Back or a tap outside answers null.
  answerDialog(null);
  assert.equal(await second, null);
  assert.deepEqual(shown, [null, 'First', 'Second', null]);
  disconnect();
});

test('dialogQueue: with no host, the fallback shows the popup and answers it', async () => {
  let fallbackTitle = null;
  const answer = enqueueDialog({ title: 'Early', buttons: OK }, (popup, resolve) => {
    fallbackTitle = popup.title;
    resolve('ok');
  });
  assert.equal(await answer, 'ok');
  assert.equal(fallbackTitle, 'Early');
});
