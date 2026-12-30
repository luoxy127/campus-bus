<script setup lang="ts">
withDefaults(
  defineProps<{
    label: string;
    value: number | string;
    hint?: string;
    tone?: 'brand' | 'emerald' | 'amber' | 'red';
    icon?: string;
  }>(),
  { hint: '', tone: 'brand', icon: '' },
);

const tones: Record<string, string> = {
  brand: 'bg-blue-50 text-brand',
  emerald: 'bg-emerald-50 text-emerald-600',
  amber: 'bg-amber-50 text-amber-600',
  red: 'bg-red-50 text-red-500',
};
</script>

<template>
  <div class="card p-5">
    <div class="flex items-start justify-between">
      <div>
        <p class="text-xs font-medium text-slate-400">{{ label }}</p>
        <p class="mt-2 text-2xl font-bold text-slate-800">{{ value }}</p>
        <p v-if="hint" class="mt-1 text-[11px] text-slate-400">{{ hint }}</p>
      </div>
      <div v-if="icon" class="flex h-9 w-9 items-center justify-center rounded-xl" :class="tones[tone]">
        <svg class="h-4.5 w-4.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8">
          <path :d="icon" stroke-linecap="round" stroke-linejoin="round" />
        </svg>
      </div>
    </div>
  </div>
</template>
