<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { RouterLink, useRoute, useRouter } from 'vue-router';
import { alarmApi, taskApi } from '@/api';
import type { TaskDetail } from '@/api/types';
import MapView from '@/components/MapView.vue';
import StatusBadge from '@/components/StatusBadge.vue';
import { useToast } from '@/composables/useToast';
import { distanceText, durationText, fullTime } from '@/utils/format';
import { eventMeta, statusMeta, statusOrder } from '@/utils/status';

const route = useRoute();
const router = useRouter();
const toast = useToast();

const detail = ref<TaskDetail | null>(null);
const loading = ref(true);
const errorMsg = ref('');

const taskId = computed(() => Number(route.params.id));

const trackData = computed(() =>
  (detail.value?.track ?? []).map((point) => ({
    lng: point.lng,
    lat: point.lat,
    off: point.is_off_route === 1,
  })),
);

const mapMarkers = computed(() => {
  const data = detail.value;
  if (!data || data.route.points.length < 2) return [];
  const first = data.route.points[0];
  const last = data.route.points[data.route.points.length - 1];
  const markers = [
    { lng: first[0], lat: first[1], title: data.route.start_name, color: '#10b981' },
    { lng: last[0], lat: last[1], title: data.route.end_name, color: '#64748b' },
  ];
  data.alarms
    .filter((alarm) => alarm.lng != null && alarm.lat != null)
    .slice(0, 5)
    .forEach((alarm) => {
      markers.push({
        lng: alarm.lng as number,
        lat: alarm.lat as number,
        title: '偏离点',
        color: '#ef4444',
      });
    });
  return markers;
});

const steps = computed(() =>
  statusOrder
    .filter((status) => status !== 'CANCELLED')
    .map((status) => ({
      status,
      label: statusMeta[status].label,
      done: detail.value ? statusMeta[detail.value.status].step >= statusMeta[status].step && detail.value.status !== 'CANCELLED' : false,
      active: detail.value?.status === status,
    })),
);

const offRouteCount = computed(
  () => (detail.value?.track ?? []).filter((point) => point.is_off_route === 1).length,
);

const pendingAlarms = computed(() => (detail.value?.alarms ?? []).filter((a) => a.status === 'PENDING'));

async function load(): Promise<void> {
  loading.value = true;
  errorMsg.value = '';
  try {
    detail.value = await taskApi.detail(taskId.value);
  } catch (error) {
    errorMsg.value = error instanceof Error ? error.message : '加载失败';
  } finally {
    loading.value = false;
  }
}

async function handleAlarm(id: number): Promise<void> {
  try {
    await alarmApi.handle(id);
    toast.success('报警已标记为已处理');
    await load();
  } catch (error) {
    toast.error(error instanceof Error ? error.message : '操作失败');
  }
}

async function cancelTask(): Promise<void> {
  if (!detail.value) return;
  if (!window.confirm(`确认取消任务 ${detail.value.code}？`)) return;
  try {
    await taskApi.cancel(detail.value.id);
    toast.success('任务已取消');
    await load();
  } catch (error) {
    toast.error(error instanceof Error ? error.message : '取消失败');
  }
}

onMounted(load);
</script>

