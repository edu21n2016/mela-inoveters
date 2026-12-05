import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import Calculator from './calculator/Calculator.jsx';
import { isSetUp, checkPin, checkRecoveryCode } from './lib/pin.js';
import { getMeta, setMeta } from './lib/db.js';
import { hiddenAllowed } from './lib/privacy.js';
import { startOutbox } from './lib/outbox.js';
import { sendDuressAlert } from './lib/alerts.js';
import { shakeDetector } from './lib/motion.js';

// Demo site only: a one-time note for judges (not in a real release build).
const JudgeNote = import.meta.env.VITE_DEMO === '1' ? lazy(() => import('./demo/JudgeNote.jsx')) : null;

// The private screens load only after a PIN opens them: the first download is just the
// calculator (fast on 2G), and it contains no Mela text.
const Setup = lazy(() => import('./vault/Setup.jsx'));
const Recover = lazy(() => import('./vault/Recover.jsx'));
const Vault = lazy(() => import('./vault/Vault.jsx'));
// What the emergency PIN opens: an ordinary period tracker, no Mela in it.
const Cycle = lazy(() => import('./cycle/Cycle.jsx'));

const AUTO_LOCK_MS = 60_000;

// Explains in the browser console (F12) why the hidden entry did not open. Development only.
const devLog = (msg) => import.meta.env.DEV && console.info(`[Mela dev] ${msg}`);

export default function App() {
  // screen: 'calc' | 'setup' | 'recover' | 'vault' | 'decoy'
  const [screen, setScreen] = useState('calc');
  const [key, setKey] = useState(null); // AES key, held only in memory while unlocked
  const [lang, setLang] = useState('en');
  const [firstRun, setFirstRun] = useState(false);
  const [recoveryCode, setRecoveryCode] = useState(''); // typed on the calculator for "Forgot PIN"
  const idleTimer = useRef(null);
  // No idle lock while any of these is on: navigating (she walks without touching), recording,
  // or a recovery code on screen (she is writing it down).
  const keepAwake = useRef(new Set());
  const setKeepAwake = useCallback((who, on) => {
    if (on) keepAwake.current.add(who);
    else keepAwake.current.delete(who);
  }, []);

  useEffect(() => {
    startOutbox();
    getMeta('lang').then((l) => l && setLang(l));
  }, []);

  // Quick exit / lock: forget the key, show the calculator, leave no "back" path (FR-1.3, FR-1.6).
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
    window.history.pushState({ p: 1 }, '', '/'); // so the phone's Back gesture lands on lock()
    setScreen(next);
  };

  // Auto-lock on inactivity, screen off or app switch (FR-1.8).
  useEffect(() => {
    if (screen === 'calc') return undefined;
    const reset = () => {
      clearTimeout(idleTimer.current);
      idleTimer.current = setTimeout(() => (keepAwake.current.size ? reset() : lock()), AUTO_LOCK_MS);
    };
    // Every fast way out → calculator: screen off / app switch, Back, Esc, shaking the phone.
    const onHide = () => document.visibilityState === 'hidden' && !hiddenAllowed() && lock();
    const onKey = (e) => e.key === 'Escape' && lock();
    const onMotion = shakeDetector(lock);
    const events = ['pointerdown', 'keydown', 'touchstart'];
    events.forEach((e) => window.addEventListener(e, reset));
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('popstate', lock);
    window.addEventListener('keydown', onKey);
    window.addEventListener('devicemotion', onMotion);
    reset();
    return () => {
      clearTimeout(idleTimer.current);
      events.forEach((e) => window.removeEventListener(e, reset));
      document.removeEventListener('visibilitychange', onHide);
      window.removeEventListener('popstate', lock);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('devicemotion', onMotion);
    };
  }, [screen, lock]);

  // Called by the calculator after: hold + → digits → =. Returns true if it opened something.
  async function onSecret(pin) {
    try {
      return await openWithPin(pin);
    } catch (err) {
      // Never show an error on the calculator (that would reveal the app). Developers only.
      devLog(`Hidden entry failed: ${err}`);
      return false;
    }
  }

  async function openWithPin(pin) {
    if (!(await isSetUp())) {
      // First time: only hold + then = with NOTHING typed opens setup. A typed number stays a sum.
      if (pin) {
        devLog('Not set up yet: hold +, then press = without typing a number.');
        return false;
      }
      openPrivate('setup');
      return true;
    }
    if (pin.length === 16) {
      // Forgot PIN: hold +, type the 16-digit recovery code, press =. Only the right code opens
      // the new-PIN page, so the calculator never shows that Mela exists to someone without it.
      if (!(await checkRecoveryCode(pin))) {
        devLog('Not the recovery code (counts as a wrong PIN).');
        return false;
      }
      setRecoveryCode(pin);
      openPrivate('recover');
      return true;
    }
    const res = await checkPin(pin);
    if (res.mode === 'wrong') devLog('Wrong PIN. (In the real app, 5 wrong PINs block the hidden entry: 5, 5, 15, 30, then 60 minutes.)');
    if (res.mode === 'locked') devLog('Blocked after too many wrong PINs. To reset: clear site data for this address.');
    if (res.mode === 'vault') {
      setKey(res.key);
      openPrivate('vault');
      return true;
    }
    if (res.mode === 'duress') {
      openPrivate('decoy');
      sendDuressAlert('duress_pin'); // silent alert (FR-1.4), queued if offline
      return true;
    }
    return false; // wrong PIN or locked out: the calculator just shows the number
  }

  const changeLang = async (l) => {
    setLang(l);
    await setMeta('lang', l);
  };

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
  } else if (screen === 'decoy') {
    page = <Cycle lang={lang} onExit={lock} />;
  } else if (screen === 'vault') {
    page = (
      <Vault
        cryptoKey={key}
        decoy={false}
        lang={lang}
        onLang={changeLang}
        firstRun={firstRun}
        onExit={lock}
        onKeepAwake={setKeepAwake}
      />
    );
  }
  if (!page) return (
    <>
      <Calculator onSecret={onSecret} />
      {JudgeNote && <Suspense fallback={null}><JudgeNote /></Suspense>}
    </>
  );
  return <Suspense fallback={<div className="shell" />}>{page}</Suspense>;
}
