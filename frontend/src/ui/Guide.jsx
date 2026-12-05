import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { answer, STARTERS } from '../guide/answers.js';
import Logo from './Logo.jsx';
import Icon from './Icon.jsx';

// "Ask Mela": a guide to using the app (PROTOTYPE). Answers come from a list on this phone;
// nothing she types is sent anywhere or saved. Closing it clears the chat.
export default function Guide({ s, lang, onClose }) {
  const [chat, setChat] = useState([{ from: 'mela', lines: [s.guideHello] }]);
  const [text, setText] = useState('');
  const end = useRef(null);
  const box = useRef(null);

  // Move focus into the guide when it opens, and back to what opened it when it closes.
  useEffect(() => {
    const opener = document.activeElement;
    box.current?.focus();
    return () => opener?.focus?.();
  }, []);

  useEffect(() => { end.current?.scrollIntoView({ block: 'end', behavior: 'smooth' }); }, [chat]);
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const ask = (q) => {
    if (!q.trim()) return;
    setChat((c) => [...c, { from: 'her', lines: [q.trim()] }, { from: 'mela', lines: answer(q) }]);
    setText('');
  };

  // Rendered at the page root so it can cover the whole window (a side panel on PCs).
  return createPortal(
    <div className="sheet-backdrop" role="dialog" aria-modal="true" aria-labelledby="guide-title" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="sheet glass guide" ref={box} tabIndex={-1}>
        <header className="guide-head">
          <span className="guide-face"><Logo size={26} /></span>
          <span className="row-text">
            <strong id="guide-title">{s.guideTitle}</strong>
            <span>{s.guideSub}</span>
          </span>
          <button type="button" className="round" aria-label={s.close} onClick={onClose}><Icon name="close" size={20} /></button>
        </header>

        <div className="guide-chat" aria-live="polite">
          {chat.map((m, i) => (
            <div key={i} className={`bubble ${m.from}`}>
              {m.lines.map((l, j) => <p key={j}>{l}</p>)}
            </div>
          ))}
          <div ref={end} />
        </div>

        <div className="guide-starters" aria-label={s.guideTry}>
          {STARTERS.map((q) => (
            <button key={q} type="button" className="starter" onClick={() => ask(q)}>{q}</button>
          ))}
        </div>

        <form className="guide-ask" onSubmit={(e) => { e.preventDefault(); ask(text); }}>
          <label htmlFor="guide-q" className="visually-hidden">{s.guideAsk}</label>
          <input id="guide-q" value={text} onChange={(e) => setText(e.target.value)} placeholder={s.guideAsk} autoComplete="off" />
          <button type="submit" className="guide-send" aria-label={s.guideSend} disabled={!text.trim()}><Icon name="send" size={20} /></button>
        </form>
        <p className="guide-note">{lang === 'en' ? s.guideNote : `${s.guideNote} ${s.guideEnglish}`}</p>
      </div>
    </div>,
    document.body,
  );
}
