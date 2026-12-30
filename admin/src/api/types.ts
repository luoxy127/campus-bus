export type TaskStatus = 'ASSIGNED' | 'CONFIRMED' | 'RUNNING' | 'COMPLETED' | 'CANCELLED';
export type LngLat = [number, number];

export interface PageResult<T> {
  list: T[];
  total: number;
  page: number;
  size: number;
}

export interface AuthUser {
  id: number;
  username: string;
  role: 'admin' | 'driver';
  name: string;
  phone: string | null;
  driverId: number | null;
  driverName?: string | null;
}

export interface Bus {
  id: number;
  plate_no: string;
  model: string | null;
  capacity: number;
  bus_code: string;
  status: 'idle' | 'busy' | 'maintenance';
  remark: string | null;
  created_at: string;
}

export interface Driver {
  id: number;
  name: string;
  phone: string;
  license_no: string | null;
  status: 'available' | 'busy' | 'off';
  remark: string | null;
  created_at: string;
  account?: string | null;
  initialPassword?: string;
}

export interface RouteItem {
  id: number;
  name: string;
  start_name: string;
  end_name: string;
  distance_m: number;
  duration_min: number;
  points: LngLat[];
  remark: string | null;
}

export interface TaskItem {
  id: number;
  code: string;
  bus_id: number;
  driver_id: number;
  route_id: number;
  start_time: string;
  end_time: string;
  status: TaskStatus;
  confirmed_at: string | null;
  actual_start_time: string | null;
  actual_end_time: string | null;
  remark: string | null;
  plate_no: string;
  bus_model: string;
  driver_name: string;
  driver_phone: string;
  route_name: string;
  start_name: string;
  end_name: string;
  pending_alarms: number;
}

export interface TrackPoint {
  id: number;
  task_id: number;
  lng: number;
  lat: number;
  speed: number | null;
  distance_to_route: number | null;
  is_off_route: number;
  reported_at: string;
}

export interface Alarm {
  id: number;
  task_id: number;
  type: string;
  lng: number | null;
  lat: number | null;
  distance: number | null;
  message: string;
  status: 'PENDING' | 'HANDLED';
  handled_at: string | null;
  created_at: string;
  code?: string;
  plate_no?: string;
  driver_name?: string;
  task_status?: TaskStatus;
}

export interface TaskEvent {
  id: number;
  type: string;
  message: string;
  created_at: string;
}

export interface TaskDetail extends TaskItem {
  bus: { id: number; plate_no: string; model: string | null; capacity: number; bus_code: string };
  driver: { id: number; name: string; phone: string; license_no: string | null };
  route: RouteItem;
  events: TaskEvent[];
  track: TrackPoint[];
  alarms: Alarm[];
  signature: { id: number; image_path: string; created_at: string; url: string } | null;
  latestPoint: TrackPoint | null;
}

export interface Overview {
  status: Record<TaskStatus, number>;
  todayTasks: number;
  pendingAlarms: number;
  totals: { buses: number; drivers: number; routes: number };
  trend: { day: string; total: number; completed: number }[];
  topDrivers: { name: string; total: number; completed: number }[];
  recentAlarms: Alarm[];
}

export interface LoginResult {
  token: string;
  user: AuthUser;
}

export interface QrResult {
  busCode: string;
  plateNo: string;
  content: string;
  dataUrl: string;
}

export interface AgentResult {
  reply: string;
  mode: 'llm' | 'rule';
  model: string;
  tasks: unknown[];
  toolCalls: { name: string; args: unknown }[];
}
