import { memo, useEffect, useRef, useState } from 'react';
import useStore from '../store/useStore';
import { cardsInView, reaches, textBox, TEXT_WIDTH } from '../utils/camera';

const backgroundOf = ({ mode, color, gradientColor, gradientAngle, image }) => {
  if (mode === 'gradient') return `linear-gradient(${gradientAngle}deg, ${color}, ${gradientColor})`;
  return mode === 'image' && image ? `center / 100% 100% url("${image}")` : color;
};

const MAX_HEIGHT = 220;
const MAX_ITEMS = 150; // of each kind: more cannot be told apart at this size

/** Text has no size of its own on the board. */
const textReaches = (text, area) => {
  const { x, y, ...size } = textBox(text);
  return reaches({ position: { x, y }, size }, area);
};

/** A small still picture of the part of the board a scene shows. It is drawn once it comes near the screen. */
const SceneThumbnail = ({ area, width }) => {
  const ref = useRef(null);
  const [isNear, setIsNear] = useState(false);
  useEffect(() => {
    // The observer of the window the picture is in: the presenter has one of its own
    const { IntersectionObserver } = ref.current.ownerDocument.defaultView;
    // The margin only counts for the list that scrolls, so that is the root where there is one
    const observer = new IntersectionObserver((entries) => setIsNear(entries.at(-1).isIntersecting), { root: ref.current.closest('ol'), rootMargin: '200px' });
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, []);

  const cards = useStore(state => state.cards);
  const groups = useStore(state => state.groups);
  const textFields = useStore(state => state.textFields);
  const background = useStore(state => state.background);
  const scale = Math.min(width / area.width, MAX_HEIGHT / area.height);
  const place = ({ position, size }) => ({ position: 'absolute', left: position.x, top: position.y, width: size?.width, height: size?.height });

  return (
    <div ref={ref} aria-hidden="true" style={{ position: 'relative', margin: '0 auto', width: area.width * scale, height: area.height * scale, textAlign: 'left', overflow: 'hidden', borderRadius: 6, background: isNear ? backgroundOf(background) : background.color }}>
      <div style={{ position: 'absolute', transformOrigin: '0 0', transform: `scale(${scale}) translate(${area.width / 2 - area.x}px, ${area.height / 2 - area.y}px)` }}>
        {isNear && groups.filter(group => !group.hidden && reaches(group, area)).slice(0, MAX_ITEMS).map(group => (
          <div key={group.id} style={{ ...place(group), border: `4px solid ${group.style.color}`, borderRadius: 12, color: 'white', fontSize: 24, padding: 12, boxSizing: 'border-box', overflow: 'hidden' }}>
            {group.name}
          </div>
        ))}
        {isNear && cardsInView(cards, groups).filter(card => reaches(card, area)).slice(0, MAX_ITEMS).map(card => (card.mediaType === 'image' && card.mediaSrc
          ? <img key={card.id} src={card.mediaSrc} alt="" draggable="false" style={{ ...place(card), objectFit: 'cover' }} />
          : <div key={card.id} style={{ ...place(card), background: '#111', color: 'white', fontSize: 60, display: 'grid', placeItems: 'center' }}>▶</div>
        ))}
        {isNear && textFields.filter(text => textReaches(text, area)).slice(0, MAX_ITEMS).map(text => (
          <div key={text.id} style={{ ...place(text), boxSizing: 'border-box', padding: '17px 21px', fontFamily: text.font, fontSize: text.fontSize, color: text.color, width: 'max-content', maxWidth: TEXT_WIDTH, whiteSpace: 'pre-wrap', overflowWrap: 'break-word' }}>{text.text}</div>
        ))}
      </div>
    </div>
  );
};

export default memo(SceneThumbnail);
