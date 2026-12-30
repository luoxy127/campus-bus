<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue';
import type { LngLat } from '@/api/types';

export interface TrackPointLite {
  lng: number;
  lat: number;
  off?: boolean;
}

export interface MapMarkerLite {
  lng: number;
  lat: number;
  title?: string;
  color?: string;
}

const props = withDefaults(
  defineProps<{
    route?: LngLat[];
    track?: TrackPointLite[];
    markers?: MapMarkerLite[];
    center?: LngLat;
    height?: string;
    pickable?: boolean;
    fit?: boolean;
  }>(),
  {
    route: () => [],
    track: () => [],
    markers: () => [],
    height: '420px',
    pickable: false,
    fit: true,
  },
);

const emit = defineEmits<{ pick: [LngLat] }>();

const container = ref<HTMLDivElement | null>(null);
const svgRef = ref<SVGSVGElement | null>(null);
const hasKey = Boolean(import.meta.env.VITE_AMAP_KEY);
const fallbackMode = ref(!hasKey);
const loadError = ref('');

const map = shallowRef<any>(null);
let amap: any = null;
let overlays: any[] = [];

/* ------------------------------ 高德地图模式 ------------------------------ */
async function initAmap(): Promise<void> {
  if (!hasKey || !container.value) return;
  try {
    const loader = (await import('@amap/amap-jsapi-loader')).default;
    const securityCode = import.meta.env.VITE_AMAP_SECURITY_CODE;
    if (securityCode) {
      (window as unknown as Record<string, unknown>)._AMapSecurityConfig = {
        securityJsCode: securityCode,
      };
    }
    amap = await loader.load({
      key: import.meta.env.VITE_AMAP_KEY as string,
      version: '2.0',
      plugins: ['AMap.Scale', 'AMap.ToolBar'],
    });
    map.value = new amap.Map(container.value, {
      zoom: 13,
      center: props.center ?? [119.2, 26.03],
      viewMode: '2D',
      resizeEnable: true,
    });
    map.value.addControl(new amap.Scale());
    if (props.pickable) {
      map.value.on('click', (e: { lnglat: { getLng(): number; getLat(): number } }) => {
        emit('pick', [e.lnglat.getLng(), e.lnglat.getLat()]);
      });
    }
    draw();
  } catch (err) {
    loadError.value = err instanceof Error ? err.message : '高德地图加载失败';
    fallbackMode.value = true;
  }
}

function markerContent(title: string, color: string): string {
  return `<div style="display:flex;flex-direction:column;align-items:center;transform:translateY(-4px)">
    <span style="width:14px;height:14px;border-radius:9999px;background:${color};border:3px solid #fff;box-shadow:0 2px 6px rgba(15,23,42,.35)"></span>
    <span style="margin-top:2px;padding:1px 6px;border-radius:6px;background:#fff;color:#334155;font-size:11px;white-space:nowrap;box-shadow:0 1px 4px rgba(15,23,42,.15)">${title}</span>
  </div>`;
}

function draw(): void {
  if (!map.value || !amap) return;
  if (overlays.length) {
    map.value.remove(overlays);
    overlays = [];
  }

  if (props.route.length > 1) {
    overlays.push(
      new amap.Polyline({
        path: props.route,
        strokeColor: '#2563eb',
        strokeWeight: 6,
        strokeOpacity: 0.9,
        lineJoin: 'round',
        showDir: true,
      }),
    );
  }

  for (let i = 0; i < props.track.length - 1; i += 1) {
    const a = props.track[i];
    const b = props.track[i + 1];
    overlays.push(
      new amap.Polyline({
        path: [
          [a.lng, a.lat],
          [b.lng, b.lat],
        ],
        strokeColor: a.off || b.off ? '#ef4444' : '#10b981',
        strokeWeight: 5,
        strokeOpacity: 0.95,
      }),
    );
  }

  props.markers.forEach((marker, index) => {
    overlays.push(
      new amap.Marker({
        position: [marker.lng, marker.lat],
        content: markerContent(marker.title ?? `点位 ${index + 1}`, marker.color ?? '#2563eb'),
        offset: new amap.Pixel(0, -8),
      }),
    );
  });

  if (props.track.length > 0) {
    const last = props.track[props.track.length - 1];
    overlays.push(
      new amap.Marker({
        position: [last.lng, last.lat],
        content: markerContent('当前位置', '#f97316'),
        offset: new amap.Pixel(0, -8),
        zIndex: 120,
      }),
    );
  }

  if (overlays.length) {
    map.value.add(overlays);
    if (props.fit) map.value.setFitView(overlays, false, [60, 60, 60, 60]);
  } else if (props.center) {
    map.value.setCenter(props.center);
  }
}

/* ---------------------------- 免 Key SVG 示意图 ---------------------------- */
const allPoints = computed<LngLat[]>(() => {
  const points: LngLat[] = [...props.route.map((p) => [p[0], p[1]] as LngLat)];
  props.track.forEach((p) => points.push([p.lng, p.lat]));
  props.markers.forEach((m) => points.push([m.lng, m.lat]));
  if (props.center) points.push(props.center);
  return points;
});

