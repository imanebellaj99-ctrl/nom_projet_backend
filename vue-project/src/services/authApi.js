const API_BASE = import.meta.env.VITE_API_BASE_URL || "http://127.0.0.1:3000";

async function request(path, { method = "GET", body, headers } = {}) {
  const res = await fetch(`${API_BASE}${path}`, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(headers || {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });

  const text = await res.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = null;
  }

  if (!res.ok) {
    const msg = data?.error || text || "Une erreur est survenue.";
    const err = new Error(msg);
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data;
}

export async function login(email, password) {
  return request("/auth/login", { method: "POST", body: { email, password } });
}

export async function requestPasswordReset(email) {
  return request("/auth/forgot-password", { method: "POST", body: { email } });
}

export async function resetPassword(token, password) {
  return request("/auth/reset-password", { method: "POST", body: { token, password } });
}
