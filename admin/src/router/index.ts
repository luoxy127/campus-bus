import { createRouter, createWebHistory } from 'vue-router';
import { tokenStorage } from '@/api/http';

const router = createRouter({
  history: createWebHistory(),
  routes: [
    {
      path: '/login',
      name: 'login',
      component: () => import('@/views/LoginView.vue'),
      meta: { public: true, title: '登录' },
    },
    {
      path: '/',
      component: () => import('@/components/AppLayout.vue'),
      redirect: '/dashboard',
      children: [
        {
          path: 'dashboard',
          name: 'dashboard',
          component: () => import('@/views/DashboardView.vue'),
          meta: { title: '运行总览' },
        },
        {
          path: 'tasks',
          name: 'tasks',
          component: () => import('@/views/TaskView.vue'),
          meta: { title: '接送任务' },
        },
        {
          path: 'tasks/:id',
          name: 'task-detail',
          component: () => import('@/views/TaskDetailView.vue'),
          meta: { title: '任务详情' },
        },
        {
          path: 'alarms',
          name: 'alarms',
          component: () => import('@/views/AlarmView.vue'),
          meta: { title: '报警中心' },
        },
        {
          path: 'buses',
          name: 'buses',
          component: () => import('@/views/BusView.vue'),
          meta: { title: '校车管理' },
        },
        {
          path: 'drivers',
          name: 'drivers',
          component: () => import('@/views/DriverView.vue'),
          meta: { title: '司机管理' },
        },
        {
          path: 'routes',
          name: 'routes',
          component: () => import('@/views/RouteView.vue'),
          meta: { title: '路线管理' },
        },
      ],
    },
    { path: '/:pathMatch(.*)*', redirect: '/dashboard' },
  ],
});

router.beforeEach((to) => {
  const loggedIn = Boolean(tokenStorage.get());
  if (!to.meta.public && !loggedIn) {
    return { path: '/login', query: { redirect: to.fullPath } };
  }
  if (to.path === '/login' && loggedIn) {
    return { path: '/dashboard' };
  }
  document.title = `${String(to.meta.title ?? '')} · 校车接送任务管理系统`;
  return true;
});

export default router;
