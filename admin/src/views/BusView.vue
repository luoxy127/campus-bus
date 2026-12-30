<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue';
import { busApi, type BusPayload } from '@/api';
import type { Bus, QrResult } from '@/api/types';
import ModalDialog from '@/components/ModalDialog.vue';
import { useToast } from '@/composables/useToast';
import { shortTime } from '@/utils/format';
import { busStatusMeta } from '@/utils/status';

const toast = useToast();

const buses = ref<Bus[]>([]);
const total = ref(0);
const page = ref(1);
const size = 10;
const keyword = ref('');
const loading = ref(false);

const showForm = ref(false);
const editingId = ref<number | null>(null);
const saving = ref(false);
const formError = ref('');
const form = reactive<BusPayload>({
  plateNo: '',
  model: '',
  capacity: 45,
  status: 'idle',
  remark: '',
});

const showQr = ref(false);
const qrLoading = ref(false);
const qrData = ref<QrResult | null>(null);

const totalPages = computed(() => Math.max(1, Math.ceil(total.value / size)));

async function load(): Promise<void> {
  loading.value = true;
  try {
    const result = await busApi.list({ keyword: keyword.value || undefined, page: page.value, size });
    buses.value = result.list;
    total.value = result.total;
  } catch (error) {
    toast.error(error instanceof Error ? error.message : '加载失败');
  } finally {
    loading.value = false;
  }
}

function openCreate(): void {
  editingId.value = null;
  Object.assign(form, { plateNo: '', model: '', capacity: 45, status: 'idle', remark: '' });
  formError.value = '';
  showForm.value = true;
}

function openEdit(bus: Bus): void {
  editingId.value = bus.id;
  Object.assign(form, {
    plateNo: bus.plate_no,
    model: bus.model ?? '',
    capacity: bus.capacity,
    status: bus.status,
    remark: bus.remark ?? '',
  });
  formError.value = '';
  showForm.value = true;
}

async function submit(): Promise<void> {
  formError.value = '';
  if (!form.plateNo.trim()) {
    formError.value = '请填写车牌号';
    return;
  }
  saving.value = true;
  try {
    if (editingId.value) {
      await busApi.update(editingId.value, form);
      toast.success('校车信息已更新');
    } else {
      await busApi.create(form);
      toast.success('校车创建成功');
    }
    showForm.value = false;
    await load();
  } catch (error) {
    formError.value = error instanceof Error ? error.message : '保存失败';
  } finally {
    saving.value = false;
  }
}

async function remove(bus: Bus): Promise<void> {
  if (!window.confirm(`确认删除校车 ${bus.plate_no}？`)) return;
  try {
    await busApi.remove(bus.id);
    toast.success('校车已删除');
    await load();
  } catch (error) {
    toast.error(error instanceof Error ? error.message : '删除失败');
  }
}

async function openQr(bus: Bus): Promise<void> {
  showQr.value = true;
  qrLoading.value = true;
  qrData.value = null;
  try {
    qrData.value = await busApi.qrcode(bus.id);
  } catch (error) {
    toast.error(error instanceof Error ? error.message : '二维码生成失败');
    showQr.value = false;
  } finally {
    qrLoading.value = false;
  }
}