const bounds = computed(() => {
  const points = allPoints.value;
  if (points.length === 0) {
    const [lng, lat] = props.center ?? [119.2, 26.03];
    return { minLng: lng - 0.02, maxLng: lng + 0.02, minLat: lat - 0.02, maxLat: lat + 0.02 };
  }
  const lngs = points.map((p) => p[0]);
  const lats = points.map((p) => p[1]);
  let minLng = Math.min(...lngs);
  let maxLng = Math.max(...lngs);
  let minLat = Math.min(...lats);
  let maxLat = Math.max(...lats);
  const padLng = Math.max((maxLng - minLng) * 0.15, 0.002);
  const padLat = Math.max((maxLat - minLat) * 0.15, 0.002);
  minLng -= padLng;
  maxLng += padLng;
  minLat -= padLat;
  maxLat += padLat;
  return { minLng, maxLng, minLat, maxLat };
});

function project(lng: number, lat: number): [number, number] {
  const { minLng, maxLng, minLat, maxLat } = bounds.value;
  const x = ((lng - minLng) / (maxLng - minLng || 1)) * 1000;
  const y = ((maxLat - lat) / (maxLat - minLat || 1)) * 1000;
  return [x, y];
}

const routePath = computed(() =>
  props.route.map((p) => project(p[0], p[1]).join(',')).join(' '),
);

const trackSegments = computed(() => {
  const segments: { points: string; off: boolean }[] = [];
  for (let i = 0; i < props.track.length - 1; i += 1) {
    const a = props.track[i];
    const b = props.track[i + 1];
    segments.push({
      points: `${project(a.lng, a.lat).join(',')} ${project(b.lng, b.lat).join(',')}`,
      off: Boolean(a.off || b.off),
    });
  }
  return segments;
});

const currentPoint = computed(() => {
  const last = props.track[props.track.length - 1];
  return last ? project(last.lng, last.lat) : null;
});

function onSvgClick(event: MouseEvent): void {
  if (!props.pickable || !svgRef.value) return;
  const rect = svgRef.value.getBoundingClientRect();
  const x = ((event.clientX - rect.left) / rect.width) * 1000;
  const y = ((event.clientY - rect.top) / rect.height) * 1000;
  const { minLng, maxLng, minLat, maxLat } = bounds.value;
  const lng = minLng + (x / 1000) * (maxLng - minLng);
  const lat = maxLat - (y / 1000) * (maxLat - minLat);
  emit('pick', [Number(lng.toFixed(6)), Number(lat.toFixed(6))]);
}

/* ---------------------- 道路规划 / 逆地理编码（按需加载插件） ---------------------- */
function loadPlugin(name: string): Promise<void> {
  return new Promise((resolve, reject) => {
    if (!amap) {
      reject(new Error('地图还没加载好'));
      return;
    }
    const timer = window.setTimeout(() => reject(new Error(`${name} 加载超时`)), 12000);
    try {
      amap.plugin(name, () => {
        window.clearTimeout(timer);
        resolve();
      });
    } catch (error) {
      window.clearTimeout(timer);
      reject(error instanceof Error ? error : new Error('插件加载失败'));
    }
  });
}

/** 把「起点 + 若干途经点 + 终点」交给高德驾车规划，返回贴真实道路的完整轨迹点 */
async function planRoute(anchorPoints: LngLat[]): Promise<LngLat[]> {
  if (!amap) throw new Error('地图还没加载好，请稍后再试');
  if (anchorPoints.length < 2) throw new Error('至少要有起点和终点');
  await loadPlugin('AMap.Driving');

  const first = anchorPoints[0];
  const last = anchorPoints[anchorPoints.length - 1];
  const middle = anchorPoints.slice(1, -1);
  // 驾车规划最多 16 个途经点，超出时均匀抽样
  const limit = 15;
  const step = middle.length / (limit + 1);
  const kept =
    middle.length > limit
      ? Array.from({ length: limit }, (_, i) => middle[Math.min(middle.length - 1, Math.floor(step * (i + 1)))])
      : middle;
  const waypoints = kept.map((p) => new amap.LngLat(p[0], p[1]));

  const driving = new amap.Driving({ map: null, hideMarkers: true });
  return new Promise<LngLat[]>((resolve, reject) => {
    const timer = window.setTimeout(() => reject(new Error('路线规划超时，请重试')), 15000);
    driving.search(
      new amap.LngLat(first[0], first[1]),
      new amap.LngLat(last[0], last[1]),
      waypoints.length ? { waypoints } : {},
      (status: string, result: any) => {
        window.clearTimeout(timer);
        if (status !== 'complete' || !result?.routes?.length) {
          reject(new Error(result?.info ?? '高德没有返回可用路线'));
          return;
        }
        const path: LngLat[] = [];
        (result.routes[0].steps ?? []).forEach((stepResult: any) => {
          (stepResult.path ?? []).forEach((p: any) => {
            const prev = path[path.length - 1];
            if (!prev || prev[0] !== p.lng || prev[1] !== p.lat) path.push([p.lng, p.lat]);
          });
        });
        if (path.length < 2) reject(new Error('规划结果为空'));
        else resolve(path);
      },
    );
  });
}

