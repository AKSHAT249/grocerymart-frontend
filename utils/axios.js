import axios from "axios";
import { toast } from "react-toastify";

const api = axios.create({
    baseURL: process.env.NEXT_PUBLIC_API_URL,
    headers: {
        "Content-Type": "application/json",
    },
});

// Request interceptor
api.interceptors.request.use(
    (config) => {
        if (typeof window !== "undefined") {
            const adminToken = localStorage.getItem("grocery_admin_token");

            // Admin authentication
            if (adminToken) {
                config.headers.Authorization = `Bearer ${adminToken}`;
            }
        }

        return config;
    },
    (error) => Promise.reject(error)
);

// Response interceptor
api.interceptors.response.use(
    (response) => response,
    (error) => {
        if (error.response?.status === 401 && typeof window !== "undefined") {
            const currentPath = window.location.pathname;
            if (currentPath === "/admin/login") {
                return Promise.reject(error);
            }

            const message = error.response?.data?.message;
            const adminTokenRejected =
                message === "Session expired. Please login again." ||
                message === "Invalid authentication token." ||
                message === "Access denied. Token is required.";
            const adminToken = localStorage.getItem("grocery_admin_token");

            if (adminToken && adminTokenRejected) {
                localStorage.removeItem("grocery_admin_token");
                toast.error("Admin session expired. Please login again.");
                window.location.href = "/admin/login";
            }
        }

        return Promise.reject(error);
    }
);

export default api;
