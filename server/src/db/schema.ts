/**
 * 数据库表结构（SQLite）
 * 说明：路线坐标以 JSON 文本存储（[[lng, lat], ...]），便于前端直接绘制折线。
 */
export const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS users (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  username   TEXT NOT NULL UNIQUE,
  password   TEXT NOT NULL,
  role       TEXT NOT NULL CHECK (role IN ('admin', 'driver')),
  name       TEXT NOT NULL,
  phone      TEXT,
  driver_id  INTEGER,
  created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
);

CREATE TABLE IF NOT EXISTS buses (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  plate_no   TEXT NOT NULL UNIQUE,
  model      TEXT,
  capacity   INTEGER NOT NULL DEFAULT 40,
  bus_code   TEXT NOT NULL UNIQUE,
  status     TEXT NOT NULL DEFAULT 'idle',   -- idle | busy | maintenance
  remark     TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
);

CREATE TABLE IF NOT EXISTS drivers (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  name       TEXT NOT NULL,
  phone      TEXT NOT NULL UNIQUE,
  license_no TEXT,
  status     TEXT NOT NULL DEFAULT 'available', -- available | busy | off
  remark     TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
);

CREATE TABLE IF NOT EXISTS routes (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  name         TEXT NOT NULL UNIQUE,
  start_name   TEXT NOT NULL,
  end_name     TEXT NOT NULL,
  distance_m   INTEGER NOT NULL DEFAULT 0,
  duration_min INTEGER NOT NULL DEFAULT 0,
  points       TEXT NOT NULL,             -- JSON: [[lng, lat], ...]
  remark       TEXT,
  created_at   TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
);

CREATE TABLE IF NOT EXISTS tasks (
  id                INTEGER PRIMARY KEY AUTOINCREMENT,
  code              TEXT NOT NULL UNIQUE,
  bus_id            INTEGER NOT NULL,
  driver_id         INTEGER NOT NULL,
  route_id          INTEGER NOT NULL,
  start_time        TEXT NOT NULL,
  end_time          TEXT NOT NULL,
  status            TEXT NOT NULL DEFAULT 'ASSIGNED', -- ASSIGNED | CONFIRMED | RUNNING | COMPLETED | CANCELLED
  confirmed_at      TEXT,
  actual_start_time TEXT,
  actual_end_time   TEXT,
  created_by        INTEGER,
  remark            TEXT,
  created_at        TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
  FOREIGN KEY (bus_id)    REFERENCES buses(id),
  FOREIGN KEY (driver_id) REFERENCES drivers(id),
  FOREIGN KEY (route_id)  REFERENCES routes(id)
);

CREATE TABLE IF NOT EXISTS task_events (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  task_id     INTEGER NOT NULL,
  type        TEXT NOT NULL,   -- CREATE | ASSIGN | CANCEL | CONFIRM | START | OFF_ROUTE | BACK_ON_ROUTE | FINISH
  message     TEXT NOT NULL,
  operator_id INTEGER,
  created_at  TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
  FOREIGN KEY (task_id) REFERENCES tasks(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS track_points (
  id                INTEGER PRIMARY KEY AUTOINCREMENT,
  task_id           INTEGER NOT NULL,
  lng               REAL NOT NULL,
  lat               REAL NOT NULL,
  speed             REAL,
  accuracy          REAL,
  distance_to_route REAL,
  is_off_route      INTEGER NOT NULL DEFAULT 0,
  reported_at       TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
  FOREIGN KEY (task_id) REFERENCES tasks(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS alarms (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  task_id    INTEGER NOT NULL,
  type       TEXT NOT NULL DEFAULT 'off_route',  -- off_route | long_stop | sos
  lng        REAL,
  lat        REAL,
  distance   REAL,
  message    TEXT NOT NULL,
  status     TEXT NOT NULL DEFAULT 'PENDING',    -- PENDING | HANDLED
  handled_by INTEGER,
  handled_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
  FOREIGN KEY (task_id) REFERENCES tasks(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS signatures (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  task_id    INTEGER NOT NULL,
  driver_id  INTEGER NOT NULL,
  image_path TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
  FOREIGN KEY (task_id) REFERENCES tasks(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_tasks_status   ON tasks(status);
CREATE INDEX IF NOT EXISTS idx_tasks_driver   ON tasks(driver_id);
CREATE INDEX IF NOT EXISTS idx_events_task    ON task_events(task_id);
CREATE INDEX IF NOT EXISTS idx_track_task     ON track_points(task_id);
CREATE INDEX IF NOT EXISTS idx_alarms_task    ON alarms(task_id);
CREATE INDEX IF NOT EXISTS idx_alarms_status  ON alarms(status);
`;
