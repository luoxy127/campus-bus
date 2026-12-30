<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue';
import { RouterLink } from 'vue-router';
import { busApi, driverApi, routeApi, taskApi } from '@/api';
import type { Bus, Driver, RouteItem, TaskItem } from '@/api/types';
import ModalDialog from '@/components/ModalDialog.vue';
import StatusBadge from '@/components/StatusBadge.vue';
import { useToast } from '@/composables/useToast';
import { dayOffsetInput, durationText, shortTime, toApiTime } from '@/utils/format';
import { statusOrder, statusMeta } from '@/utils/status';

const toast = useToast();

const tasks = ref<TaskItem[]>([]);
const total = ref(0);
const page = ref(1);
const size = 10;
const loading = ref(false);
const errorMsg = ref('');

const filters = reactive({
  status: '',
  keyword: '',
  dateFrom: '',
  dateTo: '',
  driverId: '',
});

const statusTabs = [{ value: '', label: '全部' }, ...statusOrder.map((s) => ({ value: s, label: statusMeta[s].label }))];

const buses = ref<Bus[]>([]);
const drivers = ref<Driver[]>([]);
const routes = ref<RouteItem[]>([]);

const showForm = ref(false);
const editingId = ref<number | null>(null);
const saving = ref(false);
const formError = ref('');
const form = reactive({
  busId: '',
  driverId: '',
  routeId: '',
  startTime: dayOffsetInput(1, 7, 30),
  endTime: dayOffsetInput(1, 8, 20),
  remark: '',
});

const totalPages = computed(() => Math.max(1, Math.ceil(total.value / size)));

const selectedRoute = computed(() => routes.value.find((r) => String(r.id) === String(form.routeId)));

async function load(): Promise<void> {
  loading.value = true;
  errorMsg.value = '';
  try {
    const result = await taskApi.list({
      status: filters.status || undefined,
      keyword: filters.keyword || undefined,
      dateFrom: filters.dateFrom || undefined,
      dateTo: filters.dateTo || undefined,
      driverId: filters.driverId ? Number(filters.driverId) : undefined,
      page: page.value,
      size,
    });
    tasks.value = result.list;
    total.value = result.total;
  } catch (error) {
    errorMsg.value = error instanceof Error ? error.message : '加载失败';
  } finally {
    loading.value = false;
  }
}

async function loadOptions(): Promise<void> {
  try {
    const [busList, driverList, routeList] = await Promise.all([
      busApi.options(),
      driverApi.options(),
      routeApi.list({ page: 1, size: 100 }),
    ]);
    buses.value = busList;
    drivers.value = driverList;
    routes.value = routeList.list;
  } catch {
    /* 选项加载失败不阻塞列表 */
  }
}

function resetForm(): void {
  editingId.value = null;
  form.busId = buses.value.length ? String(buses.value[0].id) : '';
  form.driverId = '';
  form.routeId = routes.value.length ? String(routes.value[0].id) : '';
  form.startTime = dayOffsetInput(1, 7, 30);
  form.endTime = dayOffsetInput(1, 8, 20);
  form.remark = '';
  formError.value = '';
}

function openCreate(): void {
  resetForm();
  showForm.value = true;
}

function openEdit(task: TaskItem): void {
  editingId.value = task.id;
  form.busId = String(task.bus_id);
  form.driverId = String(task.driver_id);
  form.routeId = String(task.route_id);
  form.startTime = task.start_time.slice(0, 16).replace(' ', 'T');
  form.endTime = task.end_time.slice(0, 16).replace(' ', 'T');
  form.remark = task.remark ?? '';
  formError.value = '';
  showForm.value = true;
}

