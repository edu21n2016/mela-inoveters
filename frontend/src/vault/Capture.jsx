import { useEffect, useRef, useState } from 'react';
import Icon from '../ui/Icon.jsx';

// All capture happens inside the page (getUserMedia + MediaRecorder), so nothing is written
// to the phone's gallery or downloads folder.

const LIMITS = { audio: 10 * 60_000, video: 2 * 60_000 }; // longest recording

const stopStream = (stream) => stream?.getTracks().forEach((track) => track.stop());

function pickMime(kind) {
  const options =
    kind === 'audio'
      ? ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4']
      : ['video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4'];
  return options.find((m) => window.MediaRecorder?.isTypeSupported?.(m)) || '';
}

function Overlay({ children }) {
  return <div className="overlay">{children}</div>;
}

function Denied({ s, onCancel }) {
  return (
    <Overlay>
      <p className="error">{s.cameraDenied}</p>
      <div className="row">
        <button type="button" className="btn" onClick={onCancel}>
          {s.cancel}
        </button>
      </div>
    </Overlay>
  );
}

export function PhotoCapture({ s, onDone, onCancel }) {
  const video = useRef(null);
  const [stream, setStream] = useState(null);
  const [denied, setDenied] = useState(false);

  useEffect(() => {
    let st;
    let closed = false; // closed before the camera started? then switch it off at once
    navigator.mediaDevices
      ?.getUserMedia({ video: { facingMode: 'environment' }, audio: false })
      .then((x) => {
        if (closed) return stopStream(x);
        st = x;
        setStream(x);
        if (video.current) video.current.srcObject = x;
      })
      .catch(() => setDenied(true));
    if (!navigator.mediaDevices) setDenied(true);
    return () => {
      closed = true;
      stopStream(st);
    };
  }, []);

  function snap() {
    const v = video.current;
    if (!v?.videoWidth) return; // camera not ready: an empty photo is worse than a second tap
    const canvas = document.createElement('canvas');
    canvas.width = v.videoWidth;
    canvas.height = v.videoHeight;
    canvas.getContext('2d').drawImage(v, 0, 0);
    canvas.toBlob(
      (blob) => {
        stopStream(stream);
        onDone(blob);
      },
      'image/jpeg',
      0.85,
    );
  }

  if (denied) return <Denied s={s} onCancel={onCancel} />;
  return (
    <Overlay>
      <video ref={video} autoPlay playsInline muted className="preview" />
      <div className="row">
        <button
          type="button"
          className="btn"
          onClick={() => {
            stopStream(stream);
            onCancel();
          }}
        >
          {s.cancel}
        </button>
        <button type="button" className="primary with-icon" onClick={snap} disabled={!stream}>
          <Icon name="camera" size={20} /> {s.photo}
        </button>
      </div>
    </Overlay>
  );
}

// Voice or video. "Dark screen" makes the phone look switched off; double-tap anywhere stops.
// The browser's own mic/camera indicator can NOT be hidden (the phone shows it).
// If Mela locks while recording (idle, screen off, quick exit), the recording is SAVED, not lost.
// A wake lock keeps the phone's own screen timeout away while recording.
export function MediaCapture({ kind, s, onDone, onCancel }) {
  const recorder = useRef(null);
  const chunks = useRef([]);
  const preview = useRef(null);
  const lastTap = useRef(0);
  const [state, setState] = useState('starting'); // starting | recording | denied
  const [dark, setDark] = useState(false);
  const [secs, setSecs] = useState(0);

  useEffect(() => {
    let st;
    let tick;
    let limit;
    let wake = null;
    let closed = false;
    navigator.wakeLock
      ?.request('screen')
      .then((w) => (closed ? w.release() : (wake = w)))
      .catch(() => {});
    const constraints = kind === 'audio' ? { audio: true } : { audio: true, video: { facingMode: 'environment' } };
    if (!navigator.mediaDevices || !window.MediaRecorder) {
      setState('denied');
      return undefined;
    }
    navigator.mediaDevices
      .getUserMedia(constraints)
      .then((x) => {
        if (closed) return stopStream(x);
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
      .catch(() => setState('denied'));
    return () => {
      closed = true;
      clearInterval(tick);
      clearTimeout(limit);
      wake?.release().catch(() => {});
      // Leaving while recording (Mela locked): stop, and onstop saves what was recorded.
      if (recorder.current?.state === 'recording') recorder.current.stop();
      else stopStream(st);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kind]);

  const stop = () => recorder.current?.state === 'recording' && recorder.current.stop();

  if (state === 'denied') return <Denied s={s} onCancel={onCancel} />;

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

  const time = `${String(Math.floor(secs / 60)).padStart(2, '0')}:${String(secs % 60).padStart(2, '0')}`;
  return (
    <Overlay>
      {kind === 'video' && <video ref={preview} autoPlay playsInline muted className="preview" />}
      <p className="rec" aria-live="polite">
        <span className="rec-dot" /> {s.recording} {time}
      </p>
      <div className="row">
        <button type="button" className="btn" onClick={() => setDark(true)}>
          {s.darkScreen}
        </button>
        <button type="button" className="primary" onClick={stop} disabled={state !== 'recording'}>
          {s.stop}
        </button>
      </div>
    </Overlay>
  );
}

export function NoteCapture({ s, onDone, onCancel }) {
  const [text, setText] = useState('');
  return (
    <Overlay>
      <label htmlFor="note" className="field">
        <span>{s.writeNote}</span>
        <textarea id="note" rows={8} value={text} onChange={(e) => setText(e.target.value)} autoFocus />
      </label>
      <div className="row">
        <button type="button" className="btn" onClick={onCancel}>
          {s.cancel}
        </button>
        <button type="button" className="primary" disabled={!text.trim()} onClick={() => onDone(text.trim())}>
          {s.saveNote}
        </button>
      </div>
    </Overlay>
  );
}
