<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue';
import { routeApi } from '@/api';
import type { LngLat, RouteItem } from '@/api/types';
import MapView from '@/components/MapView.vue';
import ModalDialog from '@/components/ModalDialog.vue';
import { useToast } from '@/composables/useToast';
import { distanceText } from '@/utils/format';
import { polylineLength } from '@/utils/geo';

const toast = useToast();

const routes = ref<RouteItem[]>([]);
const total = ref(0);
const page = ref(1);
const size = 8;
const keyword = ref('');
const loading = ref(false);

const showEditor = ref(false);
const editingId = ref<number | null>(null);
const saving = ref(false);
const formError = ref('');
const form = reactive({
  name: '',
  startName: '',
  endName: '',
  remark: '',
  points: [] as LngLat[],
});

const showPreview = ref(false);
const previewRoute = ref<RouteItem | null>(null);

const editorMap = ref<InstanceType<typeof MapView> | null>(null);
const planning = ref(false);
const planMessage = ref('');

const totalPages = computed(() => Math.max(1, Math.ceil(total.value / size)));
const estimatedDistance = computed(() => polylineLength(form.points));
const pickMarkers = computed(() =>
  form.points.map((point, index) => ({
    lng: point[0],
    lat: point[1],
    title: index === 0 ? '起点' : index === form.points.length - 1 ? '终点' : `${index + 1}`,
    color: index === 0 ? '#10b981' : index === form.points.length - 1 ? '#ef4444' : '#2563eb',
  })),
);

async function load(): Promise<void> {
  loading.value = true;
  try {
    const result = await routeApi.list({ keyword: keyword.value || undefined, page: page.value, size });
    routes.value = result.list;
    total.value = result.total;
  } catch (error) {
    toast.error(error instanceof Error ? error.message : '加载失败');
  } finally {
    loading.value = false;
  }
}

function openCreate(): void {
  editingId.value = null;
  Object.assign(form, { name: '', startName: '', endName: '', remark: '', points: [] });
  formError.value = '';
  planMessage.value = '';
  showEditor.value = true;
}

function openEdit(item: RouteItem): void {
  editingId.value = item.id;
  Object.assign(form, {
    name: item.name,
    startName: item.start_name,
    endName: item.end_name,
    remark: item.remark ?? '',
    points: item.points.map((point) => [point[0], point[1]] as LngLat),
  });
  formError.value = '';
  planMessage.value = '';
  showEditor.value = true;
}

/** 复制一条已有路线，改个名字就能交，省得重新描点 */
function openCopy(item: RouteItem): void {
  editingId.value = null;
  Object.assign(form, {
    name: `${item.name} 副本`,
    startName: item.start_name,
    endName: item.end_name,
    remark: item.remark ?? '',
    points: item.points.map((point) => [point[0], point[1]] as LngLat),
  });
  formError.value = '';
  planMessage.value = `已复制「${item.name}」的 ${item.points.length} 个坐标点`;
  showEditor.value = true;
}

async function fillName(point: LngLat, target: 'start' | 'end'): Promise<void> {
  const name = await editorMap.value?.locate(point);
  if (!name) return;
  if (target === 'start' && !form.startName.trim()) form.startName = name;
  if (target === 'end' && !form.endName.trim()) form.endName = name;
}

function addPoint(point: LngLat): void {
  const isFirst = form.points.length === 0;
  form.points.push(point);
  planMessage.value = '';
  // 空着的名称用逆地理编码自动补上，已填的不覆盖
  if (isFirst && !form.startName.trim()) void fillName(point, 'start');
  else if (!isFirst && !form.endName.trim()) void fillName(point, 'end');
}

function undoPoint(): void {
  form.points.pop();
  planMessage.value = '';
}

function movePoint(index: number, delta: number): void {
  const next = index + delta;
  if (next < 0 || next >= form.points.length) return;
  const list = form.points;
  const [item] = list.splice(index, 1);
  list.splice(next, 0, item);
  planMessage.value = '';
}

function clearPoints(): void {
  form.points = [];
  planMessage.value = '';
}

/** 用高德驾车规划把已点出的锚点连成贴真实道路的完整轨迹 */
async function autoPlan(): Promise<void> {
  planMessage.value = '';
  if (form.points.length < 2) {
    planMessage.value = '先在地图上点起点和终点，再加途经点';
    return;
  }
  planning.value = true;
  try {
    const path = await editorMap.value?.planRoute(form.points);
    if (!path || path.length < 2) throw new Error('没能生成路线');
    form.points = path;
    planMessage.value = `已按真实道路生成 ${path.length} 个坐标点，里程 ${distanceText(polylineLength(path))}`;
  } catch (error) {
    planMessage.value = error instanceof Error ? error.message : '路线规划失败，请检查高德 Key 是否开通路线规划';
  } finally {
    planning.value = false;
  }
}

