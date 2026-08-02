import axios from 'axios';

const api = axios.create({ baseURL: '/api' });
export const getSiteFull = () => api.get('/site/full').then((r) => r.data);
export const postMessage = (data) => api.post('/contact/message', data).then((r) => r.data);
