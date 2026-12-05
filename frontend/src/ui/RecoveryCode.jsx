import { formatCode } from '../lib/pin.js';
import Icon from './Icon.jsx';

// Shows the recovery code once, big and in groups of 4 so it is easy to copy onto paper.
// No "copy" button on purpose: the clipboard is easy for someone else to read later.
export default function RecoveryCode({ s, code }) {
  return (
    <div className="rec-code-box">
      <p className="rec-code" aria-label={code.split('').join(' ')}>
        {formatCode(code)
          .split(' ')
          .map((group, i) => (
            <span key={i}>{group}</span>
          ))}
      </p>
      <ul className="rec-points">
        <li>
          <Icon name="note" size={18} />
          <span>{s.recKeep}</span>
        </li>
        <li>
          <Icon name="lock" size={18} />
          <span>{s.recOnce}</span>
        </li>
        <li>
          <Icon name="plus" size={18} />
          <span>{s.recHowTo}</span>
        </li>
      </ul>
    </div>
  );
}
