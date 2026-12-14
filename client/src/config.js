import axios from 'axios';

export const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:5005';

// Automatically attach credentials (HttpOnly auth cookies) to all Axios requests
axios.defaults.withCredentials = true;
