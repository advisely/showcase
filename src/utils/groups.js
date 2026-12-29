/** The cards of a group in the order the user gave them. Cards without a place come last. */
export const cardsInGroup = (cards, group) => {
  if (!group) return [];
  const place = new Map((group.cardOrder ?? []).map((id, index) => [id, index]));
  return cards
    .filter((card) => card.groupId === group.id)
    .sort((a, b) => (place.get(a.id) ?? Infinity) - (place.get(b.id) ?? Infinity) || 0);
};

/** Seconds as mm:ss */
export const formatDuration = (time) => {
  const totalSeconds = Math.round(time);
  const two = (value) => String(value).padStart(2, '0');
  return `${two(Math.floor(totalSeconds / 60))}:${two(totalSeconds % 60)}`;
};

/** mm:ss as seconds, or null when it is not a time above zero */
export const parseDuration = (text) => {
  const match = /^\s*(\d{1,3}):([0-5]?\d)\s*$/.exec(text);
  return (match && Number(match[1]) * 60 + Number(match[2])) || null;
};
