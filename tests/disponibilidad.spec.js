import { disponibilidadApi } from "../src/services/disponibilidadApi.js";

function lista() {
  return { ok: true, status: 200, json: async () => ({ openapi: "3.1.0" }) };
}

async function continuar() {
  for (let i = 0; i < 12; i++) await Promise.resolve();
}

describe("preparación del acceso", () => {
  beforeEach(() => {
    jasmine.clock().install();
    jasmine.clock().mockDate(new Date("2026-12-01T12:00:00Z"));
  });
  afterEach(() => jasmine.clock().uninstall());

  it("despierta autenticación y usuarios en paralelo sin enviar datos de la cuenta", async () => {
    const pendientes = [];
    spyOn(globalThis, "fetch").and.callFake(() => new Promise((resolve) => pendientes.push(resolve)));
    const preparando = disponibilidadApi.preparar();
    expect(fetch.calls.count()).toBe(2);
    expect(fetch.calls.allArgs().map(([url]) => url.split("/").at(-1)).sort()).toEqual(["auth", "usuarios"]);
    for (const [, opciones] of fetch.calls.allArgs()) {
      expect(opciones.body).toBeUndefined();
      expect(opciones.headers.Authorization).toBeUndefined();
      expect(opciones.cache).toBe("no-store");
    }
    pendientes.forEach((resolve) => resolve(lista()));
    await preparando;
  });

  it("espera al servicio real si Render devuelve HTML con estado 200", async () => {
    let consultasAuth = 0;
    spyOn(globalThis, "fetch").and.callFake(async (url) => {
      if (url.endsWith("/auth") && consultasAuth++ === 0) {
        return { ok: true, status: 200, json: async () => { throw new SyntaxError("HTML de arranque"); } };
      }
      return lista();
    });
    let termino = false;
    const preparando = disponibilidadApi.preparar().then(() => { termino = true; });
    await continuar();
    expect(termino).toBeFalse();
    jasmine.clock().tick(2000);
    await preparando;
    expect(consultasAuth).toBe(2);
    expect(fetch.calls.count()).toBe(3);
  });

  it("cancela las dos consultas al salir de Acceso", async () => {
    const control = new AbortController();
    const solicitudes = [];
    spyOn(globalThis, "fetch").and.callFake((url, { signal }) => new Promise((resolve, reject) => {
      solicitudes.push(signal);
      signal.addEventListener("abort", () => reject(new DOMException("Cancelado", "AbortError")), { once: true });
    }));
    const preparando = disponibilidadApi.preparar(control.signal);
    const rechazo = expectAsync(preparando).toBeRejectedWith(jasmine.objectContaining({ name: "AbortError" }));
    control.abort();
    await rechazo;
    expect(solicitudes.every((signal) => signal.aborted)).toBeTrue();
    expect(fetch.calls.count()).toBe(2);
  });

  it("termina la espera y permite informar el problema si el backend no arranca", async () => {
    spyOn(globalThis, "fetch").and.callFake((url, { signal }) => new Promise((resolve, reject) => {
      signal.addEventListener("abort", () => reject(new DOMException("Sin respuesta", "AbortError")), { once: true });
    }));
    const preparando = disponibilidadApi.preparar();
    const rechazo = expectAsync(preparando).toBeRejectedWithError(/tardando más de lo esperado/);
    jasmine.clock().tick(360001);
    await rechazo;
  });

  it("no insiste cuando las rutas de preparación no están disponibles", async () => {
    spyOn(globalThis, "fetch").and.resolveTo({ ok: false, status: 404, json: async () => ({}) });
    await expectAsync(disponibilidadApi.preparar()).toBeRejectedWithError(/acceso está tardando/);
    expect(fetch.calls.count()).toBe(2);
  });
});
