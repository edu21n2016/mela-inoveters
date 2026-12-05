import { useEffect, useRef, useState } from 'react';

// All capture happens inside the page (getUserMedia + MediaRecorder), so nothing
// is written to the phone's gallery or downloads folder (FR-2.1, FR-2.2).

const LIMITS = { audio: 10 * 60_000, video: 2 * 60_000 };

function stopStream(stream) {
  stream?.getTracks().forEach((tr) => tr.stop());
}

function pickMime(kind) {
  const options = kind === 'audio'
    ? ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4']
    : ['video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4'];
  return options.find((m) => window.MediaRecorder?.isTypeSupported?.(m)) || '';
}

export function PhotoCapture({ s, onDone, onCancel }) {
  const video = useRef(null);
  const [stream, setStream] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let st;
    let closed = false; // screen closed before the camera finished starting?
    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: 'environment' }, audio: false })
      .then((x) => {
        if (closed) return stopStream(x); // switch it off at once: no camera left running
        st = x;
        setStream(x);
        if (video.current) video.current.srcObject = x;
      })
      .catch(() => setError(s.cameraDenied));
    return () => {
      closed = true;
      stopStream(st);
    };
  }, [s.cameraDenied]);

  function snap() {
    const v = video.current;
    if (!v?.videoWidth) return; // camera not ready yet: an empty photo would be worse than a second tap
    const canvas = document.createElement('canvas');
    canvas.width = v.videoWidth;
    canvas.height = v.videoHeight;
    canvas.getContext('2d').drawImage(v, 0, 0);
    canvas.toBlob((blob) => {
      stopStream(stream);
      onDone(blob);
    }, 'image/jpeg', 0.85);
  }

  if (error) return <Overlay><p className="error">{error}</p><div className="row"><button type="button" onClick={onCancel}>{s.cancel}</button></div></Overlay>;
  return (
    <Overlay>
      <video ref={video} autoPlay playsInline muted className="preview" />
      <div className="row">
        <button type="button" onClick={() => { stopStream(stream); onCancel(); }}>{s.cancel}</button>
        <button type="button" className="primary" onClick={snap} disabled={!stream}>{s.photo}</button>
      </div>
    </Overlay>
  );
}

// Voice or video recording, with an optional black "dark screen" (team FR-2.3):
// the screen looks switched off; double-tap anywhere stops recording.
// Note: the phone/browser's own mic or camera indicator can NOT be hidden.
// If Mela locks while recording (idle, screen off, quick exit), the recording is SAVED, not lost:
// the parent's onDone still holds her key. A wake lock keeps the phone's own screen timeout away.
export function MediaCapture({ kind, s, onDone, onCancel }) {
  const recorder = useRef(null);
  const chunks = useRef([]);
  const preview = useRef(null);
  const [state, setState] = useState('starting'); // starting | recording | error
  const [dark, setDark] = useState(false);
  const [secs, setSecs] = useState(0);
  const lastTap = useRef(0);

  useEffect(() => {
    let st;
    let tick;
    let limit;
    let closed = false; // screen closed before the mic/camera finished starting?
    let wake = null;
    navigator.wakeLock?.request('screen').then((w) => { if (closed) w.release(); else wake = w; }).catch(() => {});
    const constraints = kind === 'audio' ? { audio: true } : { audio: true, video: { facingMode: 'environment' } };
    navigator.mediaDevices
      .getUserMedia(constraints)
      .then((x) => {
        if (closed) return stopStream(x); // switch it off at once: no mic/camera left running
        st = x;
        if (preview.current) preview.current.srcObject = x;
        const mimeType = pickMime(kind);
        const rec = new MediaRecorder(x, mimeType ? { mimeType } : undefined);
        rec.ondataavailable = (e) => e.data.size && chunks.current.push(e.data);
        rec.onstop = () => {
          stopStream(x);
          onDone(new Blob(chunks.current, { type: rec.mimeType || mimeType }));
        };
        recorder.current = rec;
        rec.start(1000);
        setState('recording');
        tick = setInterval(() => setSecs((n) => n + 1), 1000);
        limit = setTimeout(() => rec.state === 'recording' && rec.stop(), LIMITS[kind]);
      })
      .catch(() => setState('error'));
    return () => {
      closed = true;
      clearInterval(tick);
      clearTimeout(limit);
      wake?.release().catch(() => {});
      // Leaving while recording (Mela locked): stop and SAVE what was recorded. onstop saves it.
      if (recorder.current?.state === 'recording') recorder.current.stop();
      else stopStream(st);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kind]);

  const stop = () => recorder.current?.state === 'recording' && recorder.current.stop();

  if (state === 'error') return <Overlay><p className="error">{s.cameraDenied}</p><div className="row"><button type="button" onClick={onCancel}>{s.cancel}</button></div></Overlay>;

  if (dark) {
    return (
      <div
        className="dark"
        role="button"
        tabIndex={0}
        aria-label={s.darkHint}
        onPointerUp={() => {
          const now = Date.now();
          if (now - lastTap.current < 400) stop();
          lastTap.current = now;
        }}
      />
    );
  }

  const mm = String(Math.floor(secs / 60)).padStart(2, '0');
  const ss = String(secs % 60).padStart(2, '0');
  return (
    <Overlay>
      {kind === 'video' && <video ref={preview} autoPlay playsInline muted className="preview" />}
      <p className="rec" aria-live="polite">● {s.recording} {mm}:{ss}</p>
      <div className="row">
        <button type="button" onClick={() => setDark(true)}>{s.darkScreen}</button>
        <button type="button" className="primary" onClick={stop}>{s.stop}</button>
      </div>
    </Overlay>
  );
}

export function NoteCapture({ s, onDone, onCancel }) {
  const [text, setText] = useState('');
  return (
    <Overlay>
      <label htmlFor="note" className="form">
        {s.writeNote}
        <textarea id="note" rows={8} value={text} onChange={(e) => setText(e.target.value)} />
      </label>
      <div className="row">
        <button type="button" onClick={onCancel}>{s.cancel}</button>
        <button type="button" className="primary" disabled={!text.trim()} onClick={() => onDone(text.trim())}>{s.saveNote}</button>
      </div>
    </Overlay>
  );
}

function Overlay({ children }) {
  return <div className="overlay">{children}</div>;
}
