// Shows the app's popups (src/utils/dialogQueue.js) one at a time with
// AppDialog. Mounted once in src/app/_layout.js, above every screen.

import { useEffect, useState } from 'react';
import { answerDialog, setDialogHost } from '../../utils/dialogQueue';
import { AppDialog } from './AppDialog';

export function DialogHost() {
  const [popup, setPopup] = useState(null);
  useEffect(() => setDialogHost(setPopup), []);
  if (!popup) {
    return null;
  }
  return (
    <AppDialog
      // A new popup right after another starts fresh (and zooms in again).
      key={popup.id}
      visible
      title={popup.title}
      message={popup.message}
      tone={popup.tone}
      entry={popup.entry}
      buttons={popup.buttons}
      onAnswer={answerDialog}
    />
  );
}
