export type Role = 'admin' | 'driver';

export type TaskStatus = 'ASSIGNED' | 'CONFIRMED' | 'RUNNING' | 'COMPLETED' | 'CANCELLED';

export interface UserRow {
  id: number;
  username: string;
  password: string;
  role: Role;
  name: string;
  phone: string | null;
  driver_id: number | null;
  created_at: string;
}

export interface AuthUser {
  id: number;
  username: string;
  role: Role;
  name: string;
  phone: string | null;
  driverId: number | null;
}

export interface BusRow {
  id: number;
  plate_no: string;
  model: string | null;
  capacity: number;
  bus_code: string;
  status: string;
  remark: string | null;
  created_at: string;
}

export interface DriverRow {
  id: number;
  name: string;
  phone: string;
  license_no: string | null;
  status: string;
  remark: string | null;
  created_at: string;
}

export interface RouteRow {
  id: number;
  name: string;
  start_name: string;
  end_name: string;
  distance_m: number;
  duration_min: number;
  points: string;
  remark: string | null;
  created_at: string;
}

export interface TaskRow {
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
  created_by: number | null;
  remark: string | null;
  created_at: string;
}

export interface TrackPointRow {
  id: number;
  task_id: number;
  lng: number;
  lat: number;
  speed: number | null;
  accuracy: number | null;
  distance_to_route: number | null;
  is_off_route: number;
  reported_at: string;
}

export interface AlarmRow {
  id: number;
  task_id: number;
  type: string;
  lng: number | null;
  lat: number | null;
  distance: number | null;
  message: string;
  status: 'PENDING' | 'HANDLED';
  handled_by: number | null;
  handled_at: string | null;
  created_at: string;
}

export type LngLat = [number, number];
