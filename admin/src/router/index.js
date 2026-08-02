import { createRouter, createWebHashHistory } from 'vue-router';
import Layout from '../layout/AdminLayout.vue';

const routes = [
  { path: '/login', name: 'login', component: () => import('../views/Login.vue') },
  {
    path: '/',
    component: Layout,
    redirect: '/dashboard',
    children: [
      {
        path: 'dashboard',
        name: 'dashboard',
        component: () => import('../views/Dashboard.vue'),
        meta: { title: '概览' },
      },
      {
        path: 'settings',
        name: 'settings',
        component: () => import('../views/SiteSettings.vue'),
        meta: { title: '站点设置' },
      },
      {
        path: 'banners',
        name: 'banners',
        component: () => import('../views/BannerManage.vue'),
        meta: { title: 'Banner管理' },
      },
      {
        path: 'about',
        name: 'about',
        component: () => import('../views/AboutManage.vue'),
        meta: { title: '公司简介' },
      },
      {
        path: 'products',
        name: 'products',
        component: () => import('../views/CategoryProducts.vue'),
        meta: { title: '产品中心' },
      },
      {
        path: 'milestones',
        name: 'milestones',
        component: () => import('../views/MilestoneManage.vue'),
        meta: { title: '企业发展' },
      },
      {
        path: 'enterprise',
        name: 'enterprise',
        component: () => import('../views/EnterpriseManage.vue'),
        meta: { title: '愿景使命' },
      },
      {
        path: 'news',
        name: 'news',
        component: () => import('../views/NewsManage.vue'),
        meta: { title: '新闻动态' },
      },
      {
        path: 'contact',
        name: 'contact',
        component: () => import('../views/ContactManage.vue'),
        meta: { title: '联系我们' },
      },
      {
        path: 'users',
        name: 'users',
        component: () => import('../views/UserManage.vue'),
        meta: { title: '用户管理' },
      },
      {
        path: 'footer',
        name: 'footer',
        component: () => import('../views/FooterManage.vue'),
        meta: { title: '页脚链接' },
      },
      {
        path: 'pages',
        name: 'pages',
        component: () => import('../views/PageManage.vue'),
        meta: { title: '子页面' },
      },
    ],
  },
];

const router = createRouter({ history: createWebHashHistory(), routes });

router.beforeEach((to) => {
  const token = localStorage.getItem('admin_token');
  if (to.path !== '/login' && !token) return '/login';
  if (to.path === '/login' && token) return '/';
});

export default router;
