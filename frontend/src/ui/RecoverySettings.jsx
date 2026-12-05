import { useEffect, useState } from 'react';
import { fakeRecoveryCode, hasRecoveryCode, makeRecoveryCode } from '../lib/pin.js';
import { dialogFocus } from './dialogFocus.js';
import Icon from './Icon.jsx';
import PinSheet from './PinSheet.jsx';
import RecoveryCode from './RecoveryCode.jsx';

// Settings: make a new recovery code (needs her PIN). The new code replaces the old one only when
// she taps "I wrote it down", so a lock in between never leaves her without a working code.
// Emergency-PIN (decoy) mode shows a code that looks real but is never saved.
export default function RecoverySettings({ s, decoy = false, onBusy }) {
  const [has, setHas] = useState(true);
  const [asking, setAsking] = useState(false);
  const [fresh, setFresh] = useState(null); // { code, save }

  useEffect(() => {
    hasRecoveryCode().then(setHas);
  }, []);

  // While she is asked for the PIN or writes the code down, nothing may lock her out.
  useEffect(() => {
    onBusy?.(asking || Boolean(fresh));
  }, [asking, fresh, onBusy]);

  return (
    <div className="setting">
      <div className="setting-head">
        <Icon name="shield" size={20} />
        <strong>{s.recSettingsTitle}</strong>
      </div>
      <p className="hint">{has ? s.recSettingsOn : s.recSettingsOff}</p>
      <button type="button" className={has ? 'btn with-icon' : 'primary with-icon'} onClick={() => setAsking(true)}>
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
            const made = decoy ? { code: fakeRecoveryCode(), save: async () => {} } : await makeRecoveryCode(pin);
            setAsking(false);
            if (made) setFresh(made);
          }}
        />
      )}

      {fresh && (
        <div className="sheet-backdrop" role="dialog" ref={dialogFocus} aria-modal="true" aria-labelledby="rec-new-title">
          <div className="sheet sheet--wide">
            <h2 id="rec-new-title">{s.recTitle}</h2>
            <p className="hint">{s.recText}</p>
            <RecoveryCode s={s} code={fresh.code} />
            <button
              type="button"
              className="primary"
              onClick={async () => {
                await fresh.save();
                setHas(true);
                setFresh(null);
              }}
            >
              {s.recDone}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
