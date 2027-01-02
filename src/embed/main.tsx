import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import '../index.css';
import '../i18n';
import App from '../App';
import {CheckSplitProvider} from '../context/CheckSplitContext';
import {ThemeProvider} from '../context/ThemeContext';
import {ScanReceipt} from '../types';
import {connectToHost} from './host';

const root = createRoot(document.getElementById('root')!);

// The host is light only, whatever the system or the demo site prefer
const render = (scanReceipt: ScanReceipt | null) =>
  root.render(
    <StrictMode>
      <ThemeProvider forcedTheme="light">
        <CheckSplitProvider>
          <App embedded scanReceipt={scanReceipt} />
        </CheckSplitProvider>
      </ThemeProvider>
    </StrictMode>,
  );

// Without a host that can scan, this is the manual version
render(null);
connectToHost(render);
