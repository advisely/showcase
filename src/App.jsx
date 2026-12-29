import { useEffect, useRef, useState } from 'react';
import ErrorBoundary from './components/ErrorBoundary';
import Toolbar from './components/Toolbar';
import Playfield from './components/Playfield';
import VerticalToolbar from './components/VerticalToolbar';
import OrientationModal from './components/OrientationModal';
import MaximizedView from './components/MaximizedView';
import Minimap from './components/Minimap';
import LayoutCustomizationMenu from './components/LayoutCustomizationMenu';
import BackgroundMenu from './components/BackgroundMenu';
import ScenesPanel from './components/ScenesPanel';
import PresentationMode from './components/PresentationMode';
import Toast from './components/Toast';
import useStore from './store/useStore';
import './App.css';

function App() {
  const loadFromStorage = useStore(state => state.loadFromStorage);

  const [ready, setReady] = useState(false);
  const started = useRef(false);
  const isPresenting = useStore(state => Boolean(state.presenting));
  const presentButtonRef = useRef(null);
  const wasPresenting = useRef(false);

  // The tools come back after presenting, and the keyboard goes on from where it began
  useEffect(() => {
    if (wasPresenting.current && !isPresenting) presentButtonRef.current?.focus();
    wasPresenting.current = isPresenting;
  }, [isPresenting]);

  // Nothing can be changed before the saved work is on screen, so it cannot arrive on top of new work
  useEffect(() => {
    if (started.current) return; // React runs effects twice in development
    started.current = true;
    loadFromStorage().finally(() => setReady(true));
  }, [loadFromStorage]);

  // A change made in the last second may not be stored yet
  useEffect(() => {
    const saveBeforeLeaving = () => {
      if (document.visibilityState === 'hidden') useStore.getState().saveToStorage.beforeLeaving();
    };
    document.addEventListener('visibilitychange', saveBeforeLeaving);
    return () => document.removeEventListener('visibilitychange', saveBeforeLeaving);
  }, []);

  if (!ready) return <p role="status" style={{ color: '#aaa', textAlign: 'center', marginTop: '40vh' }}>Opening your presentation…</p>;

  return (
    <ErrorBoundary>
      <div className="app-container">
        {!isPresenting && <Toolbar presentButtonRef={presentButtonRef} />}

        <div style={{ flex: 1, position: 'relative', overflow: 'visible' }}>
          {!isPresenting && <VerticalToolbar />}
          <Playfield />
        </div>

        <OrientationModal />
        <MaximizedView />
        {!isPresenting && <Minimap />}
        <ScenesPanel />
        {isPresenting && <PresentationMode />}
        <LayoutCustomizationMenu />
        <BackgroundMenu />
        <Toast />
      </div>
    </ErrorBoundary>
  );
}

export default App;
