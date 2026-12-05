import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import Calculator from './calculator/Calculator.jsx';
import { checkPin, isSetUp } from './lib/pin.js';

// Private screens load only after a PIN opens them: the first download is just the calculator
// (fast on a slow network) and holds no Mela text.
const Setup = lazy(() => import('./vault/Setup.jsx'));
const Vault = lazy(() => import('./vault/Vault.jsx'));

const AUTO_LOCK_MS = 60_000; // 1 minute untouched → back to the calculator

const devLog = (msg) => import.meta.env.DEV && console.info(`[dev] ${msg}`);

export default function App() {
  // screen: 'calc' | 'setup' | 'vault' | 'sos'
  const [screen, setScreen] = useState('calc');
  const [, setKey] = useState(null); // vault key: only in memory, only while open
  const [lang] = useState('en');
  const keepAwake = useRef(false);

  // Every way out: forget the key, show the calculator, leave no "back" page.
  const lock = useCallback(() => {
    setKey(null);
    setScreen('calc');
    keepAwake.current = false;
    window.history.replaceState(null, '', '/');
  }, []);

  const open = (next) => {
    window.history.replaceState(null, '', '/');
    window.history.pushState({ mela: 1 }, '', '/'); // the phone's Back gesture then calls lock()
    setScreen(next);
  };

  // While open: auto-lock when untouched, and lock on Back, Esc or leaving the app.
  useEffect(() => {
    if (screen === 'calc') return undefined;
    let timer;
    const restart = () => {
      clearTimeout(timer);
      timer = setTimeout(() => (keepAwake.current ? restart() : lock()), AUTO_LOCK_MS);
    };
    const onHide = () => document.visibilityState === 'hidden' && lock();
    const onEsc = (e) => e.key === 'Escape' && lock();
    const activity = ['pointerdown', 'keydown', 'touchstart'];
    activity.forEach((e) => window.addEventListener(e, restart));
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('popstate', lock);
    window.addEventListener('keydown', onEsc);
    restart();
    return () => {
      clearTimeout(timer);
      activity.forEach((e) => window.removeEventListener(e, restart));
      document.removeEventListener('visibilitychange', onHide);
      window.removeEventListener('popstate', lock);
      window.removeEventListener('keydown', onEsc);
    };
  }, [screen, lock]);

  // Called by the calculator after: hold + → digits → =.
  async function onSecret(pin) {
    try {
      if (!(await isSetUp())) {
        // First time: only hold + then = with NOTHING typed opens setup.
        if (pin) return devLog('Not set up yet: hold +, then press = without typing.');
        return open('setup');
      }
      const res = await checkPin(pin);
      if (res.mode === 'vault') {
        setKey(res.key);
        return open('vault');
      }
      if (res.mode === 'sos') return open('sos'); // the silent alert is added in the SOS step
      devLog(res.mode === 'waiting' ? 'Too many wrong PINs: wait.' : 'Wrong PIN.');
    } catch (err) {
      // Never show an error on the calculator: that would reveal the app.
      devLog(`Hidden entry failed: ${err}`);
    }
  }

  let page = null;
  if (screen === 'setup') {
    page = (
      <Setup
        lang={lang}
        onKeepAwake={(on) => (keepAwake.current = on)}
        onDone={(key) => {
          setKey(key);
          setScreen('vault');
        }}
        onCancel={lock}
      />
    );
  } else if (screen === 'vault' || screen === 'sos') {
    page = <Vault lang={lang} onExit={lock} />;
  }

  if (!page) return <Calculator onSecret={onSecret} />;
  return <Suspense fallback={<div className="panel" />}>{page}</Suspense>;
}
