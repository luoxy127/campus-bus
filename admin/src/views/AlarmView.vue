<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { RouterLink } from 'vue-router';
import { alarmApi } from '@/api';
import type { Alarm } from '@/api/types';
import StatusBadge from '@/components/StatusBadge.vue';
import { useToast } from '@/composables/useToast';
import { distanceText, fullTime } from '@/utils/format';
import { alarmTypeMeta } from '@/utils/status';

const toast = useToast();

const alarms = ref<Alarm[]>([]);
const total = ref(0);
const page = ref(1);
const size = 12;
const status = ref('PENDING');
const loading = ref(false);
const handling = ref<number | null>(null);

const tabs = [
  { value: 'PENDING', label: '待处理' },
  { value: 'HANDLED', label: '已处理' },
  { value: '', label: '全部' },
];

const totalPages = computed(() => Math.max(1, Math.ceil(total.value / size)));

async function load(): Promise<void> {
  loading.value = true;
  try {
    const result = await alarmApi.list({ status: status.value || undefined, page: page.value, size });
    alarms.value = result.list;
    total.value = result.total;
  } catch (error) {
    toast.error(error instanceof Error ? error.message : '加载失败');
  } finally {
    loading.value = false;
  }
}

async function handle(alarm: Alarm): Promise<void> {
  handling.value = alarm.id;
  try {
    await alarmApi.handle(alarm.id);
    toast.success('已标记处理，可在任务详情中查看记录');
    await load();
  } catch (error) {
    toast.error(error instanceof Error ? error.message : '操作失败');
  } finally {
    handling.value = null;
  }
}

function switchTab(value: string): void {
  status.value = value;
  page.value = 1;
  load();
}

function goPage(next: number): void {
  if (next < 1 || next > totalPages.value) return;
  page.value = next;
  load();
}

onMounted(load);
</script>

<template>
  <div class="space-y-4">
    <div class="card flex flex-wrap items-center gap-2 px-5 py-3">
      <button
        v-for="tab in tabs"
        :key="tab.value"
        class="rounded-lg px-3 py-1.5 text-xs font-medium transition"
        :class="status === tab.value ? 'bg-brand text-white' : 'bg-slate-100 text-slate-500 hover:bg-slate-200'"
        @click="switchTab(tab.value)"
      >
        {{ tab.label }}
      </button>
      <span class="ml-auto text-xs text-slate-400">共 {{ total }} 条报警</span>
      <button class="btn-ghost btn-sm" @click="load">刷新</button>
    </div>

    <div class="card overflow-hidden">
      <div class="overflow-x-auto">
        <table class="table-base min-w-[980px]">
          <thead>
            <tr>
              <th>报警内容</th>
              <th>任务</th>
              <th>车辆 / 司机</th>
              <th>偏离距离</th>
              <th>发生时间</th>
              <th>状态</th>
              <th class="text-right">操作</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="alarm in alarms" :key="alarm.id">
              <td class="max-w-[300px]">
                <p class="text-sm text-slate-700">{{ alarm.message }}</p>
                <p class="text-[11px] text-red-500">{{ alarmTypeMeta[alarm.type] ?? alarm.type }}</p>
              </td>
              <td>
                <RouterLink :to="`/tasks/${alarm.task_id}`" class="font-medium text-brand hover:underline">
                  {{ alarm.code }}
                </RouterLink>
                <div class="mt-0.5">
                  <StatusBadge v-if="alarm.task_status" :status="alarm.task_status" size="sm" />
                </div>
              </td>
              <td>
                {{ alarm.plate_no }}
                <p class="text-[11px] text-slate-400">{{ alarm.driver_name }}</p>
              </td>
              <td class="text-sm text-slate-600">{{ distanceText(alarm.distance) }}</td>
              <td class="text-xs text-slate-500">{{ fullTime(alarm.created_at) }}</td>
              <td>
                <span
                  class="rounded-full px-2 py-0.5 text-xs"
                  :class="alarm.status === 'PENDING' ? 'bg-red-50 text-red-600' : 'bg-slate-100 text-slate-500'"
                >
                  {{ alarm.status === 'PENDING' ? '待处理' : '已处理' }}
                </span>
              </td>
              <td>
                <div class="flex justify-end gap-1.5">
                  <RouterLink :to="`/tasks/${alarm.task_id}`" class="btn-ghost btn-sm">任务详情</RouterLink>
                  <button
                    v-if="alarm.status === 'PENDING'"
                    class="btn-primary btn-sm"
                    :disabled="handling === alarm.id"
                    @click="handle(alarm)"
                  >
                    {{ handling === alarm.id ? '处理中…' : '标记已处理' }}
                  </button>
                </div>
              </td>
            </tr>
            <tr v-if="!loading && alarms.length === 0">
              <td colspan="7" class="py-12 text-center text-sm text-slate-400">
                {{ status === 'PENDING' ? '当前没有待处理报警' : '暂无报警记录' }}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <div class="flex items-center justify-between border-t border-slate-100 px-5 py-3 text-xs text-slate-500">
        <span>第 {{ page }} / {{ totalPages }} 页</span>
        <div class="flex gap-2">
          <button class="btn-ghost btn-sm" :disabled="page <= 1" @click="goPage(page - 1)">上一页</button>
          <button class="btn-ghost btn-sm" :disabled="page >= totalPages" @click="goPage(page + 1)">下一页</button>
        </div>
      </div>
    </div>
  </div>
</template>
