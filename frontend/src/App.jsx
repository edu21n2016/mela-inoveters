import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import Calculator from './calculator/Calculator.jsx';
import { getMeta, setMeta } from './lib/db.js';
import { shakeDetector } from './lib/motion.js';
import { checkPin, isRecoveryCode, isSetUp } from './lib/pin.js';
import { hiddenAllowed } from './lib/privacy.js';

// Private screens load only after a PIN opens them: the first download is just the calculator
// (fast on a slow network) and holds no Mela text.
const Setup = lazy(() => import('./vault/Setup.jsx'));
const Recover = lazy(() => import('./vault/Recover.jsx'));
const Vault = lazy(() => import('./vault/Vault.jsx'));

const AUTO_LOCK_MS = 60_000; // 1 minute untouched → back to the calculator

// Development only: explains in the console (F12) why the hidden entry did not open.
const devLog = (msg) => import.meta.env.DEV && console.info(`[dev] ${msg}`);

export default function App() {
  // screen: 'calc' | 'setup' | 'recover' | 'vault' | 'decoy' (decoy = opened with the emergency PIN)
  const [screen, setScreen] = useState('calc');
  const [key, setKey] = useState(null); // vault key: only in memory, only while open
  const [lang, setLang] = useState('en');
  const [firstRun, setFirstRun] = useState(false);
  const [recoveryCode, setRecoveryCode] = useState(''); // typed on the calculator for "Forgot PIN"
  // No auto-lock while any of these is on (e.g. she is writing down the recovery code).
  const keepAwake = useRef(new Set());
  const setKeepAwake = useCallback((who, on) => {
    if (on) keepAwake.current.add(who);
    else keepAwake.current.delete(who);
  }, []);

  useEffect(() => {
    getMeta('lang').then((l) => l && setLang(l));
  }, []);

  const changeLang = async (l) => {
    setLang(l);
    await setMeta('lang', l);
  };

  // Every way out: forget the key, show the calculator, leave no "back" page.
  const lock = useCallback(() => {
    setKey(null);
    setScreen('calc');
    setFirstRun(false);
    setRecoveryCode('');
    keepAwake.current.clear();
    window.history.replaceState(null, '', '/');
  }, []);

  const openPrivate = (next) => {
    window.history.replaceState(null, '', '/');
    window.history.pushState({ p: 1 }, '', '/'); // the phone's Back gesture then calls lock()
    setScreen(next);
  };

  // While open: auto-lock when untouched; lock on screen off / app switch, Back, Esc, or a shake.
  useEffect(() => {
    if (screen === 'calc') return undefined;
    let timer;
    const restart = () => {
      clearTimeout(timer);
      timer = setTimeout(() => (keepAwake.current.size ? restart() : lock()), AUTO_LOCK_MS);
    };
    const onHide = () => document.visibilityState === 'hidden' && !hiddenAllowed() && lock();
    const onEsc = (e) => e.key === 'Escape' && lock();
    const onShake = shakeDetector(lock);
    const activity = ['pointerdown', 'keydown', 'touchstart'];
    activity.forEach((e) => window.addEventListener(e, restart));
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('popstate', lock);
    window.addEventListener('keydown', onEsc);
    window.addEventListener('devicemotion', onShake);
    restart();
    return () => {
      clearTimeout(timer);
      activity.forEach((e) => window.removeEventListener(e, restart));
      document.removeEventListener('visibilitychange', onHide);
      window.removeEventListener('popstate', lock);
      window.removeEventListener('keydown', onEsc);
      window.removeEventListener('devicemotion', onShake);
    };
  }, [screen, lock]);

  // Called by the calculator after: hold + → digits → =.
  async function onSecret(pin) {
    try {
      if (!(await isSetUp())) {
        // First time: only hold + then = with NOTHING typed opens setup. A typed number stays a sum.
        if (pin) return devLog('Not set up yet: hold +, then press = without typing a number.');
        return openPrivate('setup');
      }
      if (pin.length === 16) {
        // Forgot PIN: hold +, type the 16-digit recovery code, press =. Only the right code opens
        // the new-PIN page; a wrong one counts as a wrong PIN and the calculator shows nothing.
        if (!(await isRecoveryCode(pin))) return devLog('Not the recovery code (counts as a wrong PIN).');
        setRecoveryCode(pin);
        return openPrivate('recover');
      }
      const res = await checkPin(pin);
      if (res.mode === 'vault') {
        setKey(res.key);
        return openPrivate('vault');
      }
      if (res.mode === 'sos') return openPrivate('decoy'); // the silent alert is added in the SOS step
      devLog(res.mode === 'waiting' ? 'Too many wrong PINs: wait (5, 5, 15, 30, then 60 minutes).' : 'Wrong PIN.');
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
        onLang={changeLang}
        onKeepAwake={(on) => setKeepAwake('setup', on)}
        onDone={(k) => {
          setKeepAwake('setup', false);
          setKey(k);
          setFirstRun(true);
          setScreen('vault');
        }}
        onCancel={lock}
      />
    );
  } else if (screen === 'recover') {
    page = (
      <Recover
        lang={lang}
        code={recoveryCode}
        onDone={(k) => {
          setRecoveryCode('');
          setKey(k);
          setScreen('vault');
        }}
        onCancel={lock}
      />
    );
  } else if (screen === 'vault' || screen === 'decoy') {
    page = (
      <Vault
        cryptoKey={screen === 'vault' ? key : null}
        decoy={screen === 'decoy'}
        lang={lang}
        onLang={changeLang}
        firstRun={firstRun}
        onExit={lock}
        onKeepAwake={setKeepAwake}
      />
    );
  }

  if (!page) return <Calculator onSecret={onSecret} />;
  return <Suspense fallback={<div className="gate" />}>{page}</Suspense>;
}
