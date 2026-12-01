import { ORIGEN_API } from "./api.js";

function cancelacion() {
  return new DOMException("La conexión se canceló.", "AbortError");
}

function esperar(ms, signal) {
  if (signal.aborted) return Promise.reject(cancelacion());
  return new Promise((resolve, reject) => {
    const cancelar = () => {
      clearTimeout(temporizador);
      reject(cancelacion());
    };
    const temporizador = setTimeout(() => {
      signal.removeEventListener("abort", cancelar);
      resolve();
    }, ms);
    signal.addEventListener("abort", cancelar, { once: true });
  });
}

function noDisponible() {
  const error = new Error("El acceso está tardando más de lo esperado. Intenta entrar nuevamente en unos minutos.");
  error.estado = 503;
  return error;
}

async function comprobar(servicio, signal, limite) {
  while (Date.now() < limite) {
    if (signal.aborted) throw cancelacion();
    const peticion = new AbortController();
    const cancelar = () => peticion.abort();
    signal.addEventListener("abort", cancelar, { once: true });
    const temporizador = setTimeout(cancelar, Math.min(15000, limite - Date.now()));

    try {
      // El OpenAPI ya es público en el Gateway. No consultamos cuentas ni enviamos credenciales.
      const respuesta = await fetch(`${ORIGEN_API}/api-docs/${servicio}`, {
        headers: { Accept: "application/json" }, cache: "no-store", signal: peticion.signal,
      });
      const documento = await respuesta.json().catch(() => null);
      if (signal.aborted) throw cancelacion();
      // Render puede responder con una página HTML y estado 200 mientras arranca.
      if (respuesta.ok && typeof documento?.openapi === "string") return;
      if ([401, 403, 404].includes(respuesta.status)) {
        const error = noDisponible();
        error.noReintentar = true;
        throw error;
      }
    } catch (error) {
      if (signal.aborted) throw cancelacion();
      if (error.noReintentar) throw error;
    } finally {
      clearTimeout(temporizador);
      signal.removeEventListener("abort", cancelar);
    }

    if (Date.now() < limite) await esperar(Math.min(2000, limite - Date.now()), signal);
  }
  throw noDisponible();
}

export const disponibilidadApi = {
  async preparar(signal) {
    if (signal?.aborted) throw cancelacion();
    const control = new AbortController();
    const cancelar = () => control.abort();
    signal?.addEventListener("abort", cancelar, { once: true });
    try {
      const limite = Date.now() + 360000;
      await Promise.all(["auth", "usuarios"].map((servicio) => comprobar(servicio, control.signal, limite)));
    } finally {
      signal?.removeEventListener("abort", cancelar);
      control.abort();
    }
  },
};
