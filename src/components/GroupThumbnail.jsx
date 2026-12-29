import { motion } from 'framer-motion';
import { useDraggable, useDroppable } from '@dnd-kit/core';
import useStore from '../store/useStore';
import { darkShadows, borderRadius } from '../lib/theme';

/** A card inside a closed group. Drag it onto another one to take its place. Playfield handles the drop. */
const GroupThumbnail = ({ card, index, group, zIndex, variants, speed }) => {
  const zoomLevel = useStore(state => state.zoomLevel);
  const data = { type: 'thumbnail', groupId: group.id, cardId: card.id, index };
  const { listeners, setNodeRef: setDragRef, transform, isDragging } = useDraggable({ id: `thumb-${card.id}`, data });
  // Above its own group, so that the pointer finds the thumbnail first
  const { setNodeRef: setDropRef, isOver } = useDroppable({ id: `place-${card.id}`, data: { ...data, zIndex: zIndex + 0.5 } });

  return (
    // The outer element follows the pointer, the inner one animates: both use the transform
    <div
      ref={(node) => { setDragRef(node); setDropRef(node); }}
      {...listeners}
      data-thumbnail={card.id}
      style={{
        position: 'relative',
        zIndex: isDragging ? 1 : 'auto',
        transform: transform ? `translate(${transform.x / zoomLevel}px, ${transform.y / zoomLevel}px)` : undefined,
        cursor: isDragging ? 'grabbing' : 'grab',
      }}
    >
      <motion.div
        variants={variants}
        style={{
          width: '100%',
          aspectRatio: card.orientation === 'landscape' ? '3/2' : '2/3',
          borderRadius: borderRadius.sm,
          overflow: 'hidden',
          backgroundColor: '#1a1a1a',
          boxShadow: isOver && !isDragging ? `0 0 0 3px ${group.style.color}` : darkShadows.sm,
        }}
        whileHover={{ scale: 1.05 }}
        transition={{ type: 'spring', stiffness: 400 * speed, damping: 25 }}
      >
        {card.mediaType === 'video' ? (
          <div style={{
            width: '100%',
            height: '100%',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: '#2a2a2a',
            color: '#aaa',
            fontSize: 20,
          }}>
            ▶
          </div>
        ) : (
          <img
            src={card.mediaSrc}
            alt=""
            draggable={false}
            style={{ width: '100%', height: '100%', objectFit: 'cover', pointerEvents: 'none' }}
          />
        )}
      </motion.div>
    </div>
  );
};

export default GroupThumbnail;
