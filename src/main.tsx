import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import './index.css';
import './i18n';
import App from './App.tsx';
import {CheckSplitProvider} from './context/CheckSplitContext';
import {ThemeProvider} from './context/ThemeContext';
import {mockReceiptOCR} from './utils/mockOCR';

// The public site can't scan receipts: it has no accounts, and every scan costs
// money. Only the embedded version can (src/embed), through its host page.
const scanReceipt = import.meta.env.VITE_DEMO ? mockReceiptOCR : null;

// Initialize Google Ad Placement API
(window as Window & {adConfig?: (o: object) => void}).adConfig?.({
  preloadAdBreaks: 'auto',
  sound: 'off',
});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ThemeProvider>
      <CheckSplitProvider>
        <App scanReceipt={scanReceipt} />
      </CheckSplitProvider>
    </ThemeProvider>
  </StrictMode>,
);
