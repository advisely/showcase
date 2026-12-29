import { motion, AnimatePresence } from 'framer-motion';
import useStore from '../store/useStore';
import { calculatePositionsForMultipleCards } from '../utils/position';

/** Reads a file into a data URL. Rejects when it is not an image or a video, or cannot be read. */
const readMedia = (file) => new Promise((resolve, reject) => {
  const mediaType = file.type.split('/')[0];
  if (!['image', 'video'].includes(mediaType)) {
    reject(new Error('Not an image or a video'));
    return;
  }
  const reader = new FileReader();
  reader.onload = () => resolve({ mediaType, mediaSrc: reader.result });
  reader.onerror = () => reject(reader.error);
  reader.readAsDataURL(file);
});

const OrientationModal = () => {
  const isModalOpen = useStore(state => state.isModalOpen);
  const pendingFiles = useStore(state => state.pendingFiles);
  const cards = useStore(state => state.cards);
  const zoomLevel = useStore(state => state.zoomLevel);
  const panX = useStore(state => state.panX);
  const panY = useStore(state => state.panY);
  const setModalOpen = useStore(state => state.setModalOpen);
  const setPendingFiles = useStore(state => state.setPendingFiles);
  const reserveCardIds = useStore(state => state.reserveCardIds);
  const saveToStorage = useStore(state => state.saveToStorage);
  const setNotification = useStore(state => state.setNotification);

  const handleOrientationSelect = async (orientation) => {
    if (pendingFiles.length === 0) {
      setModalOpen(false);
      return;
    }

    // Reserve card IDs upfront to prevent duplicate IDs when processing multiple files
    const reservedIds = reserveCardIds(pendingFiles.length);

    // Calculate base card dimensions based on orientation
    const baseWidth = orientation === 'landscape' ? 300 : 200;
    const baseHeight = orientation === 'landscape' ? 200 : 300;

    // DENSITY-BASED AUTO-SHRINKING
    // Calculate total cards after adding new ones
    const totalCards = cards.length + pendingFiles.length;

    // Calculate density-based scale factor
    // Formula: Gradually shrink as more cards are added
    // - 0-10 cards: 100% size
    // - 10-20 cards: 100% → 80% size
    // - 20-40 cards: 80% → 60% size
    // - 40+ cards: 60% → 50% size (minimum)
    let densityScale = 1.0;
    if (totalCards > 10) {
      densityScale = Math.max(0.5, 1.0 - (totalCards - 10) * 0.01);
    }

    // Apply density scaling to card size
    const cardWidth = Math.round(baseWidth * densityScale);
    const cardHeight = Math.round(baseHeight * densityScale);
    const cardSize = { width: cardWidth, height: cardHeight };

    console.log('[OrientationModal] Density-based sizing:', {
      totalCards,
      densityScale: `${Math.round(densityScale * 100)}%`,
      originalSize: `${baseWidth}×${baseHeight}`,
      scaledSize: `${cardWidth}×${cardHeight}`
    });

    // Calculate viewport center in canvas coordinates (accounting for pan and zoom)
    const viewportWidth = window.innerWidth;
    const viewportHeight = window.innerHeight - 100; // Account for toolbar
    const viewportCenterX = viewportWidth / 2;
    const viewportCenterY = viewportHeight / 2;

    // Convert viewport center to canvas coordinates
    const canvasCenterX = (viewportCenterX - panX) / zoomLevel;
    const canvasCenterY = (viewportCenterY - panY) / zoomLevel;

    // Target position (center of canvas view, adjusted for card size)
    const basePosition = {
      x: canvasCenterX - cardWidth / 2,
      y: canvasCenterY - cardHeight / 2
    };

    // Calculate non-overlapping positions for all new cards
    console.log('[OrientationModal] Calculating positions:', {
      fileCount: pendingFiles.length,
      basePosition,
      cardSize,
      existingCardsCount: cards.length,
      existingCards: cards.map(c => ({ id: c.id, pos: c.position, size: c.size }))
    });

    const positions = calculatePositionsForMultipleCards(
      pendingFiles.length,
      basePosition,
      cardSize,
      cards
    );

    console.log('[OrientationModal] Calculated positions:', positions);

    // Close first: reading a large video takes a moment
    setModalOpen(false);
    setPendingFiles([]);

    const results = await Promise.allSettled(pendingFiles.map(readMedia));
    const newCards = results.flatMap(({ status, value }, index) => (status === 'rejected' ? [] : [{
      id: reservedIds[index],
      orientation,
      mediaType: value.mediaType,
      mediaSrc: value.mediaSrc,
      videoFilename: value.mediaType === 'video' ? pendingFiles[index].name : null,
      position: positions[index],
      size: cardSize,
      timestamp: Date.now()
    }]));
    useStore.setState((state) => ({ cards: [...state.cards, ...newCards] }));
    saveToStorage();

    const failed = pendingFiles.filter((_, index) => results[index].status === 'rejected').map((file) => file.name);
    if (failed.length > 0) {
      setNotification({ message: `Could not add ${failed.join(', ')}. Only images and videos work.`, type: 'warning' });
    } else if (densityScale < 1.0) {
      setNotification({
        message: `${totalCards} cards: Auto-sized to ${Math.round(densityScale * 100)}% to prevent overlap. Use zoom to see details.`,
        type: 'info'
      });
    }
  };

  const handleCancel = () => {
    setModalOpen(false);
    setPendingFiles([]);
  };

  return (
    <AnimatePresence>
      {isModalOpen && (
        <motion.div
          className="modal"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={handleCancel}
        >
          <motion.div
            className="modal-content"
            initial={{ scale: 0.8, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.8, opacity: 0 }}
            transition={{ duration: 0.3 }}
            onClick={(e) => e.stopPropagation()}
          >
            <h2>Select Card Orientation</h2>

            <div className="orientation-options">
              <motion.button
                className="orientation-btn"
                onClick={() => handleOrientationSelect('landscape')}
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.95 }}
              >
                <div className="orientation-preview landscape" />
                <span>Landscape</span>
              </motion.button>

              <motion.button
                className="orientation-btn"
                onClick={() => handleOrientationSelect('portrait')}
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.95 }}
              >
                <div className="orientation-preview portrait" />
                <span>Portrait</span>
              </motion.button>
            </div>

            <motion.button
              className="btn btn-secondary"
              onClick={handleCancel}
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
            >
              Cancel
            </motion.button>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

export default OrientationModal;
