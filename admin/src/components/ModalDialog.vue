<script setup lang="ts">
withDefaults(
  defineProps<{
    open: boolean;
    title: string;
    subtitle?: string;
    width?: string;
  }>(),
  { width: 'max-w-lg', subtitle: '' },
);

const emit = defineEmits<{ close: [] }>();
</script>

<template>
  <Teleport to="body">
    <Transition name="fade">
      <div
        v-if="open"
        class="fixed inset-0 z-[9000] flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-sm"
        @click.self="emit('close')"
      >
        <div
          class="max-h-[90vh] w-full overflow-hidden rounded-2xl bg-white shadow-2xl"
          :class="width"
        >
          <header class="flex items-start justify-between border-b border-slate-100 px-6 py-4">
            <div>
              <h3 class="text-base font-semibold text-slate-800">{{ title }}</h3>
              <p v-if="subtitle" class="mt-0.5 text-xs text-slate-400">{{ subtitle }}</p>
            </div>
            <button
              class="rounded-lg p-1 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
              @click="emit('close')"
            >
              <svg class="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M6 6l12 12M18 6L6 18" />
              </svg>
            </button>
          </header>

          <div class="max-h-[calc(90vh-8rem)] overflow-y-auto px-6 py-5">
            <slot />
          </div>

          <footer v-if="$slots.footer" class="flex justify-end gap-2 border-t border-slate-100 bg-slate-50/60 px-6 py-3">
            <slot name="footer" />
          </footer>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.fade-enter-active,
.fade-leave-active {
  transition: opacity 0.18s ease;
}
.fade-enter-from,
.fade-leave-to {
  opacity: 0;
}
</style>