async function submit(): Promise<void> {
  formError.value = '';
  if (!form.busId || !form.driverId || !form.routeId) {
    formError.value = '请选择校车、司机和路线';
    return;
  }
  if (!form.startTime || !form.endTime) {
    formError.value = '请选择开始和结束时间';
    return;
  }
  saving.value = true;
  try {
    const payload = {
      busId: Number(form.busId),
      driverId: Number(form.driverId),
      routeId: Number(form.routeId),
      startTime: toApiTime(form.startTime),
      endTime: toApiTime(form.endTime),
      remark: form.remark,
    };
    if (editingId.value) {
      await taskApi.update(editingId.value, payload);
      toast.success('任务已更新');
    } else {
      await taskApi.create(payload);
      toast.success('任务创建成功');
    }
    showForm.value = false;
    await load();
  } catch (error) {
    formError.value = error instanceof Error ? error.message : '保存失败';
  } finally {
    saving.value = false;
  }
}

async function cancelTask(task: TaskItem): Promise<void> {
  if (!window.confirm(`确认取消任务 ${task.code}？`)) return;
  try {
    await taskApi.cancel(task.id);
    toast.success('任务已取消');
    await load();
  } catch (error) {
    toast.error(error instanceof Error ? error.message : '取消失败');
  }
}

function search(): void {
  page.value = 1;
  load();
}

function switchStatus(value: string): void {
  filters.status = value;
  page.value = 1;
  load();
}

function goPage(next: number): void {
  if (next < 1 || next > totalPages.value) return;
  page.value = next;
  load();
}

onMounted(async () => {
  await loadOptions();
  await load();
});
</script>

