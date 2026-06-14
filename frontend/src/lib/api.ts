import axios from 'axios';

// Vite proxy forwards /api to localhost:3000 seamlessly
export const api = axios.create({
    baseURL: '/api',
    timeout: 60000 // 60 seconds for long imports
});

api.interceptors.request.use((config) => {
    const token = localStorage.getItem('token');
    if (token) {
        config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
});

export default api;
