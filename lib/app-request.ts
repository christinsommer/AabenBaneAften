export async function appRequest(payload?: Record<string, unknown>) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 20000);
  try {
    // A full document navigation changes arrangement; each tab owns its URL.
    const query = typeof window === 'undefined' ? new URLSearchParams() : new URLSearchParams(window.location.search);
    const context = new URLSearchParams();
    for (const key of ['arrangement','eventId']) if(query.has(key))context.set(key,query.get(key)!);
    const response = await fetch(`/api/app${context.size?`?${context}`:''}`, {
      cache: "no-store",
      credentials: "same-origin",
      signal: controller.signal,
      ...(payload ? {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
      } : {}),
    });
    const data = await response.json().catch(() => {
      const ray = response.headers.get("cf-ray");
      const reference = ray ? ` Reference: ${ray}.` : "";
      throw new Error(`Serveren sendte et uventet svar (HTTP ${response.status}). Vent et øjeblik og prøv igen.${reference}`);
    }) as { authenticated?: boolean; error?: string; warning?: string; mfa?:{stage:'setup'|'verify';secret?:string;uri?:string}; recoveryCodes?:string[] };
    if (!response.ok) {
      if(response.status===401 && payload?.action!=='login' && typeof window!=='undefined')window.dispatchEvent(new Event('session-expired'));
      throw new Error(data?.error || "Kunne ikke kontakte serveren. Prøv igen.");
    }
    return data;
  } catch (error) {
    if (controller.signal.aborted) throw new Error("Serveren svarede ikke i tide. Prøv igen.");
    throw error;
  } finally {
    clearTimeout(timeout);
  }
}

export function requireLoginSession(data: { authenticated?: boolean }) {
  if (!data.authenticated) {
    throw new Error("Login kunne ikke bevares. Kontrollér, at cookies er tilladt for aabenbaneaften.dk, og prøv igen.");
  }
}