function printQr(): void {
  if (!qrData.value) return;
  const win = window.open('', '_blank', 'width=480,height=640');
  if (!win) {
    toast.error('浏览器拦截了打印窗口');
    return;
  }
  win.document.write(`
    <html><head><title>${qrData.value.plateNo} 二维码</title>
    <style>body{font-family:system-ui;text-align:center;padding:32px}img{width:320px;height:320px}h2{margin:0 0 8px}p{color:#64748b;font-size:13px}</style>
    </head><body>
      <h2>${qrData.value.plateNo}</h2>
      <p>车辆编码 ${qrData.value.busCode}</p>
      <img src="${qrData.value.dataUrl}" />
      <p>司机扫码即可认定本车任务</p>
      <scr` + `ipt>window.onload=()=>window.print()</scr` + `ipt>
    </body></html>`);
  win.document.close();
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
      <input
        v-model="keyword"
        class="input max-w-xs"
        placeholder="车牌号 / 车型 / 车辆编码"
        @keyup.enter="search"
      />
      <button class="btn-ghost" @click="search">查询</button>
      <button class="btn-primary ml-auto" @click="openCreate">+ 新增校车</button>
    </div>

    <div class="card overflow-hidden">
      <div class="overflow-x-auto">
        <table class="table-base min-w-[900px]">
          <thead>
            <tr>
              <th>车牌号</th>
              <th>车型</th>
              <th>核载</th>
              <th>车辆编码（二维码内容）</th>
              <th>状态</th>
              <th>备注</th>
              <th>录入时间</th>
              <th class="text-right">操作</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="bus in buses" :key="bus.id">
              <td class="font-medium text-slate-800">{{ bus.plate_no }}</td>
              <td>{{ bus.model || '-' }}</td>
              <td>{{ bus.capacity }} 座</td>
              <td class="font-mono text-xs text-slate-500">{{ bus.bus_code }}</td>
              <td>
                <span
                  class="rounded-full border px-2 py-0.5 text-xs"
                  :class="busStatusMeta[bus.status]?.badge"
                >
                  {{ busStatusMeta[bus.status]?.label ?? bus.status }}
                </span>
              </td>
              <td class="max-w-[180px] truncate text-xs text-slate-400">{{ bus.remark || '-' }}</td>
              <td class="text-xs text-slate-400">{{ shortTime(bus.created_at) }}</td>
              <td>
                <div class="flex justify-end gap-1.5">
                  <button class="btn-ghost btn-sm" @click="openQr(bus)">二维码</button>
                  <button class="btn-ghost btn-sm" @click="openEdit(bus)">编辑</button>
                  <button class="btn-danger btn-sm" @click="remove(bus)">删除</button>
                </div>
              </td>
            </tr>
            <tr v-if="!loading && buses.length === 0">
              <td colspan="8" class="py-12 text-center text-sm text-slate-400">暂无校车，请先新增</td>
            </tr>
          </tbody>
        </table>
      </div>
      <div class="flex items-center justify-between border-t border-slate-100 px-5 py-3 text-xs text-slate-500">
        <span>共 {{ total }} 辆 · 第 {{ page }} / {{ totalPages }} 页</span>
        <div class="flex gap-2">
          <button class="btn-ghost btn-sm" :disabled="page <= 1" @click="goPage(page - 1)">上一页</button>
          <button class="btn-ghost btn-sm" :disabled="page >= totalPages" @click="goPage(page + 1)">下一页</button>
        </div>
      </div>
    </div>

    <ModalDialog
      :open="showForm"
      :title="editingId ? '编辑校车' : '新增校车'"
      subtitle="车辆编码由系统自动生成，用于生成司机扫码认定的二维码"
      @close="showForm = false"
    >
      <div class="space-y-4">
        <div>
          <label class="label">车牌号 *</label>
          <input v-model="form.plateNo" class="input" placeholder="例如：闽A12345" />
        </div>
        <div class="grid grid-cols-2 gap-3">
          <div>
            <label class="label">车型</label>
            <input v-model="form.model" class="input" placeholder="例如：宇通 ZK6879" />
          </div>
          <div>
            <label class="label">核载人数</label>
            <input v-model.number="form.capacity" type="number" min="1" class="input" />
          </div>
        </div>
        <div>
          <label class="label">状态</label>
          <select v-model="form.status" class="input">
            <option value="idle">空闲</option>
            <option value="busy">运行中</option>
            <option value="maintenance">维修中</option>
          </select>
        </div>
        <div>
          <label class="label">备注</label>
          <textarea v-model="form.remark" rows="2" class="input" placeholder="选填" />
        </div>
        <p v-if="formError" class="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-600">{{ formError }}</p>
      </div>
      <template #footer>
        <button class="btn-ghost" @click="showForm = false">取消</button>
        <button class="btn-primary" :disabled="saving" @click="submit">
          {{ saving ? '保存中…' : '保存' }}
        </button>
      </template>
    </ModalDialog>

    <ModalDialog :open="showQr" title="校车二维码" subtitle="打印后贴在车窗，司机扫码即可认定任务" @close="showQr = false">
      <div v-if="qrLoading" class="py-10 text-center text-sm text-slate-400">生成中…</div>
      <div v-else-if="qrData" class="flex flex-col items-center gap-3">
        <img :src="qrData.dataUrl" alt="校车二维码" class="h-56 w-56 rounded-xl border border-slate-200" />
        <p class="text-sm font-medium text-slate-700">{{ qrData.plateNo }}</p>
        <p class="font-mono text-xs text-slate-400">{{ qrData.content }}</p>
      </div>
      <template #footer>
        <button class="btn-ghost" @click="showQr = false">关闭</button>
        <button class="btn-primary" @click="printQr">打印二维码</button>
      </template>
    </ModalDialog>
  </div>
</template>