<template>
  <div class="space-y-4">
    <div class="flex items-center gap-2 text-xs text-slate-400">
      <RouterLink to="/tasks" class="hover:text-brand">接送任务</RouterLink>
      <span>/</span>
      <span class="text-slate-600">{{ detail?.code ?? '任务详情' }}</span>
    </div>

    <div v-if="errorMsg" class="card p-6 text-center text-sm text-red-600">
      {{ errorMsg }}
      <button class="btn-ghost btn-sm ml-2" @click="router.back()">返回</button>
    </div>

    <template v-else-if="detail">
      <div class="card flex flex-wrap items-center justify-between gap-3 px-5 py-4">
        <div>
          <div class="flex items-center gap-3">
            <h2 class="text-lg font-semibold text-slate-800">{{ detail.code }}</h2>
            <StatusBadge :status="detail.status" />
          </div>
          <p class="mt-1 text-xs text-slate-400">
            {{ fullTime(detail.start_time) }} → {{ fullTime(detail.end_time) }} ·
            {{ durationText(detail.start_time, detail.end_time) }}
          </p>
        </div>
        <div class="flex gap-2">
          <button class="btn-ghost" @click="load">刷新</button>
          <button
            v-if="!['COMPLETED', 'CANCELLED'].includes(detail.status)"
            class="btn-danger"
            @click="cancelTask"
          >
            取消任务
          </button>
        </div>
      </div>

      <div class="card px-5 py-4">
        <div class="flex items-center justify-between">
          <div
            v-for="(step, index) in steps"
            :key="step.status"
            class="flex flex-1 items-center"
          >
            <div class="flex flex-col items-center gap-1.5">
              <span
                class="flex h-8 w-8 items-center justify-center rounded-full text-xs font-semibold transition"
                :class="
                  step.active
                    ? 'bg-brand text-white ring-4 ring-blue-100'
                    : step.done
                      ? 'bg-blue-100 text-brand'
                      : 'bg-slate-100 text-slate-400'
                "
              >
                {{ index + 1 }}
              </span>
              <span class="text-[11px]" :class="step.active ? 'font-semibold text-brand' : 'text-slate-400'">
                {{ step.label }}
              </span>
            </div>
            <div
              v-if="index < steps.length - 1"
              class="mx-2 h-0.5 flex-1 rounded"
              :class="step.done ? 'bg-blue-200' : 'bg-slate-100'"
            />
          </div>
        </div>
      </div>

      <div class="grid gap-4 xl:grid-cols-3">
        <div class="space-y-4 xl:col-span-2">
          <div class="card p-5">
            <div class="flex items-center justify-between">
              <h3 class="text-sm font-semibold text-slate-800">路线跟踪</h3>
              <p class="text-[11px] text-slate-400">
                轨迹点 {{ detail.track.length }} 个 · 偏离 {{ offRouteCount }} 个 · 报警
                {{ detail.alarms.length }} 次
              </p>
            </div>
            <div class="mt-3">
              <MapView
                :route="detail.route.points"
                :track="trackData"
                :markers="mapMarkers"
                height="420px"
              />
            </div>
            <p v-if="detail.latestPoint" class="mt-2 text-[11px] text-slate-400">
              最新定位：{{ fullTime(detail.latestPoint.reported_at) }} ·
              距路线 {{ distanceText(detail.latestPoint.distance_to_route) }} ·
              速度 {{ detail.latestPoint.speed ?? '-' }} km/h
            </p>
          </div>

          <div class="card p-5">
            <div class="flex items-center justify-between">
              <h3 class="text-sm font-semibold text-slate-800">偏离报警</h3>
              <span class="text-[11px] text-slate-400">未处理 {{ pendingAlarms.length }} 条</span>
            </div>
            <ul class="mt-3 divide-y divide-slate-100">
              <li v-for="alarm in detail.alarms" :key="alarm.id" class="flex items-start gap-3 py-3">
                <span
                  class="mt-1.5 h-2 w-2 shrink-0 rounded-full"
                  :class="alarm.status === 'PENDING' ? 'bg-red-500' : 'bg-slate-300'"
                />
                <div class="min-w-0 flex-1">
                  <p class="text-sm text-slate-700">{{ alarm.message }}</p>
                  <p class="mt-0.5 text-[11px] text-slate-400">
                    {{ fullTime(alarm.created_at) }} · 偏离 {{ distanceText(alarm.distance) }}
                    <span v-if="alarm.handled_at"> · 处理于 {{ fullTime(alarm.handled_at) }}</span>
                  </p>
                </div>
                <button
                  v-if="alarm.status === 'PENDING'"
                  class="btn-ghost btn-sm shrink-0"
                  @click="handleAlarm(alarm.id)"
                >
                  标记已处理
                </button>
                <span v-else class="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] text-slate-500">
                  已处理
                </span>
              </li>
              <li v-if="detail.alarms.length === 0" class="py-6 text-center text-xs text-slate-400">
                本次任务未发生路线偏离
              </li>
            </ul>
          </div>
        </div>

        <div class="space-y-4">
          <div class="card p-5">
            <h3 class="text-sm font-semibold text-slate-800">任务信息</h3>
            <dl class="mt-3 space-y-2.5 text-sm">
              <div class="flex justify-between gap-3">
                <dt class="text-slate-400">校车</dt>
                <dd class="text-right text-slate-700">
                  {{ detail.bus.plate_no }}
                  <p class="text-[11px] text-slate-400">{{ detail.bus.model }} · {{ detail.bus.capacity }} 座</p>
                </dd>
              </div>
              <div class="flex justify-between gap-3">
                <dt class="text-slate-400">车辆编码</dt>
                <dd class="font-mono text-xs text-slate-600">{{ detail.bus.bus_code }}</dd>
              </div>
              <div class="flex justify-between gap-3">
                <dt class="text-slate-400">司机</dt>
                <dd class="text-right text-slate-700">
                  {{ detail.driver.name }}
                  <p class="text-[11px] text-slate-400">{{ detail.driver.phone }}</p>
                </dd>
              </div>
              <div class="flex justify-between gap-3">
                <dt class="text-slate-400">路线</dt>
                <dd class="max-w-[65%] text-right text-slate-700">{{ detail.route.name }}</dd>
              </div>
              <div class="flex justify-between gap-3">
                <dt class="text-slate-400">里程 / 时长</dt>
                <dd class="text-slate-700">
                  {{ distanceText(detail.route.distance_m) }} / 约 {{ detail.route.duration_min }} 分钟
                </dd>
              </div>
              <div class="flex justify-between gap-3">
                <dt class="text-slate-400">扫码认定</dt>
                <dd class="text-slate-700">{{ fullTime(detail.confirmed_at) }}</dd>
              </div>
              <div class="flex justify-between gap-3">
                <dt class="text-slate-400">实际出发</dt>
                <dd class="text-slate-700">{{ fullTime(detail.actual_start_time) }}</dd>
              </div>
              <div class="flex justify-between gap-3">
                <dt class="text-slate-400">实际结束</dt>
                <dd class="text-slate-700">{{ fullTime(detail.actual_end_time) }}</dd>
              </div>
              <div v-if="detail.remark" class="border-t border-slate-100 pt-2.5">
                <dt class="text-slate-400">备注</dt>
                <dd class="mt-1 text-slate-600">{{ detail.remark }}</dd>
              </div>
            </dl>
          </div>

          <div class="card p-5">
            <h3 class="text-sm font-semibold text-slate-800">司机手写签名</h3>
            <div v-if="detail.signature" class="mt-3">
              <img
                :src="detail.signature.url"
                alt="司机签名"
                class="h-28 w-full rounded-lg border border-slate-200 bg-slate-50 object-contain"
              />
              <p class="mt-2 text-[11px] text-slate-400">签署时间：{{ fullTime(detail.signature.created_at) }}</p>
            </div>
            <p v-else class="mt-3 rounded-lg bg-slate-50 px-3 py-6 text-center text-xs text-slate-400">
              任务尚未签名完成
            </p>
          </div>

          <div class="card p-5">
            <h3 class="text-sm font-semibold text-slate-800">操作记录</h3>
            <ol class="mt-3 space-y-3">
              <li v-for="event in detail.events" :key="event.id" class="flex gap-2.5">
                <span
                  class="mt-1 flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-bold text-white"
                  :class="(eventMeta[event.type]?.color ?? 'bg-slate-300')"
                >
                  {{ eventMeta[event.type]?.icon ?? '·' }}
                </span>
                <div class="min-w-0">
                  <p class="text-xs text-slate-600">{{ event.message }}</p>
                  <p class="text-[11px] text-slate-400">{{ fullTime(event.created_at) }}</p>
                </div>
              </li>
            </ol>
          </div>
        </div>
      </div>
    </template>

    <div v-else-if="loading" class="card p-10 text-center text-sm text-slate-400">加载中…</div>
  </div>
</template>
