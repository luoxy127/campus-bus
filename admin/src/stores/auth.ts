import { defineStore } from 'pinia';
import { computed, ref } from 'vue';
import { authApi } from '@/api';
import { tokenStorage, userStorage } from '@/api/http';
import type { AuthUser } from '@/api/types';

export const useAuthStore = defineStore('auth', () => {
  const token = ref(tokenStorage.get());
  const user = ref<AuthUser | null>(userStorage.get<AuthUser>());

  const isLoggedIn = computed(() => Boolean(token.value));
  const isAdmin = computed(() => user.value?.role === 'admin');
  const displayName = computed(() => user.value?.name ?? '');

  async function login(username: string, password: string): Promise<void> {
    const result = await authApi.login(username, password);
    if (result.user.role !== 'admin') {
      throw new Error('该账号不是管理员，请使用司机端 App 登录');
    }
    token.value = result.token;
    user.value = result.user;
    tokenStorage.set(result.token);
    userStorage.set(result.user);
  }

  async function refresh(): Promise<void> {
    if (!token.value) return;
    const me = await authApi.me();
    user.value = me as AuthUser;
    userStorage.set(me);
  }

  function logout(): void {
    token.value = '';
    user.value = null;
    tokenStorage.clear();
  }

  return { token, user, isLoggedIn, isAdmin, displayName, login, refresh, logout };
});
