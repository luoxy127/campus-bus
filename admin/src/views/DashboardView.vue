<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { RouterLink } from 'vue-router';
import { statsApi } from '@/api';
import type { Overview } from '@/api/types';
import StatCard from '@/components/StatCard.vue';
import StatusBadge from '@/components/StatusBadge.vue';
import { fullTime } from '@/utils/format';

const overview = ref<Overview | null>(null);
const loading = ref(true);
const errorMsg = ref('');

const maxTrend = computed(() => {
  const list = overview.value?.trend ?? [];
  return Math.max(1, ...list.map((item) => item.total));
});

/** 柱高用像素算，避免百分比在 flex 容器里解析成 0 */
const BAR_MAX_PX = 120;
const barHeight = (value: number): number =>
  value > 0 ? Math.max(4, Math.round((value / maxTrend.value) * BAR_MAX_PX)) : 0;

const statusCards = computed(() => {
  const status = overview.value?.status;
  if (!status) return [];
  return [
    { key: 'ASSIGNED', value: status.ASSIGNED },
    { key: 'CONFIRMED', value: status.CONFIRMED },
    { key: 'RUNNING', value: status.RUNNING },
    { key: 'COMPLETED', value: status.COMPLETED },
    { key: 'CANCELLED', value: status.CANCELLED },
  ];
});

const totalTasks = computed(() =>
  statusCards.value.reduce((sum, item) => sum + Number(item.value ?? 0), 0),
);

async function load(): Promise<void> {
  loading.value = true;
  errorMsg.value = '';
  try {
    overview.value = await statsApi.overview();
  } catch (error) {
    errorMsg.value = error instanceof Error ? error.message : '加载失败';
  } finally {
    loading.value = false;
  }
}

onMounted(load);
</script>

