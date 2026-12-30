<script setup lang="ts">
import { toastState } from '@/composables/useToast';

const styleOf = (type: string): string => {
  if (type === 'success') return 'border-emerald-200 bg-emerald-50 text-emerald-700';
  if (type === 'error') return 'border-red-200 bg-red-50 text-red-600';
  return 'border-slate-200 bg-white text-slate-600';
};
</script>

<template>
  <Teleport to="body">
    <div class="pointer-events-none fixed bottom-6 right-6 z-[9999] flex w-80 flex-col gap-2">
      <TransitionGroup name="toast">
        <div
          v-for="item in toastState.items"
          :key="item.id"
          class="pointer-events-auto rounded-xl border px-4 py-3 text-sm shadow-lg"
          :class="styleOf(item.type)"
        >
          {{ item.message }}
        </div>
      </TransitionGroup>
    </div>
  </Teleport>
</template>

<style scoped>
.toast-enter-active,
.toast-leave-active {
  transition: all 0.25s ease;
}
.toast-enter-from,
.toast-leave-to {
  opacity: 0;
  transform: translateY(8px);
}
</style>
