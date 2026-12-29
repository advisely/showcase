import { memo } from 'react';
import useStore from '../store/useStore';
import { cardsInView, reaches, TEXT_WIDTH } from '../utils/camera';

const backgroundOf = ({ mode, color, gradientColor, gradientAngle, image }) => {
  if (mode === 'gradient') return `linear-gradient(${gradientAngle}deg, ${color}, ${gradientColor})`;
  return mode === 'image' && image ? `center / 100% 100% url("${image}")` : color;
};

/** A small still picture of the part of the board a scene shows. */
const SceneThumbnail = ({ area, width }) => {
  const cards = useStore(state => state.cards);
  const groups = useStore(state => state.groups);
  const textFields = useStore(state => state.textFields);
  const background = useStore(state => state.background);
  const scale = width / area.width;
  const place = ({ position, size }) => ({ position: 'absolute', left: position.x, top: position.y, width: size?.width, height: size?.height });

  return (
    <div aria-hidden="true" style={{ position: 'relative', width, height: area.height * scale, textAlign: 'left', overflow: 'hidden', borderRadius: 6, background: backgroundOf(background) }}>
      <div style={{ position: 'absolute', transformOrigin: '0 0', transform: `scale(${scale}) translate(${area.width / 2 - area.x}px, ${area.height / 2 - area.y}px)` }}>
        {groups.filter(group => !group.hidden && reaches(group, area)).map(group => (
          <div key={group.id} style={{ ...place(group), border: `4px solid ${group.style.color}`, borderRadius: 12, color: 'white', fontSize: 24, padding: 12, boxSizing: 'border-box', overflow: 'hidden' }}>
            {group.name}
          </div>
        ))}
        {cardsInView(cards, groups).filter(card => reaches(card, area)).map(card => (card.mediaType === 'image' && card.mediaSrc
          ? <img key={card.id} src={card.mediaSrc} alt="" draggable="false" style={{ ...place(card), objectFit: 'cover' }} />
          : <div key={card.id} style={{ ...place(card), background: '#111', color: 'white', fontSize: 60, display: 'grid', placeItems: 'center' }}>▶</div>
        ))}
        {textFields.map(text => (
          <div key={text.id} style={{ ...place(text), padding: '8px 12px', fontFamily: text.font, fontSize: text.fontSize, color: text.color, width: 'max-content', maxWidth: TEXT_WIDTH, whiteSpace: 'pre-wrap', overflowWrap: 'break-word' }}>{text.text}</div>
        ))}
      </div>
    </div>
  );
};

export default memo(SceneThumbnail);
