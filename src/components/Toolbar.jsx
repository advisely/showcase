import { useRef, useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import useStore from '../store/useStore';
import { canPickFile, exportToJSON, exportToZip, readPresentationFile } from '../utils/export';
import SaveDialog from './SaveDialog';
import FileMenu from './FileMenu';
import SettingsMenu from './SettingsMenu';
import CardSettings from './CardSettings';
import GroupSettings from './GroupSettings';
import ExpressionMenu from './ExpressionMenu';

const Toolbar = ({ presentButtonRef }) => {
  const fileInputRef = useRef(null);
  const loadInputRef = useRef(null);
  const fileButtonRef = useRef(null);
  const settingsButtonRef = useRef(null);
  const elementsButtonRef = useRef(null);
  const nameInputRef = useRef(null);

  const [isFileMenuOpen, setIsFileMenuOpen] = useState(false);
  const [isSaveDialogOpen, setIsSaveDialogOpen] = useState(false);
  const [saveDialogMode, setSaveDialogMode] = useState('json'); // 'json' or 'zip'
  const [isSettingsMenuOpen, setIsSettingsMenuOpen] = useState(false);
  const [isCardSettingsOpen, setIsCardSettingsOpen] = useState(false);
  const [isGroupSettingsOpen, setIsGroupSettingsOpen] = useState(false);
  const [isElementsMenuOpen, setIsElementsMenuOpen] = useState(false);
  const [isExpressionMenuOpen, setIsExpressionMenuOpen] = useState(false);
  const isFullscreen = useStore(state => state.isFullscreenMode);
  const setScenesPanelOpen = useStore(state => state.setScenesPanelOpen);
  const setIsFullscreen = useStore(state => state.setFullscreenMode);
  const [editingName, setEditingName] = useState('');

  const setModalOpen = useStore(state => state.setModalOpen);
  const editingTextField = useStore(state => state.editingTextField);
  const setEditingTextField = useStore(state => state.setEditingTextField);
  const setPendingFiles = useStore(state => state.setPendingFiles);
  const arrangeInCircle = useStore(state => state.arrangeInCircle);
  const arrangeInCurve = useStore(state => state.arrangeInCurve);
  const arrangeInGrid = useStore(state => state.arrangeInGrid);
  const arrangeInLine = useStore(state => state.arrangeInLine);
  const arrangeInSnake = useStore(state => state.arrangeInSnake);
  const saveToStorage = useStore(state => state.saveToStorage);
  const setGroupsPanelOpen = useStore(state => state.setGroupsPanelOpen);
  const setActiveLayout = useStore(state => state.setActiveLayout);
  const setNotification = useStore(state => state.setNotification);
  const isSaving = useStore(state => state.isSaving);
  const lastSaved = useStore(state => state.lastSaved);
  const lastSavedFileName = useStore(state => state.lastSavedFileName);
  const storageError = useStore(state => state.storageError);
  const applyPresentation = useStore(state => state.applyPresentation);
  const projectName = useStore(state => state.projectName);
  const setProjectName = useStore(state => state.setProjectName);
  const setBackgroundMenuOpen = useStore(state => state.setBackgroundMenuOpen);
  const newPresentation = useStore(state => state.newPresentation);

  // Handle file selection for media upload
  const handleFileSelection = (e) => {
    const files = Array.from(e.target.files);
    if (files.length > 0) {
      setPendingFiles(files);
      setModalOpen(true);
    }
    e.target.value = ''; // Reset input
  };

  // Layout handlers
  const handleLayout = (layoutFn) => {
    layoutFn();
    saveToStorage();
  };

  // Groups mode handler - clears layout and enables free positioning
  const handleGroupsMode = () => {
    setActiveLayout(null); // Clear any active layout
    setGroupsPanelOpen(true); // Open groups panel
    setNotification({ message: 'Groups mode: Create groups and drag cards into them', type: 'info' });
  };

  // File menu handlers
  const handleFileButtonClick = () => {
    setIsFileMenuOpen(!isFileMenuOpen);
  };

  /** Asks before the board, or saved work that is guarded, is replaced. Reads the board as it is now: a file takes time to read. */
  const mayReplaceBoard = (question) => {
    const now = useStore.getState();
    if (now.storagePaused) return window.confirm(`${now.storageError}\n\n${question} This also replaces the saved work for good.`);
    return now.cards.length + now.textFields.length + now.groups.length === 0 || window.confirm(question);
  };

  const handleNew = () => {
    if (!mayReplaceBoard('Start a new presentation? All unsaved changes will be lost.')) return;
    newPresentation();
    saveToStorage();
    setNotification({ message: 'New presentation created', type: 'success' });
  };

  const handleLoad = () => {
    loadInputRef.current?.click();
  };

  const handleFileChosen = async (e) => {
    const file = e.target.files[0];
    e.target.value = ''; // So that choosing the same file again works
    if (!file) return;
    try {
      const { state, missingMedia } = await readPresentationFile(file);
      if (!mayReplaceBoard(`Replace the current presentation with "${state.projectName}"?`)) return;
      applyPresentation(state);
      saveToStorage();
      setNotification(missingMedia > 0
        ? { message: `Presentation loaded, but the media of ${missingMedia} card${missingMedia === 1 ? ' is' : 's are'} missing from the file`, type: 'warning' }
        : { message: 'Presentation loaded', type: 'success' });
    } catch (error) {
      window.alert(`"${file.name}" could not be opened. Your current presentation is unchanged.\n\n${error.message}`);
    }
  };

  // Saves to a file and to the browser. The project takes the name the user gave the file.
  const saveToFile = async (mode, options) => {
    try {
      const savedName = await (mode === 'json' ? exportToJSON : exportToZip)(options);
      if (!savedName) return; // Cancelled
      if (options.pick || options.name) setProjectName(savedName);
      const stored = await saveToStorage(savedName);
      setNotification(stored
        ? { message: `Saved as "${savedName}.${mode}"`, type: 'success' }
        : { message: `Saved as "${savedName}.${mode}", but not in this browser. Keep the file.`, type: 'warning' });
    } catch (error) {
      console.error('Saving to a file failed:', error);
      window.alert(`The file could not be saved.\n\n${error.message}`);
    }
  };

  // Lets the user choose a name: in the system's own dialog where there is one, otherwise in ours
  const saveWithName = (mode) => {
    if (canPickFile()) return saveToFile(mode, { name: projectName, pick: true });
    setSaveDialogMode(mode);
    setIsSaveDialogOpen(true);
  };

  const handleQuickSave = () => saveToFile('json', {});
  const handleSaveAs = () => saveWithName('json');
  const handleExport = () => saveWithName('zip');
  const handleSaveConfirm = (name) => saveToFile(saveDialogMode, { name });

  // Settings handlers
  const handleSettingsButtonClick = () => {
    setIsSettingsMenuOpen(!isSettingsMenuOpen);
  };

  const handleBackgroundSettings = () => {
    setBackgroundMenuOpen(true);
  };

  const handleCardSettings = () => {
    setIsCardSettingsOpen(true);
  };

  const handleGroupSettings = () => {
    setIsGroupSettingsOpen(true);
  };

  // Listen for custom event to open expression menu
  useEffect(() => {
    const handleOpenExpressionMenu = () => {
      setIsExpressionMenuOpen(true);
    };

    window.addEventListener('openExpressionMenu', handleOpenExpressionMenu);

    return () => {
      window.removeEventListener('openExpressionMenu', handleOpenExpressionMenu);
    };
  }, []);

  // Listen for fullscreen change events
  useEffect(() => {
    const handleFullscreenChange = () => {
      setIsFullscreen(!!document.fullscreenElement);
    };

    document.addEventListener('fullscreenchange', handleFullscreenChange);

    return () => {
      document.removeEventListener('fullscreenchange', handleFullscreenChange);
    };
  }, [setIsFullscreen]);

  // Keyboard shortcuts for file operations
  useEffect(() => {
    const handleKeyDown = (e) => {
      // Don't trigger shortcuts when typing in inputs
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.isContentEditable) {
        return;
      }

      // Ctrl+N - New presentation
      if (e.ctrlKey && e.key === 'n') {
        e.preventDefault();
        handleNew();
      }
      // Ctrl+O - Open/Load
      else if (e.ctrlKey && e.key === 'o') {
        e.preventDefault();
        handleLoad();
      }
      // Ctrl+Shift+S - Save As
      else if (e.ctrlKey && e.shiftKey && e.key === 'S') {
        e.preventDefault();
        handleSaveAs();
      }
      // Ctrl+S - Quick Save
      else if (e.ctrlKey && e.key === 's') {
        e.preventDefault();
        handleQuickSave();
      }
      // Ctrl+E - Export ZIP
      else if (e.ctrlKey && e.key === 'e') {
        e.preventDefault();
        handleExport();
      }
    };

    document.addEventListener('keydown', handleKeyDown);

    return () => {
      document.removeEventListener('keydown', handleKeyDown);
    };
  }); // Every render, so that a shortcut never works on an old board

  // Initialize editing name when project name changes
  useEffect(() => {
    setEditingName(projectName || '');
  }, [projectName]);

  // Handle name input focus
  const handleNameFocus = () => {
    setEditingName(projectName || '');
  };

  // Handle name input blur - save the name
  const handleNameBlur = () => {
    if (editingName.trim() !== projectName) {
      setProjectName(editingName.trim() || 'Untitled Presentation');
      saveToStorage();
    }
  };

  // Handle name input key down
  const handleNameKeyDown = (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      nameInputRef.current?.blur();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      setEditingName(projectName || '');
      nameInputRef.current?.blur();
    }
  };

  // Toggle fullscreen
  const toggleFullscreen = () => {
    if (document.fullscreenElement) {
      document.exitFullscreen();
    } else {
      document.documentElement.requestFullscreen();
    }
  };

  return (
    <motion.header
      className="toolbar"
      initial={{ y: -100 }}
      animate={{ y: 0 }}
      transition={{ duration: 0.3 }}
    >
      {isFullscreen ? (
        // Fullscreen mode: Only show centered exit button
        <>
          <div className="toolbar-left" style={{ visibility: 'hidden', flex: 1 }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
              <h1 style={{ margin: 0, lineHeight: '1' }}>Showcase</h1>
            </div>
          </div>

          <div className="toolbar-center" style={{ flex: 0 }}>
            <motion.button
              className="btn btn-secondary"
              onClick={toggleFullscreen}
              title="Exit Full Screen"
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
            >
              <span>🖥️</span>
            </motion.button>
          </div>

          <div className="toolbar-right" style={{ visibility: 'hidden', flex: 1 }}>
            <span>placeholder</span>
          </div>
        </>
      ) : (
        // Normal mode: Show all controls
        <>
          <div className="toolbar-left">
            <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
              <h1 style={{ margin: 0, lineHeight: '1' }}>Showcase</h1>
              <span style={{ fontSize: '11px', color: '#888', fontWeight: '400' }}>by Yassine Boumiza</span>
            </div>
            {storageError && (
              <span className="storage-error" title={storageError}>
                Storage Issue
              </span>
            )}
            {isSaving && (
              <span className="saving-indicator">Saving...</span>
            )}
            {lastSaved && !isSaving && (
              <span className="last-saved" style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                <span>Saved {new Date(lastSaved).toLocaleTimeString()}</span>
                {lastSavedFileName && (
                  <span style={{ fontSize: '10px', color: '#888' }}>
                    {lastSavedFileName}
                  </span>
                )}
              </span>
            )}

            {/* Presentation Name Field - Dynamic Width */}
            <div className="toolbar-name">
              <input
                ref={nameInputRef}
                type="text"
                value={editingName}
                onChange={(e) => setEditingName(e.target.value)}
                onFocus={handleNameFocus}
                onBlur={handleNameBlur}
                onKeyDown={handleNameKeyDown}
                placeholder="Untitled Presentation"
                style={{ width: `${Math.min(Math.max((editingName || 'Untitled Presentation').length * 10 + 30, 120), 350)}px` }}
              />
            </div>
          </div>

          <div className="toolbar-center">
            <motion.button
              className="btn btn-primary"
              onClick={() => fileInputRef.current?.click()}
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
            >
              <span>📎</span> Add Media
            </motion.button>
            <motion.button
              ref={presentButtonRef}
              className="btn btn-secondary"
              onClick={() => setScenesPanelOpen(!useStore.getState().scenesPanelOpen)}
              title="Scenes and presenting"
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
            >
              <span>🎬</span> Present
            </motion.button>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*,video/*"
              multiple
              style={{ display: 'none' }}
              onChange={handleFileSelection}
            />

            <div style={{ position: 'relative' }}>
              <motion.button
                ref={elementsButtonRef}
                className="btn btn-secondary"
                onClick={() => setIsElementsMenuOpen(!isElementsMenuOpen)}
                title="Arrange Elements"
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.95 }}
              >
                <span>✨</span> Elements
              </motion.button>

              {isElementsMenuOpen && (
                <motion.div
                  className="elements-submenu"
                  initial={{ opacity: 0, y: -10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  transition={{ duration: 0.2 }}
                >
                  <div className="btn-group">
                    <motion.button
                      className="btn btn-secondary"
                      onClick={() => {
                        handleLayout(arrangeInCircle);
                        setIsElementsMenuOpen(false);
                      }}
                      title="Arrange in Circle"
                      whileHover={{ scale: 1.05 }}
                      whileTap={{ scale: 0.95 }}
                    >
                      <span>⭕</span> Circle
                    </motion.button>
                    <motion.button
                      className="btn btn-secondary"
                      onClick={() => {
                        handleLayout(arrangeInCurve);
                        setIsElementsMenuOpen(false);
                      }}
                      title="Arrange in Curve"
                      whileHover={{ scale: 1.05 }}
                      whileTap={{ scale: 0.95 }}
                    >
                      <span>〰️</span> Curve
                    </motion.button>
                    <motion.button
                      className="btn btn-secondary"
                      onClick={() => {
                        handleLayout(arrangeInGrid);
                        setIsElementsMenuOpen(false);
                      }}
                      title="Arrange in Grid"
                      whileHover={{ scale: 1.05 }}
                      whileTap={{ scale: 0.95 }}
                    >
                      <span>▦</span> Grid
                    </motion.button>
                    <motion.button
                      className="btn btn-secondary"
                      onClick={() => {
                        handleLayout(arrangeInLine);
                        setIsElementsMenuOpen(false);
                      }}
                      title="Arrange in Line"
                      whileHover={{ scale: 1.05 }}
                      whileTap={{ scale: 0.95 }}
                    >
                      <span>━</span> Line
                    </motion.button>
                    <motion.button
                      className="btn btn-secondary"
                      onClick={() => {
                        handleLayout(arrangeInSnake);
                        setIsElementsMenuOpen(false);
                      }}
                      title="Arrange in Snake"
                      whileHover={{ scale: 1.05 }}
                      whileTap={{ scale: 0.95 }}
                    >
                      <span>〰</span> Snake
                    </motion.button>
                    <motion.button
                      className="btn btn-secondary"
                      onClick={() => {
                        handleGroupsMode();
                        setIsElementsMenuOpen(false);
                      }}
                      title="Organize cards into groups (Parts, Chapters, Sections)"
                      whileHover={{ scale: 1.05 }}
                      whileTap={{ scale: 0.95 }}
                    >
                      <span>📑</span> Groups
                    </motion.button>
                  </div>
                </motion.div>
              )}
            </div>

            <div style={{ position: 'relative' }}>
              <motion.button
                className="btn btn-secondary"
                onClick={() => setIsExpressionMenuOpen(!isExpressionMenuOpen)}
                title="Add Text"
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.95 }}
              >
                <span>✍️</span> Expression
              </motion.button>

              <ExpressionMenu
                isOpen={isExpressionMenuOpen}
                onClose={() => {
                  setIsExpressionMenuOpen(false);
                  setEditingTextField(null);
                }}
                editingTextField={editingTextField}
              />
            </div>

            <motion.button
              className="btn btn-secondary"
              onClick={toggleFullscreen}
              title="Full Screen Mode"
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
            >
              <span>🖥️</span>
            </motion.button>
          </div>

          <div className="toolbar-right">
            <div style={{ position: 'relative' }}>
              <motion.button
                ref={settingsButtonRef}
                className="btn btn-secondary"
                onClick={handleSettingsButtonClick}
                title="Settings"
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.95 }}
              >
                <span>⚙️</span> Settings
              </motion.button>
              <SettingsMenu
                isOpen={isSettingsMenuOpen}
                onClose={() => setIsSettingsMenuOpen(false)}
                onBackgroundSettings={handleBackgroundSettings}
                onCardSettings={handleCardSettings}
                onGroupSettings={handleGroupSettings}
                buttonRef={settingsButtonRef}
              />
            </div>

            <div style={{ position: 'relative' }}>
              <motion.button
                ref={fileButtonRef}
                className="btn btn-success"
                onClick={handleFileButtonClick}
                title="File Menu"
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.95 }}
              >
                <span>📁</span> File
              </motion.button>
              <FileMenu
                isOpen={isFileMenuOpen}
                onClose={() => setIsFileMenuOpen(false)}
                onNew={handleNew}
                onLoad={handleLoad}
                onSave={handleQuickSave}
                onSaveAs={handleSaveAs}
                onExport={handleExport}
                buttonRef={fileButtonRef}
              />
            </div>
            <input
              ref={loadInputRef}
              type="file"
              accept=".json,.zip"
              style={{ display: 'none' }}
              onChange={handleFileChosen}
            />
          </div>
        </>
      )}

      <SaveDialog
        isOpen={isSaveDialogOpen}
        onClose={() => setIsSaveDialogOpen(false)}
        onSave={handleSaveConfirm}
        currentName={projectName}
        title={saveDialogMode === 'json' ? 'Save Presentation' : 'Export Presentation'}
      />

      <CardSettings
        isOpen={isCardSettingsOpen}
        onClose={() => setIsCardSettingsOpen(false)}
      />

      <GroupSettings
        isOpen={isGroupSettingsOpen}
        onClose={() => setIsGroupSettingsOpen(false)}
      />
    </motion.header>
  );
};

export default Toolbar;
