// A PIN box that shows dots: 4 needed, 2 more allowed. A real input sits invisibly on top,
// so the phone's number keyboard, paste and screen readers all work normally.
export default function PinField({ id, label, value, onChange, ok = '', autoFocus = false }) {
  return (
    <div className="pin-field">
      <label htmlFor={id}>{label}</label>
      <div className={ok ? 'pin-box pin-box--ok' : 'pin-box'}>
        <input
          id={id}
          className="pin-input"
          type="text"
          inputMode="numeric"
          pattern="[0-9]*"
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          maxLength={6}
          autoFocus={autoFocus}
          value={value}
          onChange={(e) => onChange(e.target.value.replace(/\D/g, '').slice(0, 6))}
        />
        <span className="pin-dots" aria-hidden="true">
          {Array.from({ length: 6 }, (_, i) => {
            const state = i < value.length ? 'on' : i === value.length ? 'next' : i >= 4 ? 'extra' : '';
            return <span key={i} className={`dot ${state}`} />;
          })}
        </span>
      </div>
      {ok && <span className="pin-ok" role="status">✓ {ok}</span>}
    </div>
  );
}
