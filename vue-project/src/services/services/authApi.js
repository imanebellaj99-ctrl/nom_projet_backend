import axios from "axios";

const API_BASE = import.meta.env.VITE_API_URL || "http://localhost:3000";

const http = axios.create({
  baseURL: API_BASE,
  withCredentials: true,
  headers: { "Content-Type": "application/json" },
});

export async function login(payload) {
  const { data } = await http.post("/auth/login", payload);
  return data;
}

/**
 * Reset password (identity verification)
 * - role: "ETUDIANT" | "ENCADRANT" | "ADMIN"
 * - ETUDIANT: { email, code_etudiant, date_naissance }
 * - ENCADRANT/ADMIN: { email, nom, prenom }
 */
export async function verifyIdentity(payload) {
  const { data } = await http.post("/auth/forgot-password", payload);
  return data;
}

/**
 * confirm password change
 * - resetToken, newPassword
 */
export async function confirmReset(payload) {
  const { data } = await http.post("/auth/reset-password", payload);
  return data;
}
