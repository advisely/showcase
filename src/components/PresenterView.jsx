import { useEffect, useState } from 'react';
import { formatElapsed } from '../utils/camera';
import SceneThumbnail from './SceneThumbnail';

const button = { background: '#3a3a3a', border: 'none', borderRadius: 8, color: 'white', cursor: 'pointer', fontSize: 16, padding: '12px 18px' };
const heading = { color: '#aaa', fontSize: 14, fontWeight: 500, margin: '0 0 8px' };

/** What only the presenter sees, in a window of its own: notes, the next scene and the time. */
const PresenterView = ({ scenes, index, startedAt, onShow }) => {
  const [since, setSince] = useState(startedAt);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(timer);
  }, []);

  // The window can open on the screen the audience sees
  const [notesShown, setNotesShown] = useState(false);

  const scene = scenes[index];
  const next = scenes[index + 1];

  return (
    <main style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 320px', gap: 24, padding: 24, minHeight: '100vh', boxSizing: 'border-box' }}>
      <section aria-label="Current scene">
        <h1 style={{ fontSize: 22, margin: '0 0 4px' }}>{scene.name}</h1>
        <p style={heading}>Scene {index + 1} of {scenes.length}</p>
        {notesShown ? (
          <p data-testid="notes" style={{ fontSize: 22, lineHeight: 1.5, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{scene.notes || 'No notes for this scene.'}</p>
        ) : (
          <>
            <p style={{ fontSize: 18, lineHeight: 1.5 }}>Move this window to your own screen first.</p>
            <button style={button} onClick={() => setNotesShown(true)}>Show notes</button>
          </>
        )}
      </section>
      <aside aria-label="Next and time">
        <h2 style={heading}>Time</h2>
        <p style={{ display: 'flex', alignItems: 'center', gap: 16, margin: '0 0 24px' }}>
          <span role="timer" style={{ fontSize: 40, fontVariantNumeric: 'tabular-nums' }}>{formatElapsed(Math.max(0, Math.floor((now - since) / 1000)))}</span>
          <button style={button} onClick={() => { setSince(Date.now()); setNow(Date.now()); }}>Restart</button>
        </p>
        <h2 style={heading}>Next: {next ? next.name : 'end of the presentation'}</h2>
        {next && <SceneThumbnail area={next.area} width={320} />}
        <p style={{ display: 'flex', gap: 12, marginTop: 24 }}>
          <button style={{ ...button, opacity: index === 0 ? 0.5 : 1 }} disabled={index === 0} onClick={() => onShow(index - 1)}>Previous</button>
          <button style={{ ...button, opacity: next ? 1 : 0.5, flex: 1 }} disabled={!next} onClick={() => onShow(index + 1)}>Next</button>
        </p>
      </aside>
    </main>
  );
};

export default PresenterView;
