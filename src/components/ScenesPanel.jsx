import { motion, AnimatePresence } from 'framer-motion';
import useStore from '../store/useStore';
import { borderRadius, colors, darkShadows } from '../lib/theme';
import { visibleArea } from '../utils/camera';
import { MAX_SCENES } from '../utils/presentation';
import SceneThumbnail from './SceneThumbnail';

const smallButton = { background: '#3a3a3a', border: 'none', borderRadius: borderRadius.sm, color: '#e0e0e0', cursor: 'pointer', fontSize: 13, padding: '6px 9px' };
const field = { width: '100%', boxSizing: 'border-box', background: '#2a2a2a', border: '1px solid #4a4a4a', borderRadius: borderRadius.sm, color: '#e0e0e0', fontFamily: 'inherit', fontSize: 13, padding: '6px 8px' };

/** The path of a presentation: views of the board, in the order they are shown. */
const ScenesPanel = () => {
  const isOpen = useStore(state => state.scenesPanelOpen);
  const scenes = useStore(state => state.scenes);
  const setScenesPanelOpen = useStore(state => state.setScenesPanelOpen);
  const addScene = useStore(state => state.addScene);
  const updateScene = useStore(state => state.updateScene);
  const deleteScene = useStore(state => state.deleteScene);
  const moveScene = useStore(state => state.moveScene);
  const goToScene = useStore(state => state.goToScene);
  const startPresenting = useStore(state => state.startPresenting);
  const saveToStorage = useStore(state => state.saveToStorage);

  const currentView = () => {
    const state = useStore.getState();
    return visibleArea(state, state.canvasSize);
  };
  const change = (action) => (...args) => {
    action(...args);
    saveToStorage();
  };
  const present = (index) => {
    // Some browsers have no fullscreen, and a user may refuse it: presenting works in the window too
    document.documentElement.requestFullscreen?.()
      .then(() => { if (!useStore.getState().presenting) return document.exitFullscreen(); }) // it ended before this was granted
      .catch(() => {});
    startPresenting(index);
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.aside
          aria-label="Scenes"
          initial={{ opacity: 0, x: 40 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: 40 }}
          transition={{ duration: 0.2 }}
          style={{ position: 'fixed', right: 0, top: 0, bottom: 0, width: 'min(300px, 100vw)', background: '#1a1a1a', borderLeft: '1px solid #3a3a3a', boxShadow: darkShadows.lg, zIndex: 1100, display: 'flex', flexDirection: 'column' }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '14px 16px', borderBottom: '1px solid #3a3a3a' }}>
            <h2 style={{ margin: 0, color: '#e0e0e0', fontSize: 16 }}>Scenes</h2>
            <button onClick={() => setScenesPanelOpen(false)} aria-label="Close scenes" style={{ ...smallButton, background: 'transparent', fontSize: 18 }}>×</button>
          </div>

          <div style={{ display: 'flex', gap: 8, padding: '12px 16px' }}>
            <button onClick={() => change(addScene)(currentView())} disabled={scenes.length >= MAX_SCENES} title={scenes.length >= MAX_SCENES ? `A presentation holds ${MAX_SCENES} scenes` : undefined} style={{ ...smallButton, flex: 1, fontSize: 14, padding: 10 }}>+ Add this view</button>
            <button onClick={() => present(0)} disabled={scenes.length === 0} style={{ ...smallButton, flex: 1, fontSize: 14, padding: 10, background: scenes.length ? '#5a4fcf' : '#2a2a2a', color: scenes.length ? 'white' : colors.textMuted, cursor: scenes.length ? 'pointer' : 'not-allowed' }}>▶ Present</button>
          </div>

          <ol style={{ listStyle: 'none', margin: 0, padding: '0 16px 16px', overflowY: 'auto', flex: 1 }}>
            {scenes.length === 0 && (
              <li style={{ color: '#aaa', fontSize: 13, lineHeight: 1.5 }}>
                Pan and zoom to what you want to show first, then choose “Add this view”. Do the same for each stop on your path.
              </li>
            )}
            {scenes.map((scene, index) => (
              <li key={scene.id} style={{ marginBottom: 14, padding: 10, background: '#242424', borderRadius: borderRadius.md }}>
                <button onClick={() => goToScene(scene.id)} aria-label={`Go to ${scene.name}`} style={{ border: 'none', padding: 0, background: 'none', cursor: 'pointer', display: 'block', width: '100%' }}>
                  <SceneThumbnail area={scene.area} width={246} />
                </button>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, margin: '8px 0' }}>
                  <span style={{ color: '#aaa', fontSize: 13 }}>{index + 1}</span>
                  <input aria-label={`Name of scene ${index + 1}`} value={scene.name} maxLength={200} onChange={(e) => change(updateScene)(scene.id, { name: e.target.value })} style={field} />
                </div>
                <textarea aria-label={`Notes for scene ${index + 1}`} placeholder="Notes, not shown to the audience" value={scene.notes} maxLength={20000} rows={2} onChange={(e) => change(updateScene)(scene.id, { notes: e.target.value })} style={{ ...field, resize: 'vertical' }} />
                <div style={{ display: 'flex', gap: 6, marginTop: 6 }}>
                  <button onClick={() => change(moveScene)(scene.id, -1)} disabled={index === 0} aria-label={`Move ${scene.name} up`} style={{ ...smallButton, opacity: index === 0 ? 0.4 : 1 }}>↑</button>
                  <button onClick={() => change(moveScene)(scene.id, 1)} disabled={index === scenes.length - 1} aria-label={`Move ${scene.name} down`} style={{ ...smallButton, opacity: index === scenes.length - 1 ? 0.4 : 1 }}>↓</button>
                  <button onClick={() => change(updateScene)(scene.id, { area: currentView() })} title="Use the view on screen now" style={{ ...smallButton, flex: 1 }}>Set view</button>
                  <button onClick={() => present(index)} aria-label={`Present from ${scene.name}`} style={smallButton}>▶</button>
                  <button onClick={() => change(deleteScene)(scene.id)} aria-label={`Delete ${scene.name}`} style={smallButton}>🗑️</button>
                </div>
              </li>
            ))}
          </ol>
        </motion.aside>
      )}
    </AnimatePresence>
  );
};

export default ScenesPanel;
