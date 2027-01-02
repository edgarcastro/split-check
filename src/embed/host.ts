import {ReceiptScan, ScanReceipt} from '../types';
import {createOCRError} from '../utils/receiptOCR';

// Protocol with the host page, documented in the README. The host is who has
// the session and calls the API: this page never receives a token.

// Tique in Firebase Hosting and its preview channels. Only these pages can get
// the photos of the user.
const HOST_ORIGIN =
  /^https:\/\/(tique-fb79a(--[a-z0-9-]+)?\.web\.app|tique-fb79a\.firebaseapp\.com)$/;
const DEV_HOST_ORIGIN = /^http:\/\/localhost:\d+$/;

const isHostOrigin = (origin: string) =>
  HOST_ORIGIN.test(origin) ||
  (import.meta.env.DEV && DEV_HOST_ORIGIN.test(origin));

type ScanResponse = {id: number} & (
  | {result: ReceiptScan}
  | {error: string} // OCRErrorCode
);

function createScanner(port: MessagePort): ScanReceipt {
  const pending = new Map<number, (response: ScanResponse) => void>();
  let lastId = 0;

  port.onmessage = ({data}: MessageEvent<ScanResponse>) => {
    pending.get(data.id)?.(data);
    pending.delete(data.id);
  };

  return (image) =>
    new Promise((resolve, reject) => {
      const id = ++lastId;
      pending.set(id, (response) => {
        if ('result' in response) resolve(response.result);
        else reject(createOCRError(response.error));
      });
      port.postMessage({type: 'scan', id, image});
    });
}

/**
 * Tell the host page that the app is ready. If it is a known one and answers
 * with a port, onConnect receives a function that scans receipts through it.
 */
export function connectToHost(onConnect: (scanReceipt: ScanReceipt) => void) {
  if (window.parent === window) return;

  window.addEventListener('message', (event) => {
    if (
      event.source === window.parent &&
      isHostOrigin(event.origin) &&
      event.data?.type === 'split-check:connect' &&
      event.ports[0]
    ) {
      onConnect(createScanner(event.ports[0]));
    }
  });

  // Nothing private here, so any origin may receive it
  window.parent.postMessage({type: 'split-check:ready'}, '*');
}
