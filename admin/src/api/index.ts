import { api } from './http';
import type {
  AgentResult,
  Alarm,
  AuthUser,
  Bus,
  Driver,
  LoginResult,
  LngLat,
  Overview,
  PageResult,
  QrResult,
  RouteItem,
  TaskDetail,
  TaskItem,
} from './types';

/* --------------------------------- 认证 --------------------------------- */
export const authApi = {
  login: (username: string, password: string): Promise<LoginResult> =>
    api.post<LoginResult>('/auth/login', { username, password }),
  me: (): Promise<AuthUser> => api.get<AuthUser>('/auth/me'),
  changePassword: (oldPassword: string, newPassword: string): Promise<null> =>
    api.post<null>('/auth/change-password', { oldPassword, newPassword }),
};

/* --------------------------------- 校车 --------------------------------- */
export interface BusPayload {
  plateNo: string;
  model?: string;
  capacity?: number;
  status?: string;
  remark?: string;
}

export const busApi = {
  list: (params: { keyword?: string; page?: number; size?: number }): Promise<PageResult<Bus>> =>
    api.get<PageResult<Bus>>('/buses', params),
  options: (): Promise<Bus[]> => api.get<Bus[]>('/buses/options'),
  create: (payload: BusPayload): Promise<Bus> => api.post<Bus>('/buses', payload),
  update: (id: number, payload: BusPayload): Promise<Bus> => api.put<Bus>(`/buses/${id}`, payload),
  remove: (id: number): Promise<null> => api.delete<null>(`/buses/${id}`),
  qrcode: (id: number): Promise<QrResult> => api.get<QrResult>(`/buses/${id}/qrcode`),
};

/* --------------------------------- 司机 --------------------------------- */
export interface DriverPayload {
  name: string;
  phone: string;
  license_no?: string;
  status?: string;
  remark?: string;
  username?: string;
  password?: string;
}

export const driverApi = {
  list: (params: { keyword?: string; page?: number; size?: number }): Promise<PageResult<Driver>> =>
    api.get<PageResult<Driver>>('/drivers', params),
  options: (): Promise<Driver[]> => api.get<Driver[]>('/drivers/options'),
  create: (payload: DriverPayload): Promise<Driver> => api.post<Driver>('/drivers', payload),
  update: (id: number, payload: DriverPayload): Promise<Driver> =>
    api.put<Driver>(`/drivers/${id}`, payload),
  resetPassword: (id: number, password: string): Promise<{ username: string; password: string }> =>
    api.post<{ username: string; password: string }>(`/drivers/${id}/reset-password`, { password }),
  remove: (id: number): Promise<null> => api.delete<null>(`/drivers/${id}`),
};

/* --------------------------------- 路线 --------------------------------- */
export interface RoutePayload {
  name: string;
  startName: string;
  endName: string;
  points: LngLat[];
  distanceM?: number;
  durationMin?: number;
  remark?: string;
}

export const routeApi = {
  list: (params: { keyword?: string; page?: number; size?: number }): Promise<PageResult<RouteItem>> =>
    api.get<PageResult<RouteItem>>('/routes', params),
  detail: (id: number): Promise<RouteItem> => api.get<RouteItem>(`/routes/${id}`),
  create: (payload: RoutePayload): Promise<RouteItem> => api.post<RouteItem>('/routes', payload),
  update: (id: number, payload: RoutePayload): Promise<RouteItem> =>
    api.put<RouteItem>(`/routes/${id}`, payload),
  remove: (id: number): Promise<null> => api.delete<null>(`/routes/${id}`),
};

/* --------------------------------- 任务 --------------------------------- */
export interface TaskQuery {
  status?: string;
  driverId?: number;
  busId?: number;
  routeId?: number;
  dateFrom?: string;
  dateTo?: string;
  keyword?: string;
  page?: number;
  size?: number;
}

export interface TaskPayload {
  busId: number;
  driverId: number;
  routeId: number;
  startTime: string;
  endTime: string;
  remark?: string;
}

export const taskApi = {
  list: (params: TaskQuery): Promise<PageResult<TaskItem>> =>
    api.get<PageResult<TaskItem>>('/tasks', { ...params }),
  detail: (id: number): Promise<TaskDetail> => api.get<TaskDetail>(`/tasks/${id}`),
  create: (payload: TaskPayload): Promise<TaskItem> => api.post<TaskItem>('/tasks', payload),
  update: (id: number, payload: Partial<TaskPayload>): Promise<TaskItem> =>
    api.put<TaskItem>(`/tasks/${id}`, payload),
  cancel: (id: number): Promise<TaskItem> => api.post<TaskItem>(`/tasks/${id}/cancel`),
};

/* --------------------------------- 报警 --------------------------------- */
export const alarmApi = {
  list: (params: { status?: string; page?: number; size?: number }): Promise<PageResult<Alarm>> =>
    api.get<PageResult<Alarm>>('/alarms', params),
  handle: (id: number): Promise<Alarm> => api.patch<Alarm>(`/alarms/${id}/handle`),
};

/* --------------------------------- 统计 --------------------------------- */
export const statsApi = {
  overview: (): Promise<Overview> => api.get<Overview>('/stats/overview'),
};

/* --------------------------------- Agent -------------------------------- */
export const agentApi = {
  chat: (
    message: string,
    history: { role: 'user' | 'assistant'; content: string }[] = [],
  ): Promise<AgentResult> => api.post<AgentResult>('/agent/chat', { message, history }),
};
