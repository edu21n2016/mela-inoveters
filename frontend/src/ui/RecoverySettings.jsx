import { useEffect, useState } from 'react';
import { fakeRecoveryCode, hasRecoveryCode, makeRecoveryCode } from '../lib/pin.js';
import PinSheet from './PinSheet.jsx';
import RecoveryCode from './RecoveryCode.jsx';
import Icon from './Icon.jsx';
import { dialogFocus } from './dialogFocus.js';

// Settings: make a new recovery code (needs her PIN). The new code replaces the old one only when
// she taps "I wrote it down", so a lock or PIN check in between never leaves her without a code.
// Emergency-PIN (decoy) mode shows a code that looks real but is never stored.
export default function RecoverySettings({ s, decoy = false, onBusy }) {
  const [has, setHas] = useState(true);
  const [asking, setAsking] = useState(false);
  const [code, setCode] = useState(null); // { code, save }

  useEffect(() => { hasRecoveryCode().then(setHas); }, []);
  useEffect(() => { onBusy?.(asking || Boolean(code)); }, [asking, code, onBusy]);

  return (
    <div className={has ? 'rec-set' : 'rec-set missing'}>
      <div className="rec-set-head">
        <Icon name="shield" size={20} />
        <strong>{s.recSettingsTitle}</strong>
      </div>
      <p className="hint">{has ? s.recSettingsOn : s.recSettingsOff}</p>
      <button type="button" className={has ? 'with-icon' : 'primary with-icon'} onClick={() => setAsking(true)}>
        <Icon name="lock" size={18} /> {s.recMake}
      </button>

      {asking && (
        <PinSheet
          s={s}
          decoy={decoy}
          title={s.recPinTitle}
          text={s.recText}
          okLabel={s.recMake}
          onCancel={() => setAsking(false)}
          onOk={async (pin) => {
            const c = decoy ? { code: fakeRecoveryCode(), save: async () => {} } : await makeRecoveryCode(pin);
            setAsking(false);
            if (c) setCode(c);
          }}
        />
      )}
      {code && (
        <div className="sheet-backdrop" role="dialog" ref={dialogFocus} aria-modal="true" aria-labelledby="rec-new-title">
          <div className="sheet glass rec-sheet">
            <h2 id="rec-new-title">{s.recTitle}</h2>
            <p className="hint">{s.recText}</p>
            <RecoveryCode s={s} code={code.code} />
            <button
              type="button"
              className="primary wide-btn"
              onClick={async () => { await code.save(); setHas(true); setCode(null); }}
            >{s.recDone}</button>
          </div>
        </div>
      )}
    </div>
  );
}
