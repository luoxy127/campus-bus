import { reactive } from 'vue';

export interface ToastItem {
  id: number;
  type: 'success' | 'error' | 'info';
  message: string;
}

const state = reactive<{ items: ToastItem[] }>({ items: [] });
let seed = 0;

function push(type: ToastItem['type'], message: string): void {
  const id = (seed += 1);
  state.items.push({ id, type, message });
  setTimeout(() => {
    const index = state.items.findIndex((item) => item.id === id);
    if (index >= 0) state.items.splice(index, 1);
  }, 3000);
}

export const toastState = state;

export function useToast() {
  return {
    success: (message: string): void => push('success', message),
    error: (message: string): void => push('error', message),
    info: (message: string): void => push('info', message),
  };
}
