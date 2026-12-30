<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue';
import { driverApi, type DriverPayload } from '@/api';
import type { Driver } from '@/api/types';
import ModalDialog from '@/components/ModalDialog.vue';
import { useToast } from '@/composables/useToast';
import { shortTime } from '@/utils/format';
import { driverStatusMeta } from '@/utils/status';

const toast = useToast();

const drivers = ref<Driver[]>([]);
const total = ref(0);
const page = ref(1);
const size = 10;
const keyword = ref('');
const loading = ref(false);

const showForm = ref(false);
const editingId = ref<number | null>(null);
const saving = ref(false);
const formError = ref('');
const form = reactive<DriverPayload>({
  name: '',
  phone: '',
  license_no: '',
  status: 'available',
  remark: '',
  username: '',
  password: '123456',
});

const showReset = ref(false);
const resetTarget = ref<Driver | null>(null);
const resetPassword = ref('123456');
const resetting = ref(false);

const totalPages = computed(() => Math.max(1, Math.ceil(total.value / size)));

async function load(): Promise<void> {
  loading.value = true;
  try {
    const result = await driverApi.list({ keyword: keyword.value || undefined, page: page.value, size });
    drivers.value = result.list;
    total.value = result.total;
  } catch (error) {
    toast.error(error instanceof Error ? error.message : '加载失败');
  } finally {
    loading.value = false;
  }
}

function openCreate(): void {
  editingId.value = null;
  Object.assign(form, {
    name: '',
    phone: '',
    license_no: '',
    status: 'available',
    remark: '',
    username: '',
    password: '123456',
  });
  formError.value = '';
  showForm.value = true;
}

function openEdit(driver: Driver): void {
  editingId.value = driver.id;
  Object.assign(form, {
    name: driver.name,
    phone: driver.phone,
    license_no: driver.license_no ?? '',
    status: driver.status,
    remark: driver.remark ?? '',
    username: '',
    password: '',
  });
  formError.value = '';
  showForm.value = true;
}

async function submit(): Promise<void> {
  formError.value = '';
  if (!form.name.trim() || !form.phone.trim()) {
    formError.value = '姓名和手机号必填';
    return;
  }
  saving.value = true;
  try {
    if (editingId.value) {
      const { username, password, ...rest } = form;
      void username;
      void password;
      await driverApi.update(editingId.value, rest);
      toast.success('司机信息已更新');
    } else {
      const created = await driverApi.create({ ...form, username: form.username || form.phone });
      toast.success(`司机创建成功，登录账号 ${created.account} / ${created.initialPassword}`);
    }
    showForm.value = false;
    await load();
  } catch (error) {
    formError.value = error instanceof Error ? error.message : '保存失败';
  } finally {
    saving.value = false;
  }
}

function openReset(driver: Driver): void {
  resetTarget.value = driver;
  resetPassword.value = '123456';
  showReset.value = true;
}

async function submitReset(): Promise<void> {
  if (!resetTarget.value) return;
  resetting.value = true;
  try {
    const result = await driverApi.resetPassword(resetTarget.value.id, resetPassword.value);
    toast.success(`账号 ${result.username} 密码已重置为 ${result.password}`);
    showReset.value = false;
  } catch (error) {
    toast.error(error instanceof Error ? error.message : '重置失败');
  } finally {
    resetting.value = false;
  }
}