<template>
  <div class="space-y-4">
    <div class="card px-5 py-3">
      <div class="flex flex-wrap items-center gap-2">
        <button
          v-for="tab in statusTabs"
          :key="tab.value"
          class="rounded-lg px-3 py-1.5 text-xs font-medium transition"
          :class="filters.status === tab.value ? 'bg-brand text-white' : 'bg-slate-100 text-slate-500 hover:bg-slate-200'"
          @click="switchStatus(tab.value)"
        >
          {{ tab.label }}
        </button>
        <div class="ml-auto">
          <button class="btn-primary" @click="openCreate">+ 新建接送任务</button>
        </div>
      </div>

      <div class="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
        <input v-model="filters.keyword" class="input" placeholder="任务编号 / 车牌 / 司机 / 路线" @keyup.enter="search" />
        <select v-model="filters.driverId" class="input">
          <option value="">全部司机</option>
          <option v-for="driver in drivers" :key="driver.id" :value="String(driver.id)">
            {{ driver.name }}（{{ driver.phone }}）
          </option>
        </select>
        <input v-model="filters.dateFrom" type="date" class="input" />
        <input v-model="filters.dateTo" type="date" class="input" />
        <button class="btn-ghost" @click="search">查询</button>
      </div>
    </div>

    <div v-if="errorMsg" class="card p-4 text-sm text-red-600">{{ errorMsg }}</div>

    <div class="card overflow-hidden">
      <div class="overflow-x-auto">
        <table class="table-base min-w-[980px]">
          <thead>
            <tr>
              <th>任务编号</th>
              <th>计划时间</th>
              <th>校车</th>
              <th>司机</th>
              <th>路线</th>
              <th>状态</th>
              <th>报警</th>
              <th class="text-right">操作</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="task in tasks" :key="task.id">
              <td>
                <RouterLink :to="`/tasks/${task.id}`" class="font-medium text-brand hover:underline">
                  {{ task.code }}
                </RouterLink>
                <p class="text-[11px] text-slate-400">{{ durationText(task.start_time, task.end_time) }}</p>
              </td>
              <td class="whitespace-nowrap">
                {{ shortTime(task.start_time) }}
                <span class="text-slate-300">→</span>
                {{ shortTime(task.end_time).slice(6) }}
              </td>
              <td>
                {{ task.plate_no }}
                <p class="text-[11px] text-slate-400">{{ task.bus_model }}</p>
              </td>
              <td>
                {{ task.driver_name }}
                <p class="text-[11px] text-slate-400">{{ task.driver_phone }}</p>
              </td>
              <td class="max-w-[220px] truncate" :title="task.route_name">{{ task.route_name }}</td>
              <td><StatusBadge :status="task.status" /></td>
              <td>
                <span
                  v-if="task.pending_alarms > 0"
                  class="rounded-full bg-red-50 px-2 py-0.5 text-xs font-medium text-red-600"
                >
                  {{ task.pending_alarms }} 条
                </span>
                <span v-else class="text-xs text-slate-300">—</span>
              </td>
              <td>
                <div class="flex justify-end gap-1.5">
                  <RouterLink :to="`/tasks/${task.id}`" class="btn-ghost btn-sm">详情</RouterLink>
                  <button
                    v-if="['ASSIGNED', 'CONFIRMED'].includes(task.status)"
                    class="btn-ghost btn-sm"
                    @click="openEdit(task)"
                  >
                    改派
                  </button>
                  <button
                    v-if="!['COMPLETED', 'CANCELLED'].includes(task.status)"
                    class="btn-danger btn-sm"
                    @click="cancelTask(task)"
                  >
                    取消
                  </button>
                </div>
              </td>
            </tr>
            <tr v-if="!loading && tasks.length === 0">
              <td colspan="8" class="py-12 text-center text-sm text-slate-400">没有符合条件的任务</td>
            </tr>
          </tbody>
        </table>
      </div>

      <div class="flex items-center justify-between border-t border-slate-100 px-5 py-3 text-xs text-slate-500">
        <span>共 {{ total }} 条 · 第 {{ page }} / {{ totalPages }} 页</span>
        <div class="flex gap-2">
          <button class="btn-ghost btn-sm" :disabled="page <= 1" @click="goPage(page - 1)">上一页</button>
          <button class="btn-ghost btn-sm" :disabled="page >= totalPages" @click="goPage(page + 1)">下一页</button>
        </div>
      </div>
    </div>

    <ModalDialog
      :open="showForm"
      :title="editingId ? '调整任务派单' : '新建接送任务'"
      subtitle="任务 = 校车 + 司机 + 路线 + 起止时间；创建后司机端即可看到并扫码认定"
      width="max-w-2xl"
      @close="showForm = false"
    >
      <div class="grid gap-4 sm:grid-cols-2">
        <div>
          <label class="label">校车</label>
          <select v-model="form.busId" class="input">
            <option value="" disabled>请选择校车</option>
            <option v-for="bus in buses" :key="bus.id" :value="String(bus.id)">
              {{ bus.plate_no }}（{{ bus.model }} · {{ bus.capacity }} 座）
            </option>
          </select>
        </div>
        <div>
          <label class="label">司机</label>
          <select v-model="form.driverId" class="input">
            <option value="" disabled>请选择司机</option>
            <option v-for="driver in drivers" :key="driver.id" :value="String(driver.id)">
              {{ driver.name }}（{{ driver.phone }}）
            </option>
          </select>
        </div>
        <div class="sm:col-span-2">
          <label class="label">运行路线</label>
          <select v-model="form.routeId" class="input">
            <option value="" disabled>请选择路线</option>
            <option v-for="route in routes" :key="route.id" :value="String(route.id)">
              {{ route.name }}（{{ (route.distance_m / 1000).toFixed(1) }} km · 约 {{ route.duration_min }} 分钟）
            </option>
          </select>
        </div>
        <div>
          <label class="label">开始时间</label>
          <input v-model="form.startTime" type="datetime-local" class="input" />
        </div>
        <div>
          <label class="label">结束时间</label>
          <input v-model="form.endTime" type="datetime-local" class="input" />
        </div>
        <div class="sm:col-span-2">
          <label class="label">备注</label>
          <textarea v-model="form.remark" rows="2" class="input" placeholder="例如：早班送站，学生 32 人" />
        </div>
        <p
          v-if="selectedRoute"
          class="sm:col-span-2 rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-500"
        >
          路线：{{ selectedRoute.start_name }} → {{ selectedRoute.end_name }}，共
          {{ selectedRoute.points.length }} 个坐标点，偏离阈值 150 米
        </p>
        <p v-if="formError" class="sm:col-span-2 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-600">
          {{ formError }}
        </p>
      </div>

      <template #footer>
        <button class="btn-ghost" @click="showForm = false">取消</button>
        <button class="btn-primary" :disabled="saving" @click="submit">
          {{ saving ? '保存中…' : editingId ? '保存修改' : '创建任务' }}
        </button>
      </template>
    </ModalDialog>
  </div>
</template>
