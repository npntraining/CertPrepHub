import { create } from 'zustand';

let nextId = 1;

export const useToastStore = create((set) => ({
  toasts: [],
  addToast: ({ title, message, type = 'info', duration = 4500 }) => {
    const id = nextId++;
    set((state) => ({
      toasts: [...state.toasts, { id, title, message, type }],
    }));
    if (duration > 0) {
      setTimeout(() => {
        set((state) => ({
          toasts: state.toasts.filter((t) => t.id !== id),
        }));
      }, duration);
    }
    return id;
  },
  removeToast: (id) =>
    set((state) => ({
      toasts: state.toasts.filter((t) => t.id !== id),
    })),
}));

export function notifySuccess(title, message) {
  useToastStore.getState().addToast({ title, message, type: 'success' });
}

export function notifyError(title, message) {
  useToastStore.getState().addToast({ title, message, type: 'error', duration: 6000 });
}

export function notifyWarning(title, message) {
  useToastStore.getState().addToast({ title, message, type: 'warning', duration: 5000 });
}

export function notifyInfo(title, message) {
  useToastStore.getState().addToast({ title, message, type: 'info' });
}
