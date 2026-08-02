import { createRouter, createWebHistory } from 'vue-router';

const routes = [
  { path: '/', name: 'home', component: () => import('../views/Home.vue') },
  { path: '/about', name: 'about', component: () => import('../views/About.vue') },
  { path: '/products', name: 'products', component: () => import('../views/ProductOverview.vue') },
  {
    path: '/products/:slug',
    name: 'product-category',
    component: () => import('../views/ProductCategory.vue'),
  },
  {
    path: '/products/:slug/:id',
    name: 'product-detail',
    component: () => import('../views/ProductCategory.vue'),
  },
  { path: '/sample', name: 'sample', component: () => import('../views/Sample.vue') },
  { path: '/contact', name: 'contact', component: () => import('../views/Contact.vue') },
];

export default createRouter({ history: createWebHistory(), routes });
