import axios, { type AxiosRequestConfig, type AxiosResponse } from 'axios';

const TOKEN_KEY = 'campus_bus_token';
const USER_KEY = 'campus_bus_user';

export const tokenStorage = {
  get: (): string => localStorage.getItem(TOKEN_KEY) ?? '',
  set: (token: string): void => localStorage.setItem(TOKEN_KEY, token),
  clear: (): void => {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
  },
};

export const userStorage = {
  get: <T>(): T | null => {
    const raw = localStorage.getItem(USER_KEY);
    if (!raw) return null;
    try {
      return JSON.parse(raw) as T;
    } catch {
      return null;
    }
  },
  set: (user: unknown): void => localStorage.setItem(USER_KEY, JSON.stringify(user)),
};

interface ApiBody<T> {
  code: number;
  message: string;
  data: T;
}

const http = axios.create({
  baseURL: import.meta.env.VITE_API_BASE || '/api',
  timeout: 20000,
});

http.interceptors.request.use((config) => {
  const token = tokenStorage.get();
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

const unwrap = <T>(resp: AxiosResponse<ApiBody<T>>): T => {
  const body = resp.data;
  if (!body || typeof body !== 'object') throw new Error('服务返回数据格式异常');
  if (body.code !== 0) throw new Error(body.message || '请求失败');
  return body.data;
};

const normalizeError = (error: unknown): never => {
  const err = error as {
    response?: { status?: number; data?: { message?: string } };
    message?: string;
  };
  const status = err.response?.status;
  const message = err.response?.data?.message || err.message || '网络异常，请稍后重试';

  if (status === 401) {
    tokenStorage.clear();
    if (!window.location.pathname.startsWith('/login')) {
      window.location.replace('/login');
    }
  }
  throw new Error(message);
};

const request = async <T>(config: AxiosRequestConfig): Promise<T> => {
  try {
    const resp = await http.request<ApiBody<T>>(config);
    return unwrap(resp);
  } catch (error) {
    return normalizeError(error);
  }
};

export const api = {
  get: <T>(url: string, params?: Record<string, unknown>): Promise<T> =>
    request<T>({ method: 'GET', url, params }),
  post: <T>(url: string, data?: unknown): Promise<T> =>
    request<T>({ method: 'POST', url, data }),
  put: <T>(url: string, data?: unknown): Promise<T> =>
    request<T>({ method: 'PUT', url, data }),
  patch: <T>(url: string, data?: unknown): Promise<T> =>
    request<T>({ method: 'PATCH', url, data }),
  delete: <T>(url: string): Promise<T> => request<T>({ method: 'DELETE', url }),
};