/** 逆地理编码：坐标 → 地名，用于自动填起点/终点名称 */
async function locate(point: LngLat): Promise<string> {
  if (!amap) return '';
  try {
    await loadPlugin('AMap.Geocoder');
  } catch {
    return '';
  }
  return new Promise<string>((resolve) => {
    const timer = window.setTimeout(() => resolve(''), 8000);
    const geocoder = new amap.Geocoder({ radius: 500 });
    geocoder.getAddress([point[0], point[1]], (status: string, result: any) => {
      window.clearTimeout(timer);
      resolve(status === 'complete' ? (result?.regeocode?.formattedAddress ?? '') : '');
    });
  });
}

defineExpose({ planRoute, locate });

onMounted(() => {
  initAmap();
});

onBeforeUnmount(() => {
  if (map.value) {
    map.value.destroy();
    map.value = null;
  }
});

watch(
  () => [props.route, props.track, props.markers],
  () => draw(),
  { deep: true },
);
</script>

<template>
  <div
    class="relative w-full overflow-hidden rounded-xl border border-slate-200 bg-slate-50"
    :style="{ height }"
  >
    <div v-show="!fallbackMode" ref="container" class="h-full w-full" />

    <div v-if="fallbackMode" class="h-full w-full">
      <svg
        ref="svgRef"
        viewBox="0 0 1000 1000"
        preserveAspectRatio="none"
        class="h-full w-full"
        :class="pickable ? 'cursor-crosshair' : ''"
        @click="onSvgClick"
      >
        <defs>
          <pattern id="grid" width="50" height="50" patternUnits="userSpaceOnUse">
            <path d="M 50 0 L 0 0 0 50" fill="none" stroke="#e2e8f0" stroke-width="1" />
          </pattern>
        </defs>
        <rect width="1000" height="1000" fill="url(#grid)" />

        <polyline
          v-if="routePath"
          :points="routePath"
          fill="none"
          stroke="#bfdbfe"
          stroke-width="14"
          stroke-linejoin="round"
          stroke-linecap="round"
        />
        <polyline
          v-if="routePath"
          :points="routePath"
          fill="none"
          stroke="#2563eb"
          stroke-width="7"
          stroke-linejoin="round"
          stroke-linecap="round"
        />

        <polyline
          v-for="(seg, index) in trackSegments"
          :key="index"
          :points="seg.points"
          fill="none"
          :stroke="seg.off ? '#ef4444' : '#10b981'"
          stroke-width="6"
          stroke-linecap="round"
        />

        <g v-for="(marker, index) in markers" :key="`m-${index}`">
          <circle
            :cx="project(marker.lng, marker.lat)[0]"
            :cy="project(marker.lng, marker.lat)[1]"
            r="11"
            :fill="marker.color ?? '#2563eb'"
            stroke="#fff"
            stroke-width="4"
          />
          <text
            v-if="marker.title"
            :x="project(marker.lng, marker.lat)[0]"
            :y="project(marker.lng, marker.lat)[1] - 18"
            text-anchor="middle"
            font-size="24"
            fill="#334155"
          >
            {{ marker.title }}
          </text>
        </g>

        <g v-if="currentPoint">
          <circle :cx="currentPoint[0]" :cy="currentPoint[1]" r="26" fill="#fb923c" opacity="0.25" />
          <circle
            :cx="currentPoint[0]"
            :cy="currentPoint[1]"
            r="11"
            fill="#f97316"
            stroke="#fff"
            stroke-width="4"
          />
        </g>
      </svg>
    </div>

    <div class="pointer-events-none absolute left-3 top-3 flex flex-wrap gap-1.5 text-[11px]">
      <span class="rounded-full border border-blue-200 bg-white/90 px-2 py-0.5 text-blue-700">
        ● 规划路线
      </span>
      <span class="rounded-full border border-emerald-200 bg-white/90 px-2 py-0.5 text-emerald-700">
        ● 实际轨迹
      </span>
      <span class="rounded-full border border-red-200 bg-white/90 px-2 py-0.5 text-red-600">
        ● 偏离路段
      </span>
    </div>

    <div
      v-if="fallbackMode"
      class="pointer-events-none absolute bottom-3 right-3 rounded-lg bg-white/90 px-2.5 py-1 text-[11px] text-slate-500 shadow-sm"
    >
      {{ loadError ? `高德加载失败：${loadError}` : '未配置高德 Key · 示意图' }}
    </div>
    <div
      v-else-if="pickable"
      class="pointer-events-none absolute bottom-3 left-3 rounded-lg bg-white/90 px-2.5 py-1 text-[11px] text-slate-500 shadow-sm"
    >
      点击地图添加途经点
    </div>
  </div>
</template>
