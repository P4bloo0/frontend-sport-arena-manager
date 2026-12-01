export const ORIGEN_API = (import.meta.env?.VITE_API_URL || "http://localhost:8080")
  .trim()
  .replace(/\/+$/, "");

const MENSAJES = {
  400: "Revisa los datos del formulario.",
  401: "Tu sesión venció. Vuelve a iniciar sesión.",
  403: "Tu rol no tiene permiso para esta acción.",
  404: "No encontramos el recurso solicitado.",
  409: "La operación no se puede realizar con el estado actual.",
  500: "El servidor tuvo un problema. Intenta nuevamente en unos minutos.",
};

export async function solicitar(ruta, {
  metodo = "GET", datos, token, signal, mensaje401,
} = {}) {
  const headers = { Accept: "application/json" };
  if (datos !== undefined) headers["Content-Type"] = "application/json";
  if (token) headers.Authorization = `Bearer ${token}`;

  let respuesta;
  try {
    respuesta = await fetch(`${ORIGEN_API}/api/v1/${ruta}`, {
      method: metodo,
      headers,
      body: datos === undefined ? undefined : JSON.stringify(datos),
      signal,
    });
  } catch (error) {
    if (signal?.aborted) throw error;
    throw new Error("No se pudo conectar con el backend. Revisa que el Gateway esté activo.");
  }

  const contenido = await respuesta.json().catch(() => null);
  if (respuesta.ok) return contenido;

  if (respuesta.status === 401 && token) {
    // El token identifica la peticion: un 401 atrasado no debe cerrar otra sesion.
    window.dispatchEvent(new CustomEvent("arena:sesion-invalida", { detail: { token } }));
  }

  const mensaje =
    (respuesta.status === 401 && mensaje401) ||
    contenido?.mensaje ||
    MENSAJES[respuesta.status] ||
    (respuesta.status >= 500 && MENSAJES[500]) ||
    `La solicitud falló (${respuesta.status}).`;
  const error = new Error(mensaje);
  error.estado = respuesta.status;
  error.campos = contenido?.errores ?? {};
  throw error;
}
