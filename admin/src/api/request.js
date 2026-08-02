import axios from 'axios';
import { ElMessage } from 'element-plus';

const api = axios.create({ baseURL: '/api' });

// 请求拦截：自动附带 Bearer token
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('admin_token');
  if (token) config.headers.Authorization = 'Bearer ' + token;
  return config;
});

api.interceptors.response.use(
  (r) => r,
  (e) => {
    if (e.response?.status === 401) {
      localStorage.removeItem('admin_token');
      localStorage.removeItem('admin_user');
      if (window.location.hash !== '#/login') {
        ElMessage.error('登录已过期，请重新登录');
        window.location.hash = '#/login';
      }
      return Promise.reject(e);
    }
    ElMessage.error('请求失败：' + (e.response?.data?.error || e.message));
    return Promise.reject(e);
  },
);

export default api;
export const get = (u, p) => api.get(u, { params: p }).then((r) => r.data);
export const post = (u, d) => api.post(u, d).then((r) => r.data);
export const put = (u, d) => api.put(u, d).then((r) => r.data);
export const del = (u) => api.delete(u).then((r) => r.data);
export const uploadFile = (file) => {
  const fd = new FormData();
  fd.append('file', file);
  return api.post('/upload', fd).then((r) => r.data.url);
};