function submit(): Promise<void> {
  formError.value = '';
  if (!form.name.trim() || !form.startName.trim() || !form.endName.trim()) {
    formError.value = '路线名称、起点名称、终点名称都要填写';
    return Promise.resolve();
  }
  if (form.points.length < 2) {
    formError.value = '请在地图上至少点 2 个坐标点';
    return Promise.resolve();
  }
  saving.value = true;
  return (async () => {
    try {
      const payload = {
        name: form.name.trim(),
        startName: form.startName.trim(),
        endName: form.endName.trim(),
        remark: form.remark,
        points: form.points,
        distanceM: estimatedDistance.value,
        durationMin: Math.max(5, Math.round(estimatedDistance.value / 400)),
      };
      if (editingId.value) {
        await routeApi.update(editingId.value, payload);
        toast.success('路线已更新');
      } else {
        await routeApi.create(payload);
        toast.success('路线创建成功');
      }
      showEditor.value = false;
      await load();
    } catch (error) {
      formError.value = error instanceof Error ? error.message : '保存失败';
    } finally {
      saving.value = false;
    }
  })();
}

async function remove(item: RouteItem): Promise<void> {
  if (!window.confirm(`确认删除路线「${item.name}」？`)) return;
  try {
    await routeApi.remove(item.id);
    toast.success('路线已删除');
    await load();
  } catch (error) {
    toast.error(error instanceof Error ? error.message : '删除失败');
  }
}

function preview(item: RouteItem): void {
  previewRoute.value = item;
  showPreview.value = true;
}

