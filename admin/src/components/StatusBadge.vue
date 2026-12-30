<script setup lang="ts">
import { computed } from 'vue';
import type { TaskStatus } from '@/api/types';
import { statusMeta } from '@/utils/status';

const props = defineProps<{ status: TaskStatus; size?: 'sm' | 'md' }>();

const meta = computed(() => statusMeta[props.status] ?? statusMeta.ASSIGNED);
</script>

<template>
  <span
    class="inline-flex items-center gap-1.5 rounded-full border font-medium"
    :class="[meta.badge, size === 'sm' ? 'px-2 py-0.5 text-xs' : 'px-2.5 py-1 text-xs']"
  >
    <span class="h-1.5 w-1.5 rounded-full" :class="meta.dot" />
    {{ meta.label }}
  </span>
</template>
