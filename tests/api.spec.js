import { solicitar } from "../src/services/api.js";

describe("cliente de la API", () => {
  let evento;
  beforeEach(() => {
    evento = jasmine.createSpy("sesion invalida");
    window.addEventListener("arena:sesion-invalida", evento);
  });
  afterEach(() => window.removeEventListener("arena:sesion-invalida", evento));

  function respuesta(estado, contenido = null) {
    spyOn(globalThis, "fetch").and.resolveTo({
      ok: estado >= 200 && estado < 300, status: estado,
      json: async () => contenido,
    });
  }

  it("envia el Bearer y notifica un 401 con el token de esa peticion", async () => {
    respuesta(401);
    await expectAsync(solicitar("usuarios/me", { token: "rechazado" })).toBeRejectedWithError(/sesión venció/);
    expect(fetch.calls.mostRecent().args[1].headers.Authorization).toBe("Bearer rechazado");
    expect(evento.calls.mostRecent().args[0].detail.token).toBe("rechazado");
  });

  it("un login fallido no invalida una sesion existente", async () => {
    respuesta(401);
    await expectAsync(solicitar("auth/login", { metodo: "POST", datos: {} })).toBeRejected();
    expect(evento).not.toHaveBeenCalled();
  });

  it("un 403 informa el permiso y conserva la sesion", async () => {
    respuesta(403);
    await expectAsync(solicitar("juegos", { token: "jugador", metodo: "POST" })).toBeRejectedWithError(/rol no tiene permiso/);
    expect(evento).not.toHaveBeenCalled();
  });

  for (const [estado, texto] of [[400, /datos del formulario/], [404, /recurso solicitado/], [500, /servidor tuvo un problema/], [503, /servidor tuvo un problema/]]) {
    it(`traduce el error ${estado} cuando no hay JSON`, async () => {
      respuesta(estado);
      await expectAsync(solicitar("torneos")).toBeRejectedWithError(texto);
    });
  }
});
