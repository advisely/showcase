import { create } from 'zustand';
import debounce from 'lodash.debounce';
import { savePresentation, loadPresentation } from '../utils/storage';

const useStore = create((set, get) => ({
  // State
  cards: [],
  textFields: [],
  currentCardId: 0,
  currentTextFieldId: 0,
  editingTextField: null,
  videoFiles: {}, // Using Object instead of Map for JSON serialization compatibility
  background: {
    color: '#2c3e50',
    image: null,
    mode: 'color', // 'color', 'gradient', 'image'
    gradientColor: '#34495e',
    gradientAngle: 135,
    opacity: 0.3, // Overlay opacity for images
    blur: 0 // Blur amount in pixels (0-20)
  },
  zoomLevel: 1,
  panX: 0,
  panY: 0,
  interactionMode: 'cursor', // 'cursor' or 'hand'
  activeLayout: null, // 'circle', 'line', 'curve', 'grid', 'snake', or null
  layoutSettings: {
    strokeWidth: 4,
    color: 'rgba(0, 255, 255, 0.8)'
  },
  layoutMenuOpen: false,
  layoutMenuPosition: { x: 0, y: 0 },
  selectedOrientation: null,
  pendingFiles: [],
  isModalOpen: false,
  maximizedCard: null,
  cardBackdropOpacity: 0.9, // Opacity of backdrop when card is maximized (0-1)
  backgroundMenuOpen: false,
  isSaving: false,
  lastSaved: null,
  lastSavedFileName: null, // Track the name of the last saved file
  storageError: null,
  projectName: 'Untitled Presentation', // Default project name
  autoSaveEnabled: true, // Toggle for auto-save functionality
  notification: null, // { message, type: 'info' | 'success' | 'warning', id }
  notificationTimeoutId: null, // Track timeout to prevent race conditions

  // Groups (containers for organizing cards - can be Parts, Chapters, Sections, etc.)
  groups: [],
  currentGroupId: 0,
  selectedGroupId: null,
  groupsPanelOpen: false,
  editingGroupId: null,
  groupSettingsModalOpen: false,

  // Global Group Settings (configurable defaults)
  groupSettings: {
    // Thumbnail view settings
    thumbnailSize: 60, // Size in pixels (40-100)
    thumbnailGap: 8, // Gap between thumbnails (4-16)

    // Expanded view settings
    expandedCardMaxWidth: 250, // Max card width when expanded (150-400)
    expandedCardSpacing: 20, // Spacing between expanded cards (10-40)
    expansionMultiplier: 2, // How much group grows when expanded (1.5-3)

    // Appearance settings
    backgroundBlur: 12, // Backdrop blur in pixels (0-20)
    defaultBackgroundOpacity: 0.2, // Default opacity for new groups (0-0.5)
    defaultBorderStyle: 'dashed', // 'solid' | 'dashed' | 'dotted' | 'none'

    // Animation settings
    animationSpeed: 1, // Speed multiplier (0.5 = slow, 1 = normal, 2 = fast)

    // Fullscreen title display duration (in seconds, 0 = always visible)
    fullscreenTitleDuration: 2, // How long the group title shows in fullscreen view

    // Presentation timing settings
    durationPerCard: 60, // Duration per card in seconds (default: 1 minute)

    // Default size for new groups
    defaultWidth: 300,
    defaultHeight: 250,

    // Color palette for new groups
    colorPalette: [
      '#3498db', // Blue
      '#9b59b6', // Purple
      '#27ae60', // Green
      '#f39c12', // Orange
      '#e74c3c', // Red
      '#1abc9c', // Teal
      '#e91e63', // Pink
      '#00bcd4', // Cyan
    ],
  },

  // Fullscreen presentation mode (hides UI elements for clean presentation)
  isFullscreenMode: false,

  // Card animation settings
  cardAnimationSpeed: 1, // Speed multiplier (0.5 = slow, 1 = normal, 2 = fast)

  // Actions
  addCard: (cardData) => {
    const state = get();
    const newCard = {
      id: `card-${state.currentCardId}`,
      ...cardData,
      timestamp: Date.now()
    };

    set({
      cards: [...state.cards, newCard],
      currentCardId: state.currentCardId + 1
    });

    return newCard;
  },

  // Reserve multiple card IDs upfront for batch operations
  reserveCardIds: (count) => {
    const state = get();
    const startId = state.currentCardId;
    set({ currentCardId: state.currentCardId + count });
    return Array.from({ length: count }, (_, i) => `card-${startId + i}`);
  },

  updateCard: (cardId, updates) => set((state) => ({
    cards: state.cards.map(card =>
      card.id === cardId ? { ...card, ...updates } : card
    )
  })),

  deleteCard: (cardId) => set((state) => {
    // Clean up video file reference
    const { [cardId]: removed, ...newVideoFiles } = state.videoFiles;

    // Find the card's group to clean up cardOrder
    const card = state.cards.find(c => c.id === cardId);
    const groupId = card?.groupId;

    return {
      cards: state.cards.filter(c => c.id !== cardId),
      videoFiles: newVideoFiles,
      // Remove from group's cardOrder if card was in a group
      groups: groupId
        ? state.groups.map(g =>
            g.id === groupId
              ? { ...g, cardOrder: (g.cardOrder || []).filter(id => id !== cardId) }
              : g
          )
        : state.groups
    };
  }),

  addTextField: (textData) => {
    const state = get();
    const newTextField = {
      id: `text-${state.currentTextFieldId}`,
      ...textData,
      timestamp: Date.now()
    };

    set({
      textFields: [...state.textFields, newTextField],
      currentTextFieldId: state.currentTextFieldId + 1
    });

    return newTextField;
  },

  updateTextField: (textFieldId, updates) => set((state) => ({
    textFields: state.textFields.map(textField =>
      textField.id === textFieldId ? { ...textField, ...updates } : textField
    )
  })),

  deleteTextField: (textFieldId) => set((state) => ({
    textFields: state.textFields.filter(textField => textField.id !== textFieldId)
  })),

  setEditingTextField: (textField) => set({ editingTextField: textField }),

  setBackground: (background) => set({ background }),

  setZoom: (zoomLevel) => set({
    zoomLevel: Math.max(0.5, Math.min(3, zoomLevel))
  }),

  setPan: (panX, panY) => set({ panX, panY }),

  resetView: () => set({ zoomLevel: 1, panX: 0, panY: 0 }),

  // Create a new blank presentation (clears all content)
  newPresentation: () => set({
    cards: [],
    textFields: [],
    groups: [],
    currentCardId: 0,
    currentTextFieldId: 0,
    currentGroupId: 0,
    videoFiles: {},
    background: {
      color: '#2c3e50',
      image: null,
      mode: 'color',
      gradientColor: '#34495e',
      gradientAngle: 135,
      opacity: 0.3,
      blur: 0
    },
    zoomLevel: 1,
    panX: 0,
    panY: 0,
    activeLayout: null,
    maximizedCard: null,
    projectName: 'Untitled Presentation',
    lastSaved: null,
    lastSavedFileName: null,
    storageError: null,
    editingTextField: null,
    selectedGroupId: null,
    editingGroupId: null,
  }),

  setInteractionMode: (mode) => set({ interactionMode: mode }),

  toggleInteractionMode: () => set((state) => ({
    interactionMode: state.interactionMode === 'cursor' ? 'hand' : 'cursor'
  })),

  setActiveLayout: (layout) => set({ activeLayout: layout }),

  setLayoutSettings: (settings) => set((state) => ({
    layoutSettings: { ...state.layoutSettings, ...settings }
  })),

  setLayoutMenuOpen: (isOpen) => set({ layoutMenuOpen: isOpen }),

  setLayoutMenuPosition: (position) => set({ layoutMenuPosition: position }),

  setSelectedOrientation: (orientation) => set({ selectedOrientation: orientation }),

  setPendingFiles: (files) => set({ pendingFiles: files }),

  setModalOpen: (isOpen) => set({ isModalOpen: isOpen }),

  setMaximizedCard: (cardId) => set({ maximizedCard: cardId }),

  setVideoFile: (cardId, file) => set((state) => ({
    videoFiles: { ...state.videoFiles, [cardId]: file }
  })),

  setProjectName: (name) => set({ projectName: name }),

  setCardBackdropOpacity: (opacity) => set({ cardBackdropOpacity: opacity }),

  setCardAnimationSpeed: (speed) => set({ cardAnimationSpeed: speed }),

  setBackgroundMenuOpen: (isOpen) => set({ backgroundMenuOpen: isOpen }),

  setFullscreenMode: (isFullscreen) => set({ isFullscreenMode: isFullscreen }),

  toggleFullscreenMode: () => set((state) => ({ isFullscreenMode: !state.isFullscreenMode })),

  setNotification: (notification) => {
    const state = get();

    // Clear existing timeout to prevent race conditions
    if (state.notificationTimeoutId) {
      clearTimeout(state.notificationTimeoutId);
    }

    if (notification) {
      // Add unique ID to notification
      const notificationWithId = { ...notification, id: Date.now() };

      // Set new timeout and track it
      const timeoutId = setTimeout(() => {
        const currentState = get();
        // Only clear if this is still the same notification
        if (currentState.notification?.id === notificationWithId.id) {
          set({ notification: null, notificationTimeoutId: null });
        }
      }, 3000);

      set({ notification: notificationWithId, notificationTimeoutId: timeoutId });
    } else {
      set({ notification: null, notificationTimeoutId: null });
    }
  },

  // ============================================================================
  // GROUP ACTIONS
  // ============================================================================

  // Default color palette for groups
  groupColors: [
    '#3498db', // Blue
    '#9b59b6', // Purple
    '#27ae60', // Green
    '#f39c12', // Orange
    '#e74c3c', // Red
    '#1abc9c', // Teal
    '#e91e63', // Pink
    '#00bcd4', // Cyan
  ],

  addGroup: (groupData = {}) => {
    const state = get();
    const { groupSettings } = state;
    const colorIndex = state.groups.length % groupSettings.colorPalette.length;

    const newGroup = {
      id: `group-${state.currentGroupId}`,
      name: groupData.name || `Group ${state.groups.length + 1}`,
      order: state.groups.length,
      // Position on canvas
      position: groupData.position || { x: 100 + (state.groups.length * 50), y: 100 },
      size: groupData.size || { width: groupSettings.defaultWidth, height: groupSettings.defaultHeight },
      // Visual style (user configurable)
      style: {
        color: groupData.style?.color || groupSettings.colorPalette[colorIndex],
        showHeader: groupData.style?.showHeader ?? true,
        showBoundary: groupData.style?.showBoundary ?? true,
        boundaryStyle: groupData.style?.boundaryStyle || groupSettings.defaultBorderStyle,
        backgroundColor: groupData.style?.backgroundColor || null, // null = auto from color
        backgroundOpacity: groupData.style?.backgroundOpacity ?? groupSettings.defaultBackgroundOpacity,
        cardIndicator: groupData.style?.cardIndicator || 'dot', // 'dot' | 'border' | 'banner' | 'tint' | 'none'
      },
      // Layout within this group
      innerLayout: groupData.innerLayout || 'free', // 'free' | 'grid' | 'line' | 'circle'
      collapsed: false, // Collapse to just header bar
      expanded: groupData.expanded ?? false, // false = thumbnail view, true = full-size cards
      hidden: false, // Hidden from canvas but still exists in sidebar
      cardOrder: groupData.cardOrder || [], // Ordered array of card IDs for persistent ordering
      timestamp: Date.now(),
    };

    set({
      groups: [...state.groups, newGroup],
      currentGroupId: state.currentGroupId + 1,
    });

    return newGroup;
  },

  updateGroup: (groupId, updates) => set((state) => ({
    groups: state.groups.map(group =>
      group.id === groupId ? { ...group, ...updates } : group
    )
  })),

  // Atomic update: Move group and all its cards together (prevents race conditions)
  moveGroupWithCards: (groupId, deltaX, deltaY) => set((state) => {
    const group = state.groups.find(g => g.id === groupId);
    if (!group) return state;

    const newGroupPosition = {
      x: (group.position?.x || 0) + deltaX,
      y: (group.position?.y || 0) + deltaY
    };

    return {
      groups: state.groups.map(g =>
        g.id === groupId
          ? { ...g, position: newGroupPosition }
          : g
      ),
      cards: state.cards.map(card =>
        card.groupId === groupId
          ? {
              ...card,
              position: {
                x: (card.position?.x || 0) + deltaX,
                y: (card.position?.y || 0) + deltaY
              }
            }
          : card
      )
    };
  }),

  deleteGroup: (groupId) => set((state) => {
    // Remove group and unassign all cards from this group
    const updatedCards = state.cards.map(card =>
      card.groupId === groupId ? { ...card, groupId: null } : card
    );

    return {
      groups: state.groups.filter(g => g.id !== groupId),
      cards: updatedCards,
      selectedGroupId: state.selectedGroupId === groupId ? null : state.selectedGroupId,
    };
  }),

  reorderGroups: (fromIndex, toIndex) => set((state) => {
    const newGroups = [...state.groups];
    const [removed] = newGroups.splice(fromIndex, 1);
    newGroups.splice(toIndex, 0, removed);

    // Update order property
    return {
      groups: newGroups.map((group, index) => ({ ...group, order: index }))
    };
  }),

  setSelectedGroupId: (groupId) => set({ selectedGroupId: groupId }),

  setGroupsPanelOpen: (isOpen) => set({ groupsPanelOpen: isOpen }),

  setEditingGroupId: (groupId) => set({ editingGroupId: groupId }),

  setGroupSettingsModalOpen: (isOpen) => set({ groupSettingsModalOpen: isOpen }),

  // Update global group settings
  setGroupSettings: (settings) => set((state) => ({
    groupSettings: { ...state.groupSettings, ...settings }
  })),

  // Update a single color in the palette
  updateGroupColorPalette: (index, color) => set((state) => {
    const newPalette = [...state.groupSettings.colorPalette];
    newPalette[index] = color;
    return {
      groupSettings: { ...state.groupSettings, colorPalette: newPalette }
    };
  }),

  // Toggle group expanded state (thumbnail view vs full-size cards)
  // When expanding: grow group size and arrange cards in a grid inside
  // When collapsing: shrink group size back
  toggleGroupExpanded: (groupId) => set((state) => {
    const group = state.groups.find(g => g.id === groupId);
    if (!group) return state;

    const { groupSettings } = state;
    const isExpanding = !group.expanded;
    const sizeMultiplier = isExpanding ? groupSettings.expansionMultiplier : (1 / groupSettings.expansionMultiplier);

    // Calculate new group size
    const newGroupSize = {
      width: group.size.width * sizeMultiplier,
      height: group.size.height * sizeMultiplier
    };

    // If expanding, arrange cards inside the group bounds
    let updatedCards = state.cards;
    if (isExpanding) {
      // Get cards sorted by cardOrder for proper positioning
      const cardOrder = group.cardOrder || [];
      const groupCards = state.cards
        .filter(c => c.groupId === groupId)
        .sort((a, b) => {
          const indexA = cardOrder.indexOf(a.id);
          const indexB = cardOrder.indexOf(b.id);
          const orderA = indexA === -1 ? 999999 : indexA;
          const orderB = indexB === -1 ? 999999 : indexB;
          return orderA - orderB;
        });

      if (groupCards.length > 0) {
        const padding = 20;
        const headerHeight = group.style?.showHeader ? 50 : 10;
        const spacing = groupSettings.expandedCardSpacing;

        // Calculate available space in expanded group
        const availableWidth = newGroupSize.width - padding * 2;

        // Calculate optimal grid layout
        const cardCount = groupCards.length;
        const cols = Math.ceil(Math.sqrt(cardCount));

        // Calculate card size to fit in grid with spacing (using configurable max width)
        const cardWidth = Math.min(groupSettings.expandedCardMaxWidth, (availableWidth - (cols - 1) * spacing) / cols);
        const cardHeight = cardWidth * 0.67; // Maintain aspect ratio

        // Position each card in the grid based on sorted order
        updatedCards = state.cards.map(card => {
          if (card.groupId !== groupId) return card;

          const cardIndex = groupCards.findIndex(c => c.id === card.id);
          const col = cardIndex % cols;
          const row = Math.floor(cardIndex / cols);

          return {
            ...card,
            position: {
              x: group.position.x + padding + col * (cardWidth + spacing),
              y: group.position.y + headerHeight + padding + row * (cardHeight + spacing)
            },
            size: {
              width: cardWidth,
              height: cardHeight
            }
          };
        });
      }
    }

    return {
      cards: updatedCards,
      // When expanding, select the group to bring it to front
      selectedGroupId: isExpanding ? groupId : state.selectedGroupId,
      groups: state.groups.map(g =>
        g.id === groupId
          ? {
              ...g,
              expanded: !g.expanded,
              size: newGroupSize
            }
          : g
      )
    };
  }),

  // Assign a card to a group
  // Card becomes a thumbnail icon inside the group (group stays collapsed)
  assignCardToGroup: (cardId, groupId) => set((state) => {
    const group = state.groups.find(g => g.id === groupId);
    if (!group) return state;

    // Get the card's previous group to remove it from that group's cardOrder
    const card = state.cards.find(c => c.id === cardId);
    const previousGroupId = card?.groupId;

    // Position the card inside the group bounds for when it expands
    const existingGroupCards = state.cards.filter(c => c.groupId === groupId);
    const cardIndex = existingGroupCards.length;

    // Calculate position within group (grid layout when expanded)
    const padding = 20;
    const headerHeight = group.style?.showHeader ? 40 : 0;
    const cardWidth = 200;
    const cardHeight = 150;
    const cols = 3;
    const col = cardIndex % cols;
    const row = Math.floor(cardIndex / cols);

    const newPosition = {
      x: group.position.x + padding + col * (cardWidth + 20),
      y: group.position.y + headerHeight + padding + row * (cardHeight + 20)
    };

    return {
      cards: state.cards.map(c =>
        c.id === cardId
          ? { ...c, groupId, position: newPosition }
          : c
      ),
      // ALWAYS update the target group to force re-render and show new card
      // The lastCardAdded timestamp ensures a new object reference is created
      groups: state.groups.map(g => {
        // Remove card from previous group's cardOrder
        if (previousGroupId && g.id === previousGroupId && g.id !== groupId) {
          return {
            ...g,
            cardOrder: (g.cardOrder || []).filter(id => id !== cardId)
          };
        }

        if (g.id !== groupId) return g;

        // Always create new object reference with timestamp to trigger re-render
        const currentCardOrder = g.cardOrder || [];
        // Only add to cardOrder if not already present
        const newCardOrder = currentCardOrder.includes(cardId)
          ? currentCardOrder
          : [...currentCardOrder, cardId];

        const updatedGroup = {
          ...g,
          lastCardAdded: Date.now(),
          cardOrder: newCardOrder
        };

        // If group was expanded, collapse it to show thumbnails
        if (g.expanded) {
          updatedGroup.expanded = false;
          updatedGroup.size = { width: g.size.width / 2, height: g.size.height / 2 };
        }

        return updatedGroup;
      })
    };
  }),

  // Remove card from its group (make it ungrouped)
  removeCardFromGroup: (cardId) => set((state) => {
    const card = state.cards.find(c => c.id === cardId);
    const groupId = card?.groupId;

    return {
      cards: state.cards.map(c =>
        c.id === cardId ? { ...c, groupId: null } : c
      ),
      // Remove from group's cardOrder
      groups: groupId
        ? state.groups.map(g =>
            g.id === groupId
              ? { ...g, cardOrder: (g.cardOrder || []).filter(id => id !== cardId) }
              : g
          )
        : state.groups
    };
  }),

  // Reorder cards within a group (for drag and drop reordering)
  reorderCardsInGroup: (groupId, fromIndex, toIndex) => set((state) => {
    const group = state.groups.find(g => g.id === groupId);
    if (!group) return state;

    // Get the cards in this group to build/validate cardOrder
    const groupCardIds = state.cards
      .filter(c => c.groupId === groupId)
      .map(c => c.id);

    if (groupCardIds.length === 0) return state;

    // Build cardOrder from scratch if empty or out of sync
    // This ensures we always have a valid cardOrder to work with
    const existingOrder = group.cardOrder || [];

    // Build cardOrder: use existing order for valid cards, append any new cards
    let cardOrder;
    if (existingOrder.length === 0) {
      cardOrder = [...groupCardIds];
    } else {
      const validExisting = existingOrder.filter(id => groupCardIds.includes(id));
      const newCards = groupCardIds.filter(id => !existingOrder.includes(id));
      cardOrder = [...validExisting, ...newCards];
    }

    // Validate indices
    if (fromIndex < 0 || fromIndex >= cardOrder.length ||
        toIndex < 0 || toIndex >= cardOrder.length ||
        fromIndex === toIndex) {
      return state;
    }

    // Perform the reorder: remove from old position and insert at new position
    const movedCardId = cardOrder[fromIndex];
    cardOrder = cardOrder.filter((_, i) => i !== fromIndex);
    cardOrder.splice(toIndex, 0, movedCardId);

    return {
      groups: state.groups.map(g =>
        g.id === groupId
          ? { ...g, cardOrder, cardOrderUpdatedAt: Date.now() }
          : g
      )
    };
  }),

  // Get cards belonging to a specific group, sorted by cardOrder
  getCardsInGroup: (groupId) => {
    const state = get();
    const group = state.groups.find(g => g.id === groupId);
    const cardOrder = group?.cardOrder || [];
    const filtered = state.cards.filter(card => card.groupId === groupId);

    // Sort by cardOrder, cards not in cardOrder go to the end
    return filtered.sort((a, b) => {
      const indexA = cardOrder.indexOf(a.id);
      const indexB = cardOrder.indexOf(b.id);
      const orderA = indexA === -1 ? 999999 : indexA;
      const orderB = indexB === -1 ? 999999 : indexB;
      return orderA - orderB;
    });
  },

  // Get ungrouped cards
  getUngroupedCards: () => {
    const state = get();
    return state.cards.filter(card => !card.groupId);
  },

  // Arrange cards within a specific group using the group's inner layout
  arrangeCardsInGroup: (groupId, layoutType = null) => {
    const state = get();
    const group = state.groups.find(g => g.id === groupId);
    if (!group) return;

    // Get cards sorted by cardOrder for proper positioning
    const cardOrder = group.cardOrder || [];
    const groupCards = state.cards
      .filter(c => c.groupId === groupId)
      .sort((a, b) => {
        const indexA = cardOrder.indexOf(a.id);
        const indexB = cardOrder.indexOf(b.id);
        const orderA = indexA === -1 ? 999999 : indexA;
        const orderB = indexB === -1 ? 999999 : indexB;
        return orderA - orderB;
      });
    if (groupCards.length === 0) return;

    const layout = layoutType || group.innerLayout || 'grid';
    const padding = 20;
    const headerHeight = group.style.showHeader ? 40 : 0;

    // Available space within group bounds
    const availableWidth = group.size.width - padding * 2;
    const availableHeight = group.size.height - padding * 2 - headerHeight;
    const startX = group.position.x + padding;
    const startY = group.position.y + padding + headerHeight;

    let updatedCards = [...state.cards];

    switch (layout) {
      case 'grid': {
        const cols = Math.ceil(Math.sqrt(groupCards.length));
        const cardWidth = Math.min(200, (availableWidth - (cols - 1) * 20) / cols);
        const cardHeight = cardWidth * 0.67; // Maintain aspect ratio

        groupCards.forEach((card, index) => {
          const col = index % cols;
          const row = Math.floor(index / cols);
          const x = startX + col * (cardWidth + 20);
          const y = startY + row * (cardHeight + 20);

          updatedCards = updatedCards.map(c =>
            c.id === card.id
              ? { ...c, position: { x, y }, size: { width: cardWidth, height: cardHeight } }
              : c
          );
        });
        break;
      }

      case 'line': {
        const cardWidth = Math.min(200, (availableWidth - (groupCards.length - 1) * 20) / groupCards.length);
        const cardHeight = cardWidth * 0.67;

        groupCards.forEach((card, index) => {
          const x = startX + index * (cardWidth + 20);
          const y = startY + (availableHeight - cardHeight) / 2;

          updatedCards = updatedCards.map(c =>
            c.id === card.id
              ? { ...c, position: { x, y }, size: { width: cardWidth, height: cardHeight } }
              : c
          );
        });
        break;
      }

      case 'circle': {
        const centerX = startX + availableWidth / 2;
        const centerY = startY + availableHeight / 2;
        const radius = Math.min(availableWidth, availableHeight) / 2 - 60;
        const cardSize = Math.min(120, radius * 0.6);

        groupCards.forEach((card, index) => {
          const angle = (index / groupCards.length) * Math.PI * 2 - Math.PI / 2;
          const x = centerX + radius * Math.cos(angle) - cardSize / 2;
          const y = centerY + radius * Math.sin(angle) - cardSize * 0.67 / 2;

          updatedCards = updatedCards.map(c =>
            c.id === card.id
              ? { ...c, position: { x, y }, size: { width: cardSize, height: cardSize * 0.67 } }
              : c
          );
        });
        break;
      }

      case 'free':
      default:
        // Don't rearrange, just ensure cards are within bounds
        break;
    }

    set({ cards: updatedCards });

    // Update group's inner layout setting
    if (layoutType) {
      get().updateGroup(groupId, { innerLayout: layoutType });
    }
  },

  // Auto-resize group to fit its cards
  autoResizeGroup: (groupId) => {
    const state = get();
    const group = state.groups.find(g => g.id === groupId);
    if (!group) return;

    const groupCards = state.cards.filter(c => c.groupId === groupId);
    if (groupCards.length === 0) return;

    const padding = 30;
    const headerHeight = group.style.showHeader ? 50 : 10;

    // Calculate bounding box of all cards
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;

    groupCards.forEach(card => {
      const cardX = card.position?.x || 0;
      const cardY = card.position?.y || 0;
      const cardW = card.size?.width || 200;
      const cardH = card.size?.height || 150;

      minX = Math.min(minX, cardX);
      minY = Math.min(minY, cardY);
      maxX = Math.max(maxX, cardX + cardW);
      maxY = Math.max(maxY, cardY + cardH);
    });

    const newPosition = {
      x: minX - padding,
      y: minY - padding - headerHeight,
    };
    const newSize = {
      width: maxX - minX + padding * 2,
      height: maxY - minY + padding * 2 + headerHeight,
    };

    get().updateGroup(groupId, { position: newPosition, size: newSize });
  },

  // Navigate/pan to a specific group
  panToGroup: (groupId) => {
    const state = get();
    const group = state.groups.find(g => g.id === groupId);
    if (!group) return;

    // Center the view on the group
    const viewportWidth = window.innerWidth;
    const viewportHeight = window.innerHeight - 60; // Account for toolbar

    const groupCenterX = group.position.x + group.size.width / 2;
    const groupCenterY = group.position.y + group.size.height / 2;

    const panX = viewportWidth / 2 - groupCenterX * state.zoomLevel;
    const panY = viewportHeight / 2 - groupCenterY * state.zoomLevel;

    set({ panX, panY, selectedGroupId: groupId });
  },

  // Utility: Calculate optimal card size to prevent overlap
  // FINITE layouts (circle, grid): Shrink cards as more are added
  // INFINITE layouts (line, curve, snake): Keep size, extend canvas
  calculateOptimalCardSize: (cardCount, layoutType, availableSpace, minSpacing = 30) => {
    if (cardCount === 0) return { width: 300, height: 200 };

    const defaultWidth = 300;
    const defaultHeight = 200;
    let optimalWidth = defaultWidth;
    let optimalHeight = defaultHeight;

    switch (layoutType) {
      case 'circle': {
        // FINITE: Circle has fixed radius, must shrink cards
        // Dynamically increase radius slightly, but still shrink for many cards
        const baseRadius = 300;
        const maxRadius = 500; // Maximum circle size before aggressive shrinking
        const radius = Math.min(maxRadius, baseRadius + (cardCount - 5) * 10);

        // Calculate arc length per card (accounting for card diagonal)
        const cardDiagonal = Math.sqrt(defaultWidth * defaultWidth + defaultHeight * defaultHeight);
        const circumference = 2 * Math.PI * radius;
        const spacePerCard = circumference / cardCount;
        const requiredSpace = cardDiagonal + minSpacing;

        if (spacePerCard < requiredSpace) {
          // Aggressive scaling for finite circle
          const scale = Math.max(0.15, (spacePerCard - minSpacing) / cardDiagonal);
          optimalWidth = Math.round(defaultWidth * scale);
          optimalHeight = Math.round(defaultHeight * scale);
        }
        break;
      }

      case 'grid': {
        // FINITE: Grid is bounded by viewport, must shrink cards
        const cols = Math.ceil(Math.sqrt(cardCount));
        const rows = Math.ceil(cardCount / cols);
        const availableWidth = availableSpace?.width || 1600;
        const availableHeight = availableSpace?.height || 800;

        const maxCardWidth = (availableWidth - (cols + 1) * minSpacing) / cols;
        const maxCardHeight = (availableHeight - (rows + 1) * minSpacing) / rows;

        // Always shrink to fit grid
        const widthScale = maxCardWidth / defaultWidth;
        const heightScale = maxCardHeight / defaultHeight;
        const scale = Math.max(0.15, Math.min(widthScale, heightScale));

        optimalWidth = Math.round(defaultWidth * scale);
        optimalHeight = Math.round(defaultHeight * scale);
        break;
      }

      case 'line': {
        // INFINITE: Line extends horizontally, keep cards at full size
        // No vertical variation, so no overlap possible with proper spacing
        optimalWidth = defaultWidth;
        optimalHeight = defaultHeight;
        break;
      }

      case 'curve':
      case 'snake': {
        // SEMI-INFINITE: Extends horizontally but has vertical variation
        // Need to check if wave amplitude causes overlap
        const cardSpacing = 350; // Horizontal spacing
        const amplitude = layoutType === 'curve' ? 200 : 150; // Vertical wave amplitude

        // Calculate if cards would overlap considering both dimensions
        // At closest vertical approach (wave peaks), cards need enough space
        const minVerticalGap = 50; // Minimum gap between cards
        const requiredVerticalSpace = defaultHeight + minVerticalGap;

        // If wave amplitude is too small for card height, shrink cards
        if (amplitude * 2 < requiredVerticalSpace) {
          const scale = Math.max(0.5, (amplitude * 2 - minVerticalGap) / defaultHeight);
          optimalWidth = Math.round(defaultWidth * scale);
          optimalHeight = Math.round(defaultHeight * scale);
        } else {
          // Keep full size if wave has enough vertical space
          optimalWidth = defaultWidth;
          optimalHeight = defaultHeight;
        }
        break;
      }
    }

    return { width: Math.round(optimalWidth), height: Math.round(optimalHeight) };
  },

  // Layout algorithms
  arrangeInCircle: () => {
    const state = get();
    if (state.cards.length === 0) return;

    const centerX = 800; // Approximate playfield center
    const centerY = 400;

    // FINITE: Dynamic radius that grows with card count (up to max)
    const baseRadius = 300;
    const maxRadius = 500;
    const radius = Math.min(maxRadius, baseRadius + (state.cards.length - 5) * 10);
    const angleStep = (2 * Math.PI) / state.cards.length;

    // Calculate optimal size to prevent overlap
    const optimalSize = get().calculateOptimalCardSize(
      state.cards.length,
      'circle',
      { width: 1600, height: 800 }
    );

    // Check if cards were resized
    const wasResized = optimalSize.width < 300 || optimalSize.height < 200;

    const updatedCards = state.cards.map((card, index) => {
      const angle = index * angleStep - Math.PI / 2;
      const x = centerX + radius * Math.cos(angle) - optimalSize.width / 2;
      const y = centerY + radius * Math.sin(angle) - optimalSize.height / 2;

      return {
        ...card,
        position: { x, y },
        size: optimalSize // Apply optimal size
      };
    });

    set({ cards: updatedCards, activeLayout: 'circle' });

    // Show notification if cards were auto-resized
    if (wasResized) {
      get().setNotification({
        message: `${state.cards.length} cards fit in circle. Cards auto-resized - use zoom to see details.`,
        type: 'info'
      });
    }
  },

  arrangeInCurve: () => {
    const state = get();
    if (state.cards.length === 0) return;

    const height = 800;
    const padding = 100;
    const cardSpacing = 350; // Fixed spacing between cards
    const amplitude = 200; // Wave amplitude (matches calculation)

    // Calculate optimal size (may shrink if wave causes overlap)
    const optimalSize = get().calculateOptimalCardSize(
      state.cards.length,
      'curve',
      { width: 1600, height }
    );

    const wasResized = optimalSize.width < 300 || optimalSize.height < 200;

    // SEMI-INFINITE: Extend horizontally, sine wave follows
    const totalWidth = padding + (state.cards.length * cardSpacing);

    const updatedCards = state.cards.map((card, index) => {
      const x = padding + (index * cardSpacing);
      // Sine wave - 2 complete waves across all cards
      const t = index / Math.max(1, state.cards.length - 1);
      const y = height / 2 + Math.sin(t * Math.PI * 2) * amplitude - optimalSize.height / 2;

      return {
        ...card,
        position: { x, y },
        size: optimalSize
      };
    });

    set({ cards: updatedCards, activeLayout: 'curve' });

    if (wasResized) {
      get().setNotification({
        message: `Cards auto-resized for curve. Use zoom to see details.`,
        type: 'info'
      });
    } else if (state.cards.length > 5) {
      get().setNotification({
        message: `Curve extended for ${state.cards.length} cards. Use hand mode to pan.`,
        type: 'info'
      });
    }
  },

  arrangeInGrid: () => {
    const state = get();
    if (state.cards.length === 0) return;

    const cols = Math.ceil(Math.sqrt(state.cards.length));
    const rows = Math.ceil(state.cards.length / cols);
    const spacing = 50;

    // Calculate optimal size to prevent overlap
    const optimalSize = get().calculateOptimalCardSize(
      state.cards.length,
      'grid',
      { width: 1600, height: 800 }
    );

    const wasResized = optimalSize.width < 300 || optimalSize.height < 200;

    const totalWidth = cols * (optimalSize.width + spacing);
    const totalHeight = rows * (optimalSize.height + spacing);
    const startX = (1600 - totalWidth) / 2;
    const startY = (800 - totalHeight) / 2;

    const updatedCards = state.cards.map((card, index) => {
      const col = index % cols;
      const row = Math.floor(index / cols);
      const x = startX + col * (optimalSize.width + spacing);
      const y = startY + row * (optimalSize.height + spacing);

      return {
        ...card,
        position: { x, y },
        size: optimalSize
      };
    });

    set({ cards: updatedCards, activeLayout: 'grid' });

    if (wasResized) {
      get().setNotification({
        message: `Cards auto-resized to prevent overlap. Use zoom to see details.`,
        type: 'info'
      });
    }
  },

  arrangeInLine: () => {
    const state = get();
    if (state.cards.length === 0) return;

    const height = 800;
    const padding = 100;
    const cardSpacing = 350; // Fixed spacing between cards (card width + gap)

    // Calculate optimal size (will keep full size for infinite layouts)
    const optimalSize = get().calculateOptimalCardSize(
      state.cards.length,
      'line',
      { width: 1600, height }
    );

    const wasResized = optimalSize.width < 300 || optimalSize.height < 200;

    // INFINITE: Extend horizontally as needed
    const totalWidth = padding + (state.cards.length * cardSpacing);

    const updatedCards = state.cards.map((card, index) => {
      const x = padding + (index * cardSpacing);
      const y = height / 2 - optimalSize.height / 2;

      return {
        ...card,
        position: { x, y },
        size: optimalSize
      };
    });

    set({ cards: updatedCards, activeLayout: 'line' });

    if (wasResized) {
      get().setNotification({
        message: `Cards auto-resized to prevent overlap. Use zoom to see details.`,
        type: 'info'
      });
    } else if (state.cards.length > 5) {
      get().setNotification({
        message: `Line extended for ${state.cards.length} cards. Use hand mode to pan.`,
        type: 'info'
      });
    }
  },

  arrangeInSnake: () => {
    const state = get();
    if (state.cards.length === 0) return;

    const height = 800;
    const padding = 100;
    const cardSpacing = 350; // Fixed spacing between cards
    const amplitude = 150; // Wave amplitude
    const frequency = 0.5; // Wave frequency - 0.5 means 2 cards per wave cycle

    // Calculate optimal size (will keep full size for infinite layouts)
    const optimalSize = get().calculateOptimalCardSize(
      state.cards.length,
      'snake',
      { width: 1600, height }
    );

    const wasResized = optimalSize.width < 300 || optimalSize.height < 200;

    // INFINITE: Extend horizontally with continuous snake pattern
    const totalWidth = padding + (state.cards.length * cardSpacing);

    const updatedCards = state.cards.map((card, index) => {
      const x = padding + (index * cardSpacing);

      // Continuous snake pattern based on position, not normalized
      const y = height / 2 +
        amplitude * Math.sin(index * frequency * Math.PI * 2) -
        optimalSize.height / 2;

      return {
        ...card,
        position: { x, y },
        size: optimalSize
      };
    });

    set({ cards: updatedCards, activeLayout: 'snake' });

    if (wasResized) {
      get().setNotification({
        message: `Cards auto-resized to prevent overlap. Use zoom to see details.`,
        type: 'info'
      });
    } else if (state.cards.length > 5) {
      get().setNotification({
        message: `Snake extended for ${state.cards.length} cards. Use hand mode to pan.`,
        type: 'info'
      });
    }
  },

  // Toggle auto-save
  setAutoSaveEnabled: (enabled) => set({ autoSaveEnabled: enabled }),

  // Save/Load functionality
  // Uses debounce to prevent excessive saves; silent mode prevents UI flickering during drag
  saveToStorage: debounce(async (customFileName = null, options = {}) => {
    const state = get();
    const isAutoSave = !customFileName && !options.force;

    // Skip auto-save if disabled
    if (isAutoSave && !state.autoSaveEnabled) {
      return;
    }

    // Only show saving indicator for explicit saves (not auto-saves) to prevent flickering
    if (!isAutoSave) {
      set({ isSaving: true, storageError: null });
    }

    try {
      const data = {
        // Project metadata
        version: '2.1',
        projectName: state.projectName,
        timestamp: Date.now(),

        // Canvas settings
        background: state.background,
        zoomLevel: state.zoomLevel,
        panX: state.panX,
        panY: state.panY,

        // Layout settings
        activeLayout: state.activeLayout,
        layoutSettings: state.layoutSettings,

        // Animation & appearance settings
        cardAnimationSpeed: state.cardAnimationSpeed,
        cardBackdropOpacity: state.cardBackdropOpacity,
        groupSettings: state.groupSettings,

        // Content
        cards: state.cards.map(card => ({
          ...card,
          // Don't save video files to storage, only metadata
          mediaSrc: card.mediaType === 'video' ? null : card.mediaSrc
        })),
        textFields: state.textFields,
        groups: state.groups,
      };

      await savePresentation('current', data);

      // Update last saved time (silently for auto-saves)
      if (isAutoSave) {
        set({
          lastSaved: Date.now(),
          lastSavedFileName: 'Auto Save',
          storageError: null
        });
      } else {
        set({
          isSaving: false,
          lastSaved: Date.now(),
          lastSavedFileName: customFileName || 'Manual Save',
          storageError: null
        });
      }
    } catch (error) {
      console.error('Save failed:', error);
      set({
        isSaving: false,
        storageError: error.message
      });
    }
  }, 1000), // Debounce for 1 second

  loadFromStorage: async () => {
    try {
      const data = await loadPresentation('current');

      if (data) {
        // Calculate max IDs from existing items to prevent ID collisions after deletions
        const maxCardId = data.cards?.length > 0
          ? Math.max(...data.cards.map(c => parseInt(c.id.replace('card-', ''), 10) || 0)) + 1
          : 0;
        const maxTextFieldId = data.textFields?.length > 0
          ? Math.max(...data.textFields.map(t => parseInt(t.id.replace('text-', ''), 10) || 0)) + 1
          : 0;
        const maxGroupId = data.groups?.length > 0
          ? Math.max(...data.groups.map(g => parseInt(g.id.replace('group-', ''), 10) || 0)) + 1
          : 0;

        // Rearrange cards for any expanded groups to ensure they fit inside
        let cards = data.cards || [];
        const groups = data.groups || [];

        groups.forEach(group => {
          if (group.expanded) {
            // Get cards sorted by cardOrder for proper positioning
            const cardOrder = group.cardOrder || [];
            const groupCards = cards
              .filter(c => c.groupId === group.id)
              .sort((a, b) => {
                const indexA = cardOrder.indexOf(a.id);
                const indexB = cardOrder.indexOf(b.id);
                const orderA = indexA === -1 ? 999999 : indexA;
                const orderB = indexB === -1 ? 999999 : indexB;
                return orderA - orderB;
              });

            if (groupCards.length > 0) {
              const padding = 20;
              const headerHeight = group.style?.showHeader ? 50 : 10;
              const spacing = 20;
              const availableWidth = group.size.width - padding * 2;
              const cardCount = groupCards.length;
              const cols = Math.ceil(Math.sqrt(cardCount));
              const cardWidth = Math.min(250, (availableWidth - (cols - 1) * spacing) / cols);
              const cardHeight = cardWidth * 0.67;

              cards = cards.map(card => {
                if (card.groupId !== group.id) return card;
                const cardIndex = groupCards.findIndex(c => c.id === card.id);
                const col = cardIndex % cols;
                const row = Math.floor(cardIndex / cols);
                return {
                  ...card,
                  position: {
                    x: group.position.x + padding + col * (cardWidth + spacing),
                    y: group.position.y + headerHeight + padding + row * (cardHeight + spacing)
                  },
                  size: { width: cardWidth, height: cardHeight }
                };
              });
            }
          }
        });

        // Merge saved groupSettings with defaults (so new settings are available after update)
        const defaultGroupSettings = get().groupSettings;
        const savedGroupSettings = data.groupSettings || {};

        set({
          // Project metadata
          projectName: data.projectName || '',

          // Canvas settings
          background: data.background || { color: '#2c3e50', image: null },
          zoomLevel: data.zoomLevel || 1,
          panX: data.panX || 0,
          panY: data.panY || 0,

          // Layout settings
          activeLayout: data.activeLayout || null,
          layoutSettings: data.layoutSettings || { strokeWidth: 4, color: 'rgba(0, 255, 255, 0.8)' },

          // Animation & appearance settings
          cardAnimationSpeed: data.cardAnimationSpeed ?? 1,
          cardBackdropOpacity: data.cardBackdropOpacity ?? 0.7,
          groupSettings: { ...defaultGroupSettings, ...savedGroupSettings },

          // Content
          cards,
          textFields: data.textFields || [],
          groups,

          // ID counters
          currentCardId: maxCardId,
          currentTextFieldId: maxTextFieldId,
          currentGroupId: maxGroupId,
        });

        return true;
      }
    } catch (error) {
      console.error('Load failed:', error);
      set({ storageError: error.message });
    }

    return false;
  },

  clearAll: () => set({
    cards: [],
    textFields: [],
    groups: [],
    currentCardId: 0,
    currentTextFieldId: 0,
    currentGroupId: 0,
    videoFiles: {},
    background: { color: '#2c3e50', image: null },
    zoomLevel: 1,
    panX: 0,
    panY: 0,
    maximizedCard: null,
    selectedGroupId: null,
    lastSaved: null,
    lastSavedFileName: null,
    storageError: null
  })
}));

export default useStore;
