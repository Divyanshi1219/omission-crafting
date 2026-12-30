import axios from "axios";

export const getBaseURL = () => {
  if (typeof window === "undefined") {
    return process.env.VITE_API_URL || "http://localhost:5001";
  }

  const hostname = window.location.hostname;
  const isLocal =
    hostname === "localhost" ||
    hostname === "127.0.0.1" ||
    hostname === "::1" ||
    hostname === "[::1]" ||
    hostname === "0.0.0.0" ||
    hostname.startsWith("192.168.") ||
    hostname.startsWith("10.") ||
    hostname.startsWith("172.") ||
    hostname.endsWith(".local");

  if (isLocal) {
    const targetHost = (hostname === "::1" || hostname === "[::1]") ? "localhost" : hostname;
    return `http://${targetHost}:5001`;
  }

  return import.meta.env.VITE_API_URL || "https://omission-crafting-backend.onrender.com";
};

export const JWT_STORAGE_KEY = "omission_jwt_token";

const api = axios.create({
  baseURL: getBaseURL(),
});

api.interceptors.request.use((config) => {
  try {
    const token = typeof window !== "undefined" ? localStorage.getItem(JWT_STORAGE_KEY) : null;
    if (token) {
      config.headers = config.headers || {};
      config.headers.Authorization = `Bearer ${token}`;
    }
  } catch (_) {}
  return config;
});

export async function establishAuthSession(profile) {
  if (!profile) return null;
  try {
    const res = await api.post("/api/auth/session", {
      id: profile.id,
      name: profile.name,
      email: profile.email,
      role: profile.role,
      department: profile.department,
    });
    const token = res?.data?.token;
    if (token && typeof window !== "undefined") {
      localStorage.setItem(JWT_STORAGE_KEY, token);
    }
    return token || null;
  } catch (_) {
    return null;
  }
}

export default api;
