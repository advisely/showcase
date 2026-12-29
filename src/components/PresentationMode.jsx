import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import useStore from '../store/useStore';
import PresenterView from './PresenterView';
import { cardAt, cardsInView, presentedCamera } from '../utils/camera';

const STEPS = { ArrowRight: 1, ArrowDown: 1, PageDown: 1, ' ': 1, Enter: 1, ArrowLeft: -1, ArrowUp: -1, PageUp: -1, Backspace: -1 };
const IDLE_MS = 3000;

const barButton = { background: 'transparent', border: 'none', color: 'white', cursor: 'pointer', fontSize: 18, minWidth: 44, minHeight: 44 };

/** Runs a presentation: keys, the small control bar, fullscreen, and the presenter's own window. */
const PresentationMode = () => {
  const { index, overview, startedAt } = useStore(state => state.presenting);
  const scenes = useStore(state => state.scenes);
  const showScene = useStore(state => state.showScene);
  const toggleOverview = useStore(state => state.toggleOverview);
  const stopPresenting = useStore(state => state.stopPresenting);
  const setNotification = useStore(state => state.setNotification);
  const [presenterWindow, setPresenterWindow] = useState(null);
  const openWindow = useRef(null); // the same window, for handlers that must not wait for a render
  const [idle, setIdle] = useState(false);

  const openPresenterWindow = useCallback(() => {
    if (openWindow.current) {
      openWindow.current.focus();
      return;
    }
    const opened = window.open('', 'showcase-presenter', 'popup,width=960,height=640');
    if (!opened) {
      setNotification({ message: 'The browser blocked the presenter window. Allow pop-ups for this page and try again.', type: 'warning' });
      return;
    }
    opened.document.title = 'Presenter view - Showcase';
    opened.document.documentElement.lang = 'en';
    opened.document.body.replaceChildren();
    opened.document.body.style.cssText = 'margin:0;background:#1a1a1a;color:#e0e0e0;font-family:system-ui,sans-serif';
    openWindow.current = opened;
    setPresenterWindow(opened);
  }, [setNotification]);

  const handleKey = useCallback((e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (useStore.getState().maximizedCard) {
      // An opened card has its own arrows and Escape, but only in its own window
      if (e.target.ownerDocument === document) return;
      if (e.key === 'Escape') {
        useStore.getState().setMaximizedCard(null);
        return;
      }
    }
    const onButton = e.target.closest?.('button') && (e.key === ' ' || e.key === 'Enter');
    if (onButton) return;
    const current = useStore.getState().presenting.index;
    if (e.key in STEPS) showScene(current + STEPS[e.key]);
    else if (e.key === 'Home') showScene(0);
    else if (e.key === 'End') showScene(Infinity);
    else if (/^[1-9]$/.test(e.key)) showScene(Number(e.key) - 1);
    else if (e.key.toLowerCase() === 'o') toggleOverview();
    else if (e.key.toLowerCase() === 'n') openPresenterWindow();
    else if (e.key === 'Escape') stopPresenting();
    else return;
    e.preventDefault();
  }, [showScene, toggleOverview, openPresenterWindow, stopPresenting]);

  // Capture, so that this decides before an opened card closes itself on the same key
  useEffect(() => {
    document.addEventListener('keydown', handleKey, true);
    return () => document.removeEventListener('keydown', handleKey, true);
  }, [handleKey]);

  // Escape leaves fullscreen without telling the page about the key: it closes an open card first, like Escape itself.
  // With a presenter window the show goes on.
  useEffect(() => {
    const onChange = () => {
      if (document.fullscreenElement) return;
      const { maximizedCard, setMaximizedCard } = useStore.getState();
      if (maximizedCard) setMaximizedCard(null);
      else if (!openWindow.current) stopPresenting();
    };
    document.addEventListener('fullscreenchange', onChange);
    return () => {
      document.removeEventListener('fullscreenchange', onChange);
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    };
  }, [stopPresenting]);

  useEffect(() => {
    if (!presenterWindow) return undefined;
    const closed = () => {
      openWindow.current = null;
      setPresenterWindow(null);
    };
    const close = () => presenterWindow.close();
    presenterWindow.addEventListener('pagehide', closed);
    presenterWindow.document.addEventListener('keydown', handleKey, true);
    window.addEventListener('pagehide', close);
    return () => {
      presenterWindow.removeEventListener('pagehide', closed);
      presenterWindow.document.removeEventListener('keydown', handleKey, true);
      window.removeEventListener('pagehide', close);
    };
  }, [presenterWindow, handleKey]);

  useEffect(() => () => presenterWindow?.close(), [presenterWindow]);

  // The bar fades while nothing moves
  useEffect(() => {
    let timer;
    const wake = () => {
      setIdle(false);
      clearTimeout(timer);
      timer = setTimeout(() => setIdle(true), IDLE_MS);
    };
    wake();
    const events = ['pointermove', 'pointerdown', 'focusin'];
    events.forEach((name) => document.addEventListener(name, wake));
    return () => {
      clearTimeout(timer);
      events.forEach((name) => document.removeEventListener(name, wake));
    };
  }, []);

  const scene = scenes[index];

  // The canvas takes no input while presenting, so nothing on it can be moved or changed by accident
  const handleStageClick = (e) => {
    const state = useStore.getState();
    const camera = presentedCamera(state);
    const card = camera && cardAt({ x: e.clientX, y: e.clientY }, camera, state.canvasSize, cardsInView(state.cards, state.groups));
    if (card) state.setMaximizedCard(card.id);
    else showScene(index + 1);
  };

  return (
    <>
      <div className="presentation-stage" data-testid="stage" onClick={handleStageClick} />
      <p aria-live="polite" className="visually-hidden">{overview ? 'Whole board' : `Scene ${index + 1} of ${scenes.length}: ${scene.name}`}</p>
      <nav aria-label="Presentation" className={`presentation-bar${idle ? ' idle' : ''}`}>
        <button style={barButton} onClick={() => showScene(index - 1)} disabled={index === 0} aria-label="Previous scene">‹</button>
        <span style={{ fontSize: 14, whiteSpace: 'nowrap' }}>{index + 1} / {scenes.length}</span>
        <button style={barButton} onClick={() => showScene(index + 1)} disabled={index === scenes.length - 1} aria-label="Next scene">›</button>
        <button style={barButton} onClick={toggleOverview} aria-pressed={overview} aria-label="Whole board" title="Whole board (O)">⛶</button>
        <button style={barButton} onClick={openPresenterWindow} aria-label="Presenter view" title="Notes, next scene and timer (N)">🗒️</button>
        <button style={barButton} onClick={stopPresenting} aria-label="End presentation" title="End (Esc)">✕</button>
      </nav>
      {presenterWindow && createPortal(<PresenterView scenes={scenes} index={index} startedAt={startedAt} onShow={showScene} />, presenterWindow.document.body)}
    </>
  );
};

export default PresentationMode;