function search(): void {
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
      <input v-model="keyword" class="input max-w-xs" placeholder="路线名称 / 起点 / 终点" @keyup.enter="search" />
      <button class="btn-ghost" @click="search">查询</button>
      <button class="btn-primary ml-auto" @click="openCreate">+ 新增路线</button>
    </div>

    <div class="grid gap-4 lg:grid-cols-2 2xl:grid-cols-3">
      <div v-for="item in routes" :key="item.id" class="card flex flex-col overflow-hidden">
        <MapView
          :route="item.points"
          :markers="[
            { lng: item.points[0]?.[0] ?? 0, lat: item.points[0]?.[1] ?? 0, title: item.start_name, color: '#10b981' },
            {
              lng: item.points[item.points.length - 1]?.[0] ?? 0,
              lat: item.points[item.points.length - 1]?.[1] ?? 0,
              title: item.end_name,
              color: '#ef4444',
            },
          ]"
          height="170px"
          class="rounded-none border-0 border-b border-slate-100"
        />
        <div class="flex flex-1 flex-col p-4">
          <h3 class="text-sm font-semibold text-slate-800">{{ item.name }}</h3>
          <p class="mt-1 text-xs text-slate-400">{{ item.start_name }} → {{ item.end_name }}</p>
          <div class="mt-3 flex gap-4 text-xs text-slate-500">
            <span>里程 {{ distanceText(item.distance_m) }}</span>
            <span>约 {{ item.duration_min }} 分钟</span>
            <span>{{ item.points.length }} 个点</span>
          </div>
          <div class="mt-4 flex gap-2 border-t border-slate-100 pt-3">
            <button class="btn-ghost btn-sm" @click="preview(item)">查看</button>
            <button class="btn-ghost btn-sm" @click="openEdit(item)">编辑</button>
            <button class="btn-ghost btn-sm" @click="openCopy(item)">复制</button>
            <button class="btn-danger btn-sm ml-auto" @click="remove(item)">删除</button>
          </div>
        </div>
      </div>

      <div v-if="!loading && routes.length === 0" class="card p-12 text-center text-sm text-slate-400 lg:col-span-2 2xl:col-span-3">
        暂无路线，点击右上角「新增路线」，在地图上依次点出途经点即可
      </div>
    </div>

    <div class="flex items-center justify-between text-xs text-slate-500">
      <span>共 {{ total }} 条 · 第 {{ page }} / {{ totalPages }} 页</span>
      <div class="flex gap-2">
        <button class="btn-ghost btn-sm" :disabled="page <= 1" @click="goPage(page - 1)">上一页</button>
        <button class="btn-ghost btn-sm" :disabled="page >= totalPages" @click="goPage(page + 1)">下一页</button>
      </div>
    </div>

    <ModalDialog
      :open="showEditor"
      :title="editingId ? '编辑路线' : '新增路线'"
      subtitle="在地图上点起点和终点（可加途经点），再点「按道路自动连线」生成贴路的完整轨迹"
      width="max-w-5xl"
      @close="showEditor = false"
    >
      <div class="grid gap-4 lg:grid-cols-[1fr_360px]">
        <div>
          <MapView
            ref="editorMap"
            :route="form.points"
            :markers="pickMarkers"
            height="420px"
            pickable
            @pick="addPoint"
          />
          <div class="mt-3 flex flex-wrap items-center gap-2 text-xs text-slate-500">
            <span class="rounded-lg bg-slate-50 px-2 py-1">已选 {{ form.points.length }} 个点</span>
            <span class="rounded-lg bg-slate-50 px-2 py-1">估算里程 {{ distanceText(estimatedDistance) }}</span>
            <button class="btn-primary btn-sm" :disabled="planning || form.points.length < 2" @click="autoPlan">
              {{ planning ? '规划中…' : '按道路自动连线' }}
            </button>
            <button class="btn-ghost btn-sm" :disabled="form.points.length === 0" @click="undoPoint">撤销上一个点</button>
            <button class="btn-ghost btn-sm" :disabled="form.points.length === 0" @click="clearPoints">清空</button>
          </div>
          <p v-if="planMessage" class="mt-2 rounded-lg bg-blue-50 px-3 py-2 text-xs text-blue-700">{{ planMessage }}</p>
          <p class="mt-2 text-[11px] leading-relaxed text-slate-400">
            用法：先点起点和终点（要绕行就再点几个途经点），再点「按道路自动连线」，系统用高德驾车规划把锚点连成贴真实道路的完整轨迹；起点/终点名称留空时会自动按坐标反查地名。
          </p>
        </div>

        <div class="space-y-3">
          <div>
            <label class="label">路线名称 *</label>
            <input v-model="form.name" class="input" placeholder="例如：旗山校区 → 福州南站" />
          </div>
          <div class="grid grid-cols-2 gap-2">
            <div>
              <label class="label">起点名称 *</label>
              <input v-model="form.startName" class="input" placeholder="起点" />
            </div>
            <div>
              <label class="label">终点名称 *</label>
              <input v-model="form.endName" class="input" placeholder="终点" />
            </div>
          </div>
          <div>
            <label class="label">备注</label>
            <textarea v-model="form.remark" rows="2" class="input" placeholder="选填，例如：经三环快速路" />
          </div>

          <div class="rounded-xl border border-slate-200 p-3">
            <p class="text-xs font-medium text-slate-500">坐标点（按顺序）</p>
            <ol class="mt-2 max-h-40 space-y-1 overflow-y-auto text-xs text-slate-500">
              <li v-for="(point, index) in form.points" :key="index" class="flex items-center justify-between gap-2 font-mono">
                <span class="truncate">{{ index + 1 }}. {{ point[0].toFixed(5) }}, {{ point[1].toFixed(5) }}</span>
                <span class="flex shrink-0 items-center gap-1.5">
                  <button class="text-slate-300 hover:text-slate-600 disabled:opacity-30" :disabled="index === 0" @click="movePoint(index, -1)">↑</button>
                  <button
                    class="text-slate-300 hover:text-slate-600 disabled:opacity-30"
                    :disabled="index === form.points.length - 1"
                    @click="movePoint(index, 1)"
                  >
                    ↓
                  </button>
                  <button class="text-red-400 hover:text-red-600" @click="form.points.splice(index, 1)">删</button>
                </span>
              </li>
              <li v-if="form.points.length === 0" class="text-slate-400">还没有选点</li>
            </ol>
          </div>

          <p v-if="formError" class="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-600">{{ formError }}</p>
        </div>
      </div>

      <template #footer>
        <button class="btn-ghost" @click="showEditor = false">取消</button>
        <button class="btn-primary" :disabled="saving" @click="submit">
          {{ saving ? '保存中…' : '保存路线' }}
        </button>
      </template>
    </ModalDialog>

    <ModalDialog
      :open="showPreview"
      :title="previewRoute?.name ?? '路线预览'"
      :subtitle="previewRoute ? `${previewRoute.start_name} → ${previewRoute.end_name}` : ''"
      width="max-w-4xl"
      @close="showPreview = false"
    >
      <MapView
        v-if="previewRoute"
        :route="previewRoute.points"
        :markers="[
          { lng: previewRoute.points[0]?.[0] ?? 0, lat: previewRoute.points[0]?.[1] ?? 0, title: previewRoute.start_name, color: '#10b981' },
          {
            lng: previewRoute.points[previewRoute.points.length - 1]?.[0] ?? 0,
            lat: previewRoute.points[previewRoute.points.length - 1]?.[1] ?? 0,
            title: previewRoute.end_name,
            color: '#ef4444',
          },
        ]"
        height="460px"
      />
      <p v-if="previewRoute" class="mt-2 text-xs text-slate-400">
        里程 {{ distanceText(previewRoute.distance_m) }} · 约 {{ previewRoute.duration_min }} 分钟 ·
        {{ previewRoute.points.length }} 个坐标点
      </p>
    </ModalDialog>
  </div>
</template>