<template>
  <div class="space-y-5">
    <div v-if="errorMsg" class="card flex items-center justify-between p-4 text-sm text-red-600">
      {{ errorMsg }}
      <button class="btn-ghost btn-sm" @click="load">重试</button>
    </div>

    <div class="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <StatCard
        label="今日任务"
        :value="overview?.todayTasks ?? '—'"
        hint="按计划开始时间统计"
        tone="brand"
        icon="M8 7V3m8 4V3M3 11h18M5 7h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2z"
      />
      <StatCard
        label="进行中任务"
        :value="overview?.status.RUNNING ?? '—'"
        hint="正在路线跟踪中"
        tone="emerald"
        icon="M9 20l-5-2V4l5 2 6-2 5 2v14l-5-2-6 2z"
      />
      <StatCard
        label="待认定任务"
        :value="overview?.status.ASSIGNED ?? '—'"
        hint="司机尚未扫码认定"
        tone="amber"
        icon="M12 9v4m0 4h.01M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"
      />
      <StatCard
        label="未处理报警"
        :value="overview?.pendingAlarms ?? '—'"
        hint="路线偏离等待核实"
        tone="red"
        icon="M15 17h5l-1.4-1.4A2 2 0 0 1 18 14.2V11a6 6 0 0 0-4-5.7V5a2 2 0 1 0-4 0v.3A6 6 0 0 0 6 11v3.2c0 .5-.2 1-.6 1.4L4 17h5m6 0v1a3 3 0 1 1-6 0v-1m6 0H9"
      />
    </div>

    <div class="grid gap-5 xl:grid-cols-3">
      <div class="card p-5 xl:col-span-2">
        <div class="flex items-center justify-between">
          <div>
            <h2 class="text-sm font-semibold text-slate-800">近 7 天任务量</h2>
            <p class="text-[11px] text-slate-400">柱状图：总任务 / 已完成</p>
          </div>
          <span class="text-xs text-slate-400">共 {{ totalTasks }} 个任务</span>
        </div>

        <div v-if="loading" class="mt-6 h-44 animate-pulse rounded-xl bg-slate-100" />
        <div v-else class="mt-6 flex items-end gap-3">
          <div
            v-for="item in overview?.trend ?? []"
            :key="item.day"
            class="flex flex-1 flex-col items-center gap-2"
          >
            <span class="text-[10px] font-medium text-slate-500">{{ item.total }}</span>
            <div class="flex w-full items-end justify-center gap-1" style="height: 120px">
              <div
                class="w-1/3 rounded-t-md bg-blue-200 transition-all"
                :style="{ height: `${barHeight(item.total)}px` }"
                :title="`总任务 ${item.total}`"
              />
              <div
                class="w-1/3 rounded-t-md bg-brand transition-all"
                :style="{ height: `${barHeight(item.completed)}px` }"
                :title="`已完成 ${item.completed}`"
              />
            </div>
            <span class="text-[10px] text-slate-400">{{ item.day.slice(5) }}</span>
          </div>
          <p
            v-if="!(overview?.trend ?? []).length"
            class="w-full text-center text-xs text-slate-400"
          >
            暂无数据
          </p>
        </div>
      </div>

      <div class="card p-5">
        <h2 class="text-sm font-semibold text-slate-800">任务状态分布</h2>
        <ul class="mt-4 space-y-2.5">
          <li
            v-for="item in statusCards"
            :key="item.key"
            class="flex items-center justify-between text-sm"
          >
            <StatusBadge :status="item.key as never" size="sm" />
            <span class="font-medium text-slate-700">{{ item.value }}</span>
          </li>
        </ul>
        <div class="mt-4 grid grid-cols-3 gap-2 border-t border-slate-100 pt-4 text-center">
          <div>
            <p class="text-lg font-semibold text-slate-800">{{ overview?.totals.buses ?? '-' }}</p>
            <p class="text-[11px] text-slate-400">校车</p>
          </div>
          <div>
            <p class="text-lg font-semibold text-slate-800">{{ overview?.totals.drivers ?? '-' }}</p>
            <p class="text-[11px] text-slate-400">司机</p>
          </div>
          <div>
            <p class="text-lg font-semibold text-slate-800">{{ overview?.totals.routes ?? '-' }}</p>
            <p class="text-[11px] text-slate-400">路线</p>
          </div>
        </div>
      </div>
    </div>

    <div class="grid gap-5 xl:grid-cols-2">
      <div class="card p-5">
        <div class="flex items-center justify-between">
          <h2 class="text-sm font-semibold text-slate-800">最近报警</h2>
          <RouterLink to="/alarms" class="text-xs text-brand hover:underline">查看全部</RouterLink>
        </div>
        <ul class="mt-3 divide-y divide-slate-100">
          <li
            v-for="alarm in overview?.recentAlarms ?? []"
            :key="alarm.id"
            class="flex items-start gap-3 py-3"
          >
            <span
              class="mt-1 h-2 w-2 shrink-0 rounded-full"
              :class="alarm.status === 'PENDING' ? 'bg-red-500' : 'bg-slate-300'"
            />
            <div class="min-w-0 flex-1">
              <p class="truncate text-sm text-slate-700">{{ alarm.message }}</p>
              <p class="mt-0.5 text-[11px] text-slate-400">
                {{ alarm.code }} · {{ alarm.plate_no }} · {{ alarm.driver_name }} ·
                {{ fullTime(alarm.created_at) }}
              </p>
            </div>
            <RouterLink :to="`/tasks/${alarm.task_id}`" class="btn-ghost btn-sm shrink-0">
              详情
            </RouterLink>
          </li>
          <li
            v-if="!(overview?.recentAlarms ?? []).length"
            class="py-6 text-center text-xs text-slate-400"
          >
            暂无报警记录
          </li>
        </ul>
      </div>

      <div class="card p-5">
        <div class="flex items-center justify-between">
          <h2 class="text-sm font-semibold text-slate-800">司机任务排行</h2>
          <span class="text-[11px] text-slate-400">按任务总数</span>
        </div>
        <ul class="mt-3 space-y-3">
          <li v-for="(driver, index) in overview?.topDrivers ?? []" :key="driver.name">
            <div class="flex items-center justify-between text-sm">
              <span class="flex items-center gap-2">
                <span
                  class="flex h-5 w-5 items-center justify-center rounded-md bg-slate-100 text-[11px] font-semibold text-slate-500"
                >
                  {{ index + 1 }}
                </span>
                {{ driver.name }}
              </span>
              <span class="text-xs text-slate-500">
                共 {{ driver.total }} 单 · 已完成 {{ driver.completed }}
              </span>
            </div>
            <div class="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
              <div
                class="h-full rounded-full bg-brand"
                :style="{ width: `${driver.total ? (driver.completed / driver.total) * 100 : 0}%` }"
              />
            </div>
          </li>
          <li
            v-if="!(overview?.topDrivers ?? []).length"
            class="py-6 text-center text-xs text-slate-400"
          >
            暂无任务数据
          </li>
        </ul>

        <div class="mt-5 grid grid-cols-3 gap-2">
          <RouterLink to="/tasks" class="btn-primary btn-sm">新建任务</RouterLink>
          <RouterLink to="/routes" class="btn-ghost btn-sm">维护路线</RouterLink>
          <RouterLink to="/buses" class="btn-ghost btn-sm">校车二维码</RouterLink>
        </div>
      </div>
    </div>
  </div>
</template>
