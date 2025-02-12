import { create } from 'zustand';

export interface UIElement {
  id: string;
  type: 'button' | 'card' | 'modal' | 'survey' | 'loobricate' | 'link' | 'action' | 'choice';
  props: any;
  state?: {
    isVisible: boolean;
    isActive: boolean;
    metadata?: any;
  };
}

interface UIStore {
  elements: Record<string, UIElement>;
  activeElements: string[];
  addElement: (element: UIElement) => void;
  removeElement: (id: string) => void;
  updateElement: (id: string, updates: Partial<UIElement>) => void;
  setElementState: (id: string, state: UIElement['state']) => void;
  clearElements: () => void;
}

const useUIStore = create<UIStore>((set) => ({
  elements: {},
  activeElements: [],

  addElement: (element) =>
    set((state) => ({
      elements: {
        ...state.elements,
        [element.id]: element
      },
      activeElements: [...state.activeElements, element.id]
    })),

  removeElement: (id) =>
    set((state) => {
      const { [id]: removed, ...elements } = state.elements;
      return {
        elements,
        activeElements: state.activeElements.filter((elementId) => elementId !== id)
      };
    }),

  updateElement: (id, updates) =>
    set((state) => ({
      elements: {
        ...state.elements,
        [id]: {
          ...state.elements[id],
          ...updates
        }
      }
    })),

  setElementState: (id, newState) =>
    set((state) => ({
      elements: {
        ...state.elements,
        [id]: {
          ...state.elements[id],
          state: {
            ...state.elements[id].state,
            ...newState
          }
        }
      }
    })),

  clearElements: () =>
    set({
      elements: {},
      activeElements: []
    })
}));

export default useUIStore; 