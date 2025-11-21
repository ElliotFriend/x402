import axios from "axios";
import type { AxiosInstance } from "axios";
// import type { WalletClient } from "viem";
import { Signer, withPaymentInterceptor } from "x402-axios";
// import type { WalletClient } from "../contexts/WalletContext";

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || "http://localhost:3001";

// Base axios instance without payment interceptor
const baseApiClient = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    "Content-Type": "application/json",
  },
});

// This will be dynamically set based on wallet connection
let apiClient: AxiosInstance = baseApiClient;

// Update the API client with a wallet
export function updateApiClient(walletClient: Signer | null) {
  if (walletClient && walletClient.address) {
    // Create axios instance with x402 payment interceptor
    apiClient = withPaymentInterceptor(baseApiClient, walletClient);
    console.log("💳 API client updated with wallet:", walletClient.address);
  } else {
    // No wallet connected - reset to base client
    apiClient = baseApiClient;
    console.log("⚠️ API client reset - no wallet connected");
  }
}

// API endpoints
export const api = {
  // Free endpoints
  getHealth: async () => {
    const response = await apiClient.get("/api/health");
    return response.data;
  },

  getPaymentOptions: async () => {
    const response = await apiClient.get("/api/payment-options");
    return response.data;
  },

  validateSession: async (sessionId: string) => {
    const response = await apiClient.get(`/api/session/${sessionId}`);
    return response.data;
  },

  getActiveSessions: async () => {
    const response = await apiClient.get("/api/sessions");
    return response.data;
  },

  // Paid endpoints
  purchase24HourSession: async () => {
    console.log("🔐 Purchasing 24-hour session access...");
    const response = await apiClient.post("/api/pay/session");
    console.log("✅ 24-hour session created:", response.data);
    return response.data;
  },

  purchaseOneTimeAccess: async () => {
    console.log("⚡ Purchasing one-time access...");
    const response = await apiClient.post("/api/pay/onetime");
    console.log("✅ One-time access granted:", response.data);
    return response.data;
  },

  getPremiumServices: async () => {
    const response = await apiClient.get("/api/premium-services");
    return response.data
  },

  getWeather: async (zipCode: number) => {
    console.log("Retrieving weather information...");
    const response = await apiClient.get(`/api/premium/weather?zipCode=${zipCode}`);
    console.log("✅ Weather retrieved:", response.data);
    return response.data;
  },

  getQuote: async () => {
    console.log("Retrieving an inspiring quote...")
    const response = await apiClient.get("/api/premium/quote");
    console.log("✅ Inspiration retrieved:", response.data);
    return response.data;
  },

  getPrices: async () => {
    console.log("Retrieving on-chain prices...")
    const response = await apiClient.get("/api/premium/prices");
    console.log("✅ Prices retrieved:", response.data);
    return response.data;
  },
};

// Types for API responses
export interface PaymentOption {
  name: string;
  endpoint: string;
  price: string;
  description: string;
}

export interface PremiumService extends PaymentOption {
  buttonText: string;
  inputs?: {
    type: string;
    placeholder: string;
  }
}

export interface PriceData {
  price: string;
  timestamp: string;
}

export interface Session {
  id: string;
  type: "24hour" | "onetime";
  createdAt: string;
  expiresAt: string;
  validFor?: string;
  remainingTime?: number;
}

export interface SessionValidation {
  valid: boolean;
  error?: string;
  session?: Session;
}
