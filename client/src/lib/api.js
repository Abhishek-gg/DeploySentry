import axios from 'axios';

const api = axios.create({
  baseURL: import.meta.env?.VITE_API_URL || '/api',
  headers: { 'Content-Type': 'application/json' }
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('deploysentry_token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

export function apiErrorMessage(error) {
  const data = error?.response?.data;
  if (Array.isArray(data?.details) && data.details.length) {
    return data.details.map(({ path, message }) => `${path ? `${path}: ` : ''}${message}`).join(' · ');
  }
  return data?.error || error?.message || 'Something went wrong. Please try again.';
}

export default api;