async function remove(driver: Driver): Promise<void> {
  if (!window.confirm(`确认删除司机 ${driver.name} 及其登录账号？`)) return;
  try {
    await driverApi.remove(driver.id);
    toast.success('司机已删除');
    await load();
  } catch (error) {
    toast.error(error instanceof Error ? error.message : '删除失败');
  }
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
      <input v-model="keyword" class="input max-w-xs" placeholder="姓名 / 手机号 / 驾照号" @keyup.enter="search" />
      <button class="btn-ghost" @click="search">查询</button>
      <button class="btn-primary ml-auto" @click="openCreate">+ 新增司机</button>
    </div>

    <div class="card overflow-hidden">
      <div class="overflow-x-auto">
        <table class="table-base min-w-[920px]">
          <thead>
            <tr>
              <th>姓名</th>
              <th>手机号</th>
              <th>驾照号</th>
              <th>登录账号</th>
              <th>状态</th>
              <th>备注</th>
              <th>录入时间</th>
              <th class="text-right">操作</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="driver in drivers" :key="driver.id">
              <td class="font-medium text-slate-800">{{ driver.name }}</td>
              <td>{{ driver.phone }}</td>
              <td class="font-mono text-xs text-slate-500">{{ driver.license_no || '-' }}</td>
              <td class="font-mono text-xs text-slate-500">{{ driver.account || '未开通' }}</td>
              <td>
                <span class="rounded-full border px-2 py-0.5 text-xs" :class="driverStatusMeta[driver.status]?.badge">
                  {{ driverStatusMeta[driver.status]?.label ?? driver.status }}
                </span>
              </td>
              <td class="max-w-[160px] truncate text-xs text-slate-400">{{ driver.remark || '-' }}</td>
              <td class="text-xs text-slate-400">{{ shortTime(driver.created_at) }}</td>
              <td>
                <div class="flex justify-end gap-1.5">
                  <button class="btn-ghost btn-sm" @click="openEdit(driver)">编辑</button>
                  <button class="btn-ghost btn-sm" @click="openReset(driver)">重置密码</button>
                  <button class="btn-danger btn-sm" @click="remove(driver)">删除</button>
                </div>
              </td>
            </tr>
            <tr v-if="!loading && drivers.length === 0">
              <td colspan="8" class="py-12 text-center text-sm text-slate-400">暂无司机，请先新增</td>
            </tr>
          </tbody>
        </table>
      </div>
      <div class="flex items-center justify-between border-t border-slate-100 px-5 py-3 text-xs text-slate-500">
        <span>共 {{ total }} 人 · 第 {{ page }} / {{ totalPages }} 页</span>
        <div class="flex gap-2">
          <button class="btn-ghost btn-sm" :disabled="page <= 1" @click="goPage(page - 1)">上一页</button>
          <button class="btn-ghost btn-sm" :disabled="page >= totalPages" @click="goPage(page + 1)">下一页</button>
        </div>
      </div>
    </div>

    <ModalDialog
      :open="showForm"
      :title="editingId ? '编辑司机' : '新增司机'"
      :subtitle="editingId ? '修改基本信息与派单状态' : '新增司机时会自动开通司机端登录账号'"
      @close="showForm = false"
    >
      <div class="space-y-4">
        <div class="grid grid-cols-2 gap-3">
          <div>
            <label class="label">姓名 *</label>
            <input v-model="form.name" class="input" placeholder="司机姓名" />
          </div>
          <div>
            <label class="label">手机号 *</label>
            <input v-model="form.phone" class="input" placeholder="11 位手机号" />
          </div>
        </div>
        <div>
          <label class="label">驾照号</label>
          <input v-model="form.license_no" class="input" placeholder="选填" />
        </div>
        <div>
          <label class="label">派单状态</label>
          <select v-model="form.status" class="input">
            <option value="available">可派单</option>
            <option value="busy">执行中</option>
            <option value="off">休假</option>
          </select>
        </div>
        <template v-if="!editingId">
          <div class="grid grid-cols-2 gap-3 rounded-xl bg-slate-50 p-3">
            <div>
              <label class="label">登录账号</label>
              <input v-model="form.username" class="input" placeholder="默认使用手机号" />
            </div>
            <div>
              <label class="label">初始密码</label>
              <input v-model="form.password" class="input" />
            </div>
          </div>
        </template>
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

    <ModalDialog :open="showReset" title="重置司机登录密码" :subtitle="resetTarget?.name" @close="showReset = false">
      <label class="label">新密码（至少 6 位）</label>
      <input v-model="resetPassword" class="input" />
      <template #footer>
        <button class="btn-ghost" @click="showReset = false">取消</button>
        <button class="btn-primary" :disabled="resetting" @click="submitReset">
          {{ resetting ? '提交中…' : '确认重置' }}
        </button>
      </template>
    </ModalDialog>
  </div>
</template>
