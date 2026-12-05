import Icon from './Icon.jsx';

// A PIN box that shows dots: 4 needed, 2 more optional. A real (invisible) input sits on top,
// so the phone's number keyboard, paste and screen readers all work as usual.
export default function PinField({ id, label, value, onChange, ok = '', hideLabel = false, autoFocus = false }) {
  return (
    <div className="pin-field">
      <label htmlFor={id} className={hideLabel ? 'visually-hidden' : undefined}>{label}</label>
      <div className={ok ? 'pin-box ok' : 'pin-box'}>
        <input
          id={id}
          className="pin-in"
          type="text" autoCorrect="off" autoCapitalize="off" spellCheck={false}
          inputMode="numeric"
          pattern="[0-9]*"
          autoComplete="off"
          maxLength={6}
          autoFocus={autoFocus}
          value={value}
          onChange={(e) => onChange(e.target.value.replace(/\D/g, '').slice(0, 6))}
        />
        <span className="pin-dots" aria-hidden="true">
          {Array.from({ length: 6 }, (_, i) => (
            <span key={i} className={i < value.length ? 'dot on' : i === value.length ? 'dot next' : i < 4 ? 'dot' : 'dot extra'} />
          ))}
        </span>
      </div>
      {ok && <span className="pin-ok" role="status"><Icon name="check" size={16} /> {ok}</span>}
    </div>
  );
}
