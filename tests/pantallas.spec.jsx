// montamos la pantalla y probamos lo mismo que haría una persona
import React, { act, useState } from "react";
import { createRoot } from "react-dom/client";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import App from "../src/App.jsx";
import Acceso from "../src/pages/Acceso.jsx";
import Inscripcion from "../src/pages/Inscripcion.jsx";
import { authApi } from "../src/services/authApi.js";
import { disponibilidadApi } from "../src/services/disponibilidadApi.js";
import RutaProtegida from "../src/components/RutaProtegida.jsx";
import TarjetaTorneo from "../src/components/TarjetaTorneo.jsx";
import { TablaRanking, LlaveTorneo } from "../src/components/Tablas.jsx";
import FormularioInscripcion from "../src/components/FormularioInscripcion.jsx";
import Equipo from "../src/pages/Equipo.jsx";
import Perfil from "../src/pages/Perfil.jsx";
import { arenaService } from "../src/services/arenaService.js";
import { torneosApi } from "../src/services/torneosApi.js";
import { perfiles } from "../src/data/datos.js";
import { prepararDatos } from "./logica.spec.js";
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const perfil = perfiles.find((p) => p.id === "jugador-elegible");
describe("pantallas de la evaluación", () => {
  let contenedor, raiz, db;
  beforeEach(() => {
    spyOn(disponibilidadApi, "preparar").and.resolveTo();
    db = prepararDatos();
    db.torneos = db.torneos.map((torneo) => ({ ...torneo, cupoActual: 2 }));
    spyOn(torneosApi, "cargarCatalogo").and.callFake(async () => db);
    contenedor = document.createElement("div");
    document.body.appendChild(contenedor);
    raiz = createRoot(contenedor);
    spyOn(window, "scrollTo");
    spyOn(Storage.prototype, "setItem");
    spyOn(Storage.prototype, "getItem").and.returnValue(null);
  });
  afterEach(async () => {
    await act(async () => raiz.unmount());
    contenedor.remove();
  });
  const montar = async (elemento, ruta = "/index.html") => {
    await act(async () =>
      raiz.render(
        <MemoryRouter initialEntries={[ruta]}>{elemento}</MemoryRouter>,
      ),
    );
  };
  async function escribir(selector, valor) {
    const input = contenedor.querySelector(selector);
    await act(async () => {
      Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        "value",
      ).set.call(input, valor);
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
  }
  async function elegir(selector, valor) {
    await act(async () => {
      const select = contenedor.querySelector(selector);
      select.value = valor;
      select.dispatchEvent(new Event("change", { bubbles: true }));
    });
  }
  async function pulsar(selector) {
    await act(async () => contenedor.querySelector(selector).click());
  }
  function simularApiDeDetalle({ rankingFalla = false } = {}) {
    return spyOn(globalThis, "fetch").and.callFake(async (url) => {
      const ruta = new URL(url).pathname;
      const id = Number(ruta.split("/").at(-1));
      const partidas = db.partidas.filter((p) => p.torneoId === id);
      let datos;

      if (ruta.includes("/inscripciones/")) {
        datos = db.inscripciones.filter((i) => i.torneoId === id).map((i) => ({
          inscripcionId: i.id, equipoId: i.equipoId, jugadorId: i.jugadorId,
          estado: i.estado === "Aceptada" ? "CONFIRMADA" : i.estado.toUpperCase(),
          fechaInscripcion: i.fecha,
        }));
      } else if (ruta.includes("/partidas/")) {
        datos = partidas.map((p) => ({
          partidaId: p.id, participanteAId: p.localId, participanteBId: p.visitanteId,
          ronda: p.ronda, fechaHora: p.fechaHora, estado: p.estado.toUpperCase(),
        }));
      } else if (ruta.includes("/resultados/")) {
        datos = db.resultados.filter((r) => partidas.some((p) => p.id === r.partidaId)).map((r) => ({
          partidaId: r.partidaId, puntajeA: r.puntajeLocal, puntajeB: r.puntajeVisitante,
          estadoValidacion: r.validado ? "VALIDADO" : "PENDIENTE",
        }));
      } else if (ruta.includes("/rankings/")) {
        if (rankingFalla) return { ok: false, status: 503, json: async () => ({}) };
        datos = id === 5 ? [{
          rankingId: 10, participanteId: 1, posicion: 1, victorias: 2,
          derrotas: 0, diferencia: 5, puntos: 6,
        }] : [];
      } else if (ruta.endsWith("/premios")) {
        const torneoId = Number(ruta.split("/").at(-2));
        datos = db.premios.filter((p) => p.torneoId === torneoId).map((premio) =>
          torneoId === 5 && premio.posicion === 1
            ? { ...premio, participanteId: 1, tipoParticipante: "EQUIPO" }
            : premio);
      } else if (ruta.endsWith("/equipos")) {
        datos = db.equipos.map((e) => ({ equipoId: e.id, nombre: e.nombre }));
      } else if (ruta.endsWith("/usuarios/jugadores")) {
        datos = db.jugadores.map((j) => ({ usuarioId: j.id, nickname: j.apodo }));
      } else {
        throw new Error(`Ruta inesperada: ${ruta}`);
      }

      return { ok: true, json: async () => datos };
    });
  }

  function Formulario({ alInscribir }) {
    const [datos, setDatos] = useState({
      torneoId: "2",
      tipo: "equipo",
      participanteId: "7",
      correo: "prueba@example.com",
      seed: "",
      acepta: true,
    });
    return (
      <FormularioInscripcion
        db={db}
        perfil={perfil}
        datos={datos}
        setDatos={setDatos}
        onInscribir={alInscribir}
      />
    );
  }
  it("7. tarjeta muestra nombre, juego, estado y enlace original", async () => {
    await montar(
      <TarjetaTorneo torneo={db.torneos[0]} inscripciones={db.inscripciones} />,
    );
    for (const texto of [
      "Copa Oro del Invocador",
      "League of Legends",
      "Abierto",
    ])
      expect(contenedor.textContent).toContain(texto);
    expect(contenedor.querySelector("a").getAttribute("href")).toBe(
      "/detalle-torneo.html?id=1",
    );
  });
  it("8. ranking muestra las filas en el orden recibido", async () => {
    await montar(
      <TablaRanking
        filas={[
          { id: 2, nombre: "Sur", puntos: 6 },
          { id: 1, nombre: "Norte", puntos: 3 },
        ]}
      />,
    );
    const filas = [...contenedor.querySelectorAll("tbody tr")];
    expect(filas.length).toBe(2);
    expect(filas[0].textContent).toContain("Sur");
  });
  it("9. equipo incompleto bloquea el envío y no llama a la acción", async () => {
    db.equipos.find((e) => e.id === 7).integrantes = [{ jugadorId: 5 }];
    const guardar = jasmine.createSpy("guardar");
    await montar(<Formulario alInscribir={guardar} />);
    expect(contenedor.querySelector("button").disabled).toBeTrue();
    await act(async () =>
      contenedor
        .querySelector("form")
        .dispatchEvent(
          new Event("submit", { bubbles: true, cancelable: true }),
        ),
    );
    expect(guardar).not.toHaveBeenCalled();
    expect(contenedor.textContent).toContain("integrantes necesarios");
  });
  it("10. llave indica participante por definir", async () => {
    await montar(
      <LlaveTorneo
        partidas={[
          {
            id: 99,
            ronda: "Final",
            localId: 1,
            visitanteId: null,
            fechaHora: "2026-10-20 18:00",
          },
        ]}
        db={db}
      />,
    );
    expect(contenedor.textContent).toContain("Participante por definir");
  });
  it("un formulario correcto llama al manejador con los datos escritos", async () => {
    const guardar = jasmine.createSpy("guardar");
    await montar(<Formulario alInscribir={guardar} />);
    await escribir("#ins-seed", "16");
    await pulsar("button");
    expect(guardar).toHaveBeenCalledWith(
      jasmine.objectContaining({ seed: "16", participanteId: "7" }),
    );
  });
  it("seed fuera de rango desactiva la confirmación y muestra error al salir", async () => {
    await montar(<Formulario alInscribir={() => {}} />);
    await escribir("#ins-seed", "17");
    await act(async () =>
      contenedor
        .querySelector("#ins-seed")
        .dispatchEvent(new FocusEvent("focusout", { bubbles: true })),
    );
    expect(contenedor.querySelector("button").disabled).toBeTrue();
    expect(contenedor.textContent).toContain("entre 1 y 16");
  });
  const rutas = [
    ["/index.html", "Tu próxima victoria"],
    ["/torneos.html", "Explora los torneos"],
    ["/detalle-torneo.html?id=5", "Copa Del Vacio"],
    ["/inscripcion.html?id=2", "Iniciar sesión"],
    ["/equipos.html", "Iniciar sesión"],
    ["/perfil.html", "Iniciar sesión"],
  ];
  for (const [ruta, texto] of rutas)
    it("abre la vista " + ruta, async () => {
      spyOn(arenaService, "cargar").and.resolveTo(db);
      if (ruta.startsWith("/detalle-torneo.html")) simularApiDeDetalle();
      await montar(<App />, ruta);
      expect(contenedor.textContent).toContain(texto);
      expect(contenedor.querySelectorAll("main").length).toBe(1);
    });
  it("muestra datos competitivos y notificaciones reales del perfil", async () => {
    const datos = { exp: Math.floor(Date.now() / 1000) + 120, sub: "real",
      userId: 17, roles: ["JUGADOR"] };
    const jwt = `cabecera.${btoa(JSON.stringify(datos)).replace(/=+$/, "")}.firma`;
    const getItem = localStorage.getItem;
    getItem.withArgs("arena_sesion").and.returnValue(jwt);
    spyOn(arenaService, "cargar").and.rejectWith(new Error("demo no disponible"));
    const fetchPerfil = spyOn(globalThis, "fetch").and.callFake(async (url) => {
      const ruta = new URL(url).pathname.replace("/api/v1/", "");
      const respuestas = {
        "usuarios/me": { usuarioId: 17, nombre: "Cuenta real", email: "real@example.com",
          nickname: "real", rol: "JUGADOR", estado: "ACTIVO" },
        "notificaciones/me": [
          { notificacionId: 1, mensaje: "Inscripción confirmada", fecha: "2026-11-20T12:00:00", estado: "ACTIVA" },
          { notificacionId: 2, mensaje: "Ganaste un trofeo", fecha: "2026-11-22T12:00:00", estado: "ACTIVA" },
          { notificacionId: 3, mensaje: "Aviso archivado", fecha: "2026-11-23T12:00:00", estado: "ARCHIVADA" },
        ],
        "equipos/mis": [{ equipoId: 31, nombre: "Equipo competitivo", capitanId: 17, estado: true }],
        "inscripciones/jugador/17": [],
        "inscripciones/equipo/31": [{ inscripcionId: 2, torneoId: 81, equipoId: 31,
          estado: "CONFIRMADA", fechaInscripcion: "2026-11-23T12:00:00" }],
        "torneos": [{ torneoId: 81, nombre: "Copa competitiva" }],
        "rankings/torneo/81": [
          { participanteId: 31, victorias: 2, derrotas: 1 },
          { participanteId: 32, victorias: 9, derrotas: 4 },
        ],
        "sanciones/usuario/17": [{ sancionId: 1, motivo: "Sanción del torneo", estado: "ACTIVA",
          fechaInicio: "2000-01-01T12:00:00", fechaFin: "2099-12-31T12:00:00" }],
      };
      if (!Object.hasOwn(respuestas, ruta)) throw new Error(`Petición inesperada: ${ruta}`);
      return { ok: true, json: async () => respuestas[ruta] };
    });

    await montar(<App />, "/perfil.html");
    expect(fetchPerfil).toHaveBeenCalledWith(jasmine.stringMatching(/\/api\/v1\/usuarios\/me$/),
      jasmine.objectContaining({
        headers: jasmine.objectContaining({ Authorization: `Bearer ${jwt}` }),
      }));
    expect(contenedor.textContent).toContain("real@example.com");
    expect(fetchPerfil).toHaveBeenCalledWith(jasmine.stringMatching(/\/api\/v1\/notificaciones\/me$/),
      jasmine.objectContaining({ headers: jasmine.objectContaining({ Authorization: `Bearer ${jwt}` }) }));
    expect([...contenedor.querySelectorAll('[aria-labelledby="perfil-notificaciones"] .list-group-item p')]
      .map((aviso) => aviso.textContent))
      .toEqual(["Ganaste un trofeo", "Inscripción confirmada"]);
    expect(contenedor.textContent).toContain("Equipo competitivo");
    expect(contenedor.textContent).toContain("Copa competitiva");
    expect(contenedor.querySelector('[aria-labelledby="perfil-historial"] .ficha-datos').textContent)
      .toBe("Partidas ganadas2Partidas perdidas1Torneos jugados1");
    expect(contenedor.querySelector('[aria-labelledby="perfil-sanciones"]').textContent)
      .toContain("Sanción del torneoVigente");

    await act(async () => {
      getItem.withArgs("arena_sesion").and.returnValue(null);
      window.dispatchEvent(new StorageEvent("storage", { key: "arena_sesion" }));
    });
    expect(contenedor.textContent).toContain("Iniciar sesión");
    expect(contenedor.textContent).not.toContain("real@example.com");
    expect(contenedor.textContent).not.toContain("Ganaste un trofeo");
  });

  it("el guard bloquea un rol sin permiso y admite un rol autorizado", async () => {
    const vista = (roles) => (
      <RutaProtegida sesion={{ roles }} roles={["ADMINISTRADOR"]}>
        <h1>Administración</h1>
      </RutaProtegida>
    );
    await montar(vista(["ORGANIZADOR"]));
    expect(contenedor.textContent).toContain("Acceso restringido");

    await montar(vista(["ADMINISTRADOR"]));
    expect(contenedor.textContent).toContain("Administración");
  });

  it("reserva el enlace y la ruta de Administración para administradores", async () => {
    const datos = { exp: Math.floor(Date.now() / 1000) + 120, sub: "jugador",
      userId: 7, roles: ["JUGADOR"] };
    const jwt = `cabecera.${btoa(JSON.stringify(datos)).replace(/=+$/, "")}.firma`;
    localStorage.getItem.withArgs("arena_sesion").and.returnValue(jwt);
    const fetchApi = spyOn(globalThis, "fetch");
    await montar(<App />, "/administracion.html");
    expect(contenedor.textContent).toContain("Acceso restringido");
    expect(contenedor.querySelector('nav a[href="/administracion.html"]')).toBeNull();
    expect(fetchApi).not.toHaveBeenCalled();
  });

  it("gestiona juegos, torneos y premios con las credenciales de administrador", async () => {
    const datos = { exp: Math.floor(Date.now() / 1000) + 120, sub: "admin",
      userId: 7, roles: ["ADMINISTRADOR"] };
    const jwt = `cabecera.${btoa(JSON.stringify(datos)).replace(/=+$/, "")}.firma`;
    localStorage.getItem.withArgs("arena_sesion").and.returnValue(jwt);
    const juego = { juegoId: 9, nombre: "Valorant", genero: "FPS", modalidad: "5v5", jugadoresPorEquipo: 5, estado: true };
    let torneo = { torneoId: 81, nombre: "Copa real", juegoId: 9, estado: "BORRADOR" };
    spyOn(globalThis, "fetch").and.callFake(async (url, peticion) => {
      const { pathname, search } = new URL(url);
      const ruta = pathname.replace("/api/v1/", "") + search;
      const { method, body, headers } = peticion;
      if (method !== "GET" || ruta.endsWith("configuracion")) {
        expect(headers.Authorization).toBe(`Bearer ${jwt}`);
      }
      let respuesta;
      if (method === "GET" && ["juegos", "torneos", "torneos/81/premios/configuracion",
        "equipos", "usuarios/jugadores", "sanciones"].includes(ruta)) {
        respuesta = [];
      } else if (method === "POST" && ruta === "juegos") {
        expect(JSON.parse(body).jugadoresPorEquipo).toBe(5);
        respuesta = juego;
      } else if (method === "POST" && ruta === "torneos") {
        expect(JSON.parse(body)).toEqual(jasmine.objectContaining({ juegoId: 9, cupoMaximo: 8 }));
        torneo = { ...JSON.parse(body), ...torneo };
        respuesta = torneo;
      } else if (method === "PUT" && ruta === "torneos/81/estado?nuevo=ABIERTO") {
        torneo = { ...torneo, estado: "ABIERTO" };
        respuesta = torneo;
      } else if (method === "PUT" && ruta === "torneos/81") {
        expect(JSON.parse(body)).toEqual(jasmine.objectContaining({ nombre: "Copa editada", modalidad: "5v5" }));
        respuesta = { ...torneo, ...JSON.parse(body) };
      } else if (method === "POST" && ruta === "torneos/81/premios") {
        expect(JSON.parse(body)).toEqual({ posicion: 1, descripcion: "Trofeo" });
        respuesta = JSON.parse(body);
      } else {
        throw new Error(`Petición inesperada: ${method} ${ruta}`);
      }
      return { ok: true, json: async () => respuesta };
    });
    const boton = async (texto) => act(async () => {
      [...contenedor.querySelectorAll("button")].find((b) => b.textContent === texto).click();
    });

    await montar(<App />, "/administracion.html");
    expect(contenedor.querySelector('nav a[href="/administracion.html"]')).not.toBeNull();
    expect(Array.from(contenedor.querySelector("#admin-juego-sugerido").options, ({ value }) => value))
      .toEqual(["", "Valorant", "CS:GO", "Minecraft", "Rocket League", "League of Legends", "Brawl Stars", "Dota 2", "Fortnite"]);
    await elegir("#admin-juego-sugerido", "Valorant");
    expect(contenedor.querySelector("#admin-nombre").value).toBe("Valorant");
    expect(contenedor.querySelector("#admin-genero").value).toBe("FPS");
    expect(contenedor.querySelector("#admin-modalidad").value).toBe("5v5");
    await boton("Guardar juego");
    expect(contenedor.textContent).toContain("Juego guardado.");

    await boton("Torneos");
    await escribir("#admin-nombre", "Copa real");
    await elegir("#admin-juegoId", "9");
    await escribir("#admin-modalidad", "5v5");
    await escribir("#admin-cupoMaximo", "8");
    await escribir("#admin-fechaCierreInscripcion", "2099-12-01T12:00");
    await escribir("#admin-fechaInicio", "2099-12-02T12:00");
    await escribir("#admin-fechaFin", "2099-12-03T12:00");
    await boton("Guardar torneo");
    await boton("Abrir inscripciones");
    expect(contenedor.textContent).toContain("Estado: ABIERTO");
    expect(contenedor.querySelector("#admin-modalidad").disabled).toBeTrue();
    await escribir("#admin-nombre", "Copa editada");
    await boton("Guardar torneo");

    await boton("Premios");
    await elegir("#admin-torneo", "81");
    await escribir("#admin-posicion", "1");
    await escribir("#admin-descripcion", "Trofeo");
    await boton("Guardar premio");
    expect(contenedor.querySelector(".list-group").textContent).toContain("Trofeo");
    await pulsar('a[href="/organizacion.html?seccion=sanciones"]');
    expect(contenedor.textContent).toContain("Sanciones registradas");
  });

  it("bloquea el panel de Organización para un jugador", async () => {
    const datos = { exp: Math.floor(Date.now() / 1000) + 120, sub: "jugador",
      userId: 7, roles: ["JUGADOR"] };
    const jwt = `cabecera.${btoa(JSON.stringify(datos)).replace(/=+$/, "")}.firma`;
    localStorage.getItem.withArgs("arena_sesion").and.returnValue(jwt);
    const fetchApi = spyOn(globalThis, "fetch");

    await montar(<App />, "/organizacion.html");
    expect(contenedor.textContent).toContain("Acceso restringido");
    expect(contenedor.querySelector('nav a[href="/organizacion.html"]')).toBeNull();
    expect(fetchApi).not.toHaveBeenCalled();
  });

  it("confirma inscripciones y registra y cierra sanciones como organizador", async () => {
    const datos = { exp: Math.floor(Date.now() / 1000) + 120, sub: "organizador",
      userId: 7, roles: ["ORGANIZADOR"] };
    const jwt = `cabecera.${btoa(JSON.stringify(datos)).replace(/=+$/, "")}.firma`;
    localStorage.getItem.withArgs("arena_sesion").and.returnValue(jwt);
    spyOn(window, "confirm").and.returnValue(true);
    const inscripcion = { inscripcionId: 21, torneoId: 2, equipoId: 31, estado: "PENDIENTE" };
    let sancion;
    spyOn(globalThis, "fetch").and.callFake(async (url, peticion) => {
      const { pathname, search } = new URL(url);
      const ruta = pathname.replace("/api/v1/", "") + search;
      const { method, body, headers } = peticion;
      if (ruta.startsWith("inscripciones") || ruta.startsWith("sanciones")) {
        expect(headers.Authorization).toBe(`Bearer ${jwt}`);
      }
      const lecturas = {
        equipos: [{ equipoId: 31, nombre: "Equipo real" }],
        "usuarios/jugadores": [{ usuarioId: 19, nickname: "ArenaPlayer" }],
        "inscripciones/torneo/2": [inscripcion],
        sanciones: [],
      };
      let respuesta;
      if (method === "GET" && Object.hasOwn(lecturas, ruta)) {
        respuesta = lecturas[ruta];
      } else if (method === "PUT" && ruta === "inscripciones/21/estado?nuevoEstado=CONFIRMADA") {
        respuesta = { ...inscripcion, estado: "CONFIRMADA" };
      } else if (method === "POST" && ruta === "sanciones") {
        const solicitud = JSON.parse(body);
        expect(solicitud).toEqual(jasmine.objectContaining({ usuarioId: 19, equipoId: null, severidad: "MEDIA" }));
        sancion = { ...solicitud, sancionId: 42, estado: "ACTIVA" };
        respuesta = sancion;
      } else if (method === "PUT" && ruta === "sanciones/42") {
        const solicitud = JSON.parse(body);
        expect(solicitud.fechaInicio).toBe(sancion.fechaInicio);
        expect(solicitud.motivo).toBe("Motivo actualizado");
        sancion = { ...sancion, ...solicitud };
        respuesta = sancion;
      } else if (method === "DELETE" && ruta === "sanciones/42") {
        respuesta = { ...sancion, estado: "CERRADA" };
      } else {
        throw new Error(`Petición inesperada: ${method} ${ruta}`);
      }
      return { ok: true, json: async () => respuesta };
    });
    const boton = async (texto) => act(async () => {
      [...contenedor.querySelectorAll("button")].find((b) => b.textContent === texto).click();
    });
    const setMotivo = async (texto) => act(async () => {
      const campo = contenedor.querySelector("#org-motivo");
      campo.value = texto;
      campo.dispatchEvent(new Event("input", { bubbles: true }));
    });

    await montar(<App />, "/organizacion.html");
    expect(contenedor.querySelector('nav a[href="/organizacion.html"]')).not.toBeNull();
    expect(contenedor.querySelector('nav a[href="/administracion.html"]')).toBeNull();
    await elegir("#org-torneo", "2");
    expect(contenedor.querySelector("tbody").textContent).toContain("Equipo real");
    await boton("Confirmar");
    expect(contenedor.querySelector("tbody").textContent).toContain("CONFIRMADA");

    await boton("Sanciones");
    await elegir("#org-jugador", "19");
    await escribir("#org-inicio", "2099-12-01T12:00");
    await escribir("#org-fin", "2099-12-03T12:00");
    await setMotivo("Conducta antideportiva");
    await boton("Guardar sanción");
    expect(contenedor.querySelector(".list-group").textContent).toContain("ArenaPlayer");
    await boton("Editar");
    expect(contenedor.querySelector("#org-inicio")).toBeNull();
    await setMotivo("Motivo actualizado");
    await boton("Guardar sanción");
    expect(contenedor.querySelector(".list-group").textContent).toContain("Motivo actualizado");
    await boton("Cerrar sanción");
    expect(contenedor.querySelector(".list-group").textContent).toContain("CERRADA");
  });

  it("programa una partida con inscritos confirmados y publica solo resultados validados", async () => {
    const datos = { exp: Math.floor(Date.now() / 1000) + 120, sub: "organizador",
      userId: 7, roles: ["ORGANIZADOR"] };
    const jwt = `cabecera.${btoa(JSON.stringify(datos)).replace(/=+$/, "")}.firma`;
    localStorage.getItem.withArgs("arena_sesion").and.returnValue(jwt);
    torneosApi.cargarCatalogo.and.resolveTo({ torneos: [
      { id: 91, nombre: "Copa real", estado: "En curso", modalidad: "Individual" },
    ] });
    const inscripciones = [
      { inscripcionId: 1, jugadorId: 11, estado: "CONFIRMADA" },
      { inscripcionId: 2, jugadorId: 12, estado: "CONFIRMADA" },
      { inscripcionId: 3, jugadorId: 13, estado: "PENDIENTE" },
    ];
    let partida, resultado;
    spyOn(globalThis, "fetch").and.callFake(async (url, peticion) => {
      const { pathname, search } = new URL(url);
      const ruta = pathname.replace("/api/v1/", "") + search;
      const { method, body, headers } = peticion;
      if (method !== "GET") expect(headers.Authorization).toBe(`Bearer ${jwt}`);
      const lecturas = {
        equipos: [],
        "usuarios/jugadores": [
          { usuarioId: 11, nickname: "Local" }, { usuarioId: 12, nickname: "Visita" },
        ],
        "inscripciones/torneo/91": inscripciones,
        "partidas/torneo/91": partida ? [partida] : [],
        "resultados/torneo/91": resultado ? [resultado] : [],
        "rankings/torneo/91": resultado?.estadoValidacion === "VALIDADO" ? [{
          rankingId: 4, participanteId: 11, posicion: 1,
          puntos: 3, victorias: 1, derrotas: 0, diferencia: 2,
        }] : [],
        "torneos/91/premios": [],
      };
      let respuesta;
      if (method === "GET" && Object.hasOwn(lecturas, ruta)) {
        respuesta = lecturas[ruta];
      } else if (method === "POST" && ruta === "partidas") {
        expect(JSON.parse(body)).toEqual({
          torneoId: 91, participanteAId: 11, participanteBId: 12, ronda: "Final", fechaHora: null,
        });
        partida = { ...JSON.parse(body), partidaId: 71, estado: "PROGRAMADA" };
        respuesta = partida;
      } else if (method === "PATCH" && ruta === "partidas/71/estado?nuevo=EN_CURSO") {
        partida = { ...partida, estado: "EN_CURSO" };
        respuesta = partida;
      } else if (method === "PATCH" && ruta === "partidas/71/estado?nuevo=FINALIZADA") {
        partida = { ...partida, estado: "FINALIZADA" };
        respuesta = partida;
      } else if (method === "POST" && ruta === "resultados") {
        expect(JSON.parse(body)).toEqual({ partidaId: 71, ganadorId: 11, puntajeA: 2, puntajeB: 0 });
        resultado = { ...JSON.parse(body), resultadoId: 51, estadoValidacion: "PENDIENTE" };
        respuesta = resultado;
      } else if (method === "PATCH" && ruta === "resultados/51/validar") {
        resultado = { ...resultado, estadoValidacion: "VALIDADO" };
        respuesta = resultado;
      } else if (method === "PATCH" && ruta === "resultados/51/anular") {
        expect(JSON.parse(body)).toEqual({ justificacion: "Marcador incorrecto" });
        resultado = { ...resultado, estadoValidacion: "ANULADO", justificacionAnulacion: "Marcador incorrecto" };
        respuesta = resultado;
      } else if (method === "PUT" && ruta === "resultados/51") {
        expect(JSON.parse(body)).toEqual({ partidaId: 71, ganadorId: 11, puntajeA: 3, puntajeB: 0 });
        resultado = { ...resultado, ...JSON.parse(body), estadoValidacion: "PENDIENTE", justificacionAnulacion: null };
        respuesta = resultado;
      } else {
        throw new Error(`Petición inesperada: ${method} ${ruta}`);
      }
      return { ok: true, json: async () => respuesta };
    });
    const boton = async (texto) => act(async () => {
      [...contenedor.querySelectorAll("button")].find((b) => b.textContent === texto).click();
    });

    await montar(<App />, "/organizacion.html");
    await boton("Partidas y resultados");
    await elegir("#part-torneo", "91");
    expect([...contenedor.querySelector("#part-participanteAId").options].map((o) => o.value))
      .toEqual(["", "11", "12"]);
    await elegir("#part-participanteAId", "11");
    await elegir("#part-participanteBId", "12");
    await escribir("#part-ronda", "Final");
    await boton("Guardar partida");
    expect(contenedor.textContent).toContain("PROGRAMADA");
    await boton("Iniciar partida");
    await elegir("#part-ganadorId", "11");
    await escribir("#part-puntajeA", "2");
    await escribir("#part-puntajeB", "0");
    await boton("Guardar resultado");
    expect((await torneosApi.cargarDetalle(91)).resultados).toEqual([]);

    await boton("Validar resultado");
    const publicado = await torneosApi.cargarDetalle(91);
    expect(publicado.resultados[0].puntajeLocal).toBe(2);
    expect(publicado.ranking[0].nombre).toBe("Local");

    await boton("Finalizar partida");
    await boton("Anular resultado");
    await act(async () => {
      contenedor.querySelector("#part-justificacion").value = "Marcador incorrecto";
    });
    await boton("Confirmar anulación");
    expect(contenedor.textContent).toContain("ANULADO");
    expect((await torneosApi.cargarDetalle(91)).resultados).toEqual([]);

    await escribir("#part-puntajeA", "3");
    await boton("Guardar corrección");
    expect(contenedor.textContent).toContain("PENDIENTE");
    expect((await torneosApi.cargarDetalle(91)).resultados).toEqual([]);
    await boton("Validar resultado");
    expect((await torneosApi.cargarDetalle(91)).resultados[0].puntajeLocal).toBe(3);
  });

  it("abre Acceso aunque falle la carga de datos de prueba", async () => {
    spyOn(arenaService, "cargar").and.rejectWith(new Error("fallo simulado"));
    await montar(<App />, "/acceso.html");

    expect(contenedor.querySelector("h1")?.textContent).toBe("Iniciar sesión");
    expect(contenedor.querySelector("#acceso-nickname")).not.toBeNull();
    expect(document.title).toBe("eSports Arena Manager | Acceso");
  });

  it("espera a los servicios antes de enviar las credenciales y muestra el progreso", async () => {
    let responder;
    disponibilidadApi.preparar.and.returnValue(new Promise((resolve) => { responder = resolve; }));
    const ingresar = spyOn(authApi, "ingresar").and.resolveTo({ token: "sesion-prueba" });
    const iniciar = jasmine.createSpy("iniciar sesión");
    await montar(<Acceso iniciarSesion={iniciar} />, "/acceso.html");
    await escribir("#acceso-nickname", "administrador");
    await escribir("#acceso-password", "clave-de-prueba");
    await pulsar('form button[type="submit"]');

    expect(contenedor.querySelector('[role="status"]').textContent).toContain("Preparando el acceso");
    expect(contenedor.querySelector('button[type="submit"]').disabled).toBeTrue();
    expect(ingresar).not.toHaveBeenCalled();
    expect(disponibilidadApi.preparar.calls.count()).toBe(1);

    await act(async () => responder());
    expect(ingresar).toHaveBeenCalledWith({ nickname: "administrador", password: "clave-de-prueba" }, jasmine.any(AbortSignal));
    expect(iniciar).toHaveBeenCalledWith("sesion-prueba");
    expect(contenedor.querySelector('button[type="submit"]').disabled).toBeFalse();
  });

  it("conserva el formulario para reintentar si los servicios no arrancan", async () => {
    disponibilidadApi.preparar.and.rejectWith(new Error("No se pudo preparar el acceso."));
    const ingresar = spyOn(authApi, "ingresar");
    await montar(<Acceso />, "/acceso.html");
    await escribir("#acceso-nickname", "administrador");
    await escribir("#acceso-password", "clave-de-prueba");
    await pulsar('form button[type="submit"]');
    expect(contenedor.querySelector('[role="alert"]').textContent).toContain("No se pudo preparar");
    expect(contenedor.querySelector('button[type="submit"]').disabled).toBeFalse();
    expect(contenedor.querySelector("#acceso-nickname").value).toBe("administrador");
    expect(ingresar).not.toHaveBeenCalled();
  });

  it("no envía las credenciales si se abandona la página durante la preparación", async () => {
    let responder;
    disponibilidadApi.preparar.and.returnValue(new Promise((resolve) => { responder = resolve; }));
    const ingresar = spyOn(authApi, "ingresar");
    const iniciar = jasmine.createSpy("iniciar sesión");
    await montar(<Acceso iniciarSesion={iniciar} />, "/acceso.html");
    await escribir("#acceso-nickname", "administrador");
    await escribir("#acceso-password", "clave-de-prueba");
    await pulsar('form button[type="submit"]');
    const signal = disponibilidadApi.preparar.calls.mostRecent().args[0];
    await montar(<p>Otra página</p>, "/acceso.html");
    await act(async () => responder());
    expect(signal.aborted).toBeTrue();
    expect(ingresar).not.toHaveBeenCalled();
    expect(iniciar).not.toHaveBeenCalled();
  });

  it("muestra y oculta la contraseña sin borrarla ni enviar el formulario", async () => {
    const ingresar = spyOn(authApi, "ingresar");
    await montar(<App />, "/acceso.html");
    const contrasena = () => contenedor.querySelector("#acceso-password");
    const ver = 'button[aria-label="Mostrar contraseña"]';
    const ocultar = 'button[aria-label="Ocultar contraseña"]';

    await escribir("#acceso-nickname", "jugador-prueba");
    await escribir("#acceso-password", "clave123");
    expect(contrasena().type).toBe("password");
    await pulsar(ver);
    expect(contrasena().type).toBe("text");
    expect(contrasena().value).toBe("clave123");
    await pulsar(ocultar);
    expect(contrasena().type).toBe("password");
    expect(contrasena().value).toBe("clave123");
    expect(ingresar).not.toHaveBeenCalled();

    await pulsar(ver);
    await pulsar('form > button[type="button"]');
    expect(contrasena().type).toBe("password");
    expect(contrasena().autocomplete).toBe("new-password");
    await pulsar(ver);
    expect(contrasena().type).toBe("text");
  });

  for (const formato of ["actual", "anterior"]) {
    it(`marca el correo repetido en Registro con la respuesta ${formato}`, async () => {
      const correo = "ya-registrado@example.test";
      const aviso = "Este correo ya está registrado. Inicia sesión o usa otro correo.";
      const contenido = formato === "actual"
        ? { mensaje: "Revisa los datos del formulario.", errores: { email: aviso } }
        : { mensaje: `el email '${correo}' ya esta registrado` };
      const registro = spyOn(globalThis, "fetch").and.resolveTo({
        ok: false,
        status: formato === "actual" ? 409 : 400,
        json: async () => contenido,
      });

      await montar(<App />, "/acceso.html");
      await pulsar('form > button[type="button"]');
      await escribir("#acceso-nombre", "Persona de prueba");
      await escribir("#acceso-email", correo);
      await escribir("#acceso-nickname", "jugador-prueba");
      await escribir("#acceso-password", "clave123");
      await pulsar('form button[type="submit"]');

      expect(registro).toHaveBeenCalledWith(jasmine.stringMatching(/\/api\/v1\/auth\/register$/),
        jasmine.objectContaining({ method: "POST" }));
      expect(contenedor.querySelector("#acceso-email").getAttribute("aria-invalid")).toBe("true");
      expect(contenedor.querySelector("#acceso-email-error").textContent).toBe(aviso);
      expect(contenedor.textContent).not.toContain(correo);

      await escribir("#acceso-email", "otro@example.test");
      expect(contenedor.querySelector("#acceso-email").getAttribute("aria-invalid")).toBe("false");
      expect(contenedor.querySelector("#acceso-nombre").value).toBe("Persona de prueba");
      await pulsar('form > button[type="button"]');
      expect(contenedor.querySelector("h1").textContent).toBe("Iniciar sesión");
    });
  }
  it("inicio conserva la imagen original con descripción y el video local", async () => {
    spyOn(arenaService, "cargar").and.resolveTo(db);
    await montar(<App />);
    expect(contenedor.querySelector(".imagen-hero").alt).toContain("Jugadores");
    expect(contenedor.querySelector(".lista-cierres").textContent).toContain("Arena Táctica De Peru");
    expect(contenedor.querySelector("source").getAttribute("src")).toBe(
      "/assets/video/esports.mp4",
    );
  });
  it("catálogo busca, limpia y avisa de fechas invertidas", async () => {
    spyOn(arenaService, "cargar").and.resolveTo(db);
    await montar(<App />, "/torneos.html");
    expect(contenedor.querySelector(".tarjeta-torneo a").getAttribute("href"))
      .toBe("/detalle-torneo.html?id=1");
    await escribir("#buscador", "no existe");
    expect(contenedor.textContent).toContain("No encontramos torneos");
    await pulsar('button[type="button"]');
    expect(contenedor.querySelectorAll(".tarjeta-torneo").length).toBe(6);
    await escribir("#fecha-inicio", "2026-10-20");
    await escribir("#fecha-fin", "2026-10-01");
    expect(contenedor.textContent).toContain("posterior");
  });
  it("abre desde Inicio un torneo de la API ajeno a la demostración", async () => {
    torneosApi.cargarCatalogo.and.callThrough();
    spyOn(arenaService, "cargar").and.rejectWith(new Error("demo no disponible"));
    const respuestas = {
      "/api/v1/torneos": [{
        torneoId: 81, nombre: "Copa real", juegoId: 11,
        modalidad: "ELIMINACION_DIRECTA", estado: "ABIERTO",
        fechaCierreInscripcion: "2099-12-31T23:59:00", cupoActual: 1, cupoMaximo: 8,
      }],
      "/api/v1/juegos": [{ juegoId: 11, nombre: "Valorant", estado: true }],
      "/api/v1/inscripciones/torneo/81": [{
        inscripcionId: 51, jugadorId: 9, estado: "CONFIRMADA",
        fechaInscripcion: "2099-12-01T15:00:00",
      }],
      "/api/v1/partidas/torneo/81": [],
      "/api/v1/resultados/torneo/81": [],
      "/api/v1/rankings/torneo/81": [],
      "/api/v1/torneos/81/premios": [],
      "/api/v1/usuarios/jugadores": [{ usuarioId: 9, nickname: "ArenaPlayer" }],
    };
    spyOn(globalThis, "fetch").and.callFake(async (url) => {
      const ruta = new URL(url).pathname;
      return { ok: Object.hasOwn(respuestas, ruta), json: async () => respuestas[ruta] };
    });

    await montar(<App />);
    expect(contenedor.querySelector(".tarjeta-torneo").textContent).toContain("Copa real");
    await pulsar(".tarjeta-torneo a");
    expect(contenedor.querySelector(".detalle-encabezado h2").textContent).toBe("Copa real");
    expect(contenedor.querySelector(".detalle-encabezado a").getAttribute("href")).toBe("/inscripcion.html?id=81");
    expect(contenedor.querySelector(".ficha-datos").textContent).toContain("1 / 8");
    expect(contenedor.querySelector(".detalle-torneo tbody").textContent).toContain("ArenaPlayer");
  });

  it("detalle muestra resultados, premios y cambia el torneo por el selector", async () => {
    spyOn(arenaService, "cargar").and.resolveTo(db);
    simularApiDeDetalle();
    await montar(<App />, "/detalle-torneo.html?id=5");
    const primerPremio = contenedor.querySelector(".detalle-torneo section:last-of-type li");
    expect(primerPremio.textContent).toContain("1.000 USD");
    expect(primerPremio.textContent).toContain("Los Salchipapas");
    expect(contenedor.querySelector(".detalle-torneo .ficha-datos").textContent).toContain("2 /");
    expect(contenedor.querySelector(".detalle-torneo .tabla tbody").textContent).toContain("Confirmada");
    expect(contenedor.querySelector(".detalle-torneo section:nth-last-of-type(2) tbody").textContent).toContain("Los Salchipapas");
    await elegir("#selector-torneo", "2");
    expect(contenedor.textContent).toContain("Arena Táctica De Peru");
    expect(contenedor.textContent).not.toContain("1.000 USD");
  });

  it("mantiene participantes, calendario y premios visibles si falla el ranking", async () => {
    spyOn(arenaService, "cargar").and.resolveTo(db);
    simularApiDeDetalle({ rankingFalla: true });
    await montar(<App />, "/detalle-torneo.html?id=5");

    expect(contenedor.querySelector(".detalle-torneo .tabla tbody").textContent).toContain("Los Salchipapas");
    expect(contenedor.querySelectorAll("#calendario-visible tbody tr").length).toBe(3);
    expect(contenedor.textContent).toContain("No se pudo cargar la tabla de posiciones.");
    expect(contenedor.querySelector(".detalle-torneo section:last-of-type li").textContent).toContain("1.000 USD");
  });
  it("filtra calendario y llave por ronda y reinicia al cambiar de torneo", async () => {
    spyOn(arenaService, "cargar").and.resolveTo(db);
    simularApiDeDetalle();
    await montar(<App />, "/detalle-torneo.html?id=5");
    expect(contenedor.querySelectorAll("#calendario-visible tbody tr").length).toBe(3);
    await elegir("#selector-ronda", "Final");
    expect(contenedor.querySelectorAll("#calendario-visible tbody tr").length).toBe(1);
    expect(contenedor.querySelectorAll("#llave-visible .llave-cruce").length).toBe(1);
    expect(contenedor.querySelector("#calendario-visible").textContent).toContain("3 - 1");
    expect(contenedor.querySelector("#calendario-visible").textContent).not.toContain("Semifinal");
    await elegir("#selector-ronda", "");
    expect(contenedor.querySelectorAll("#calendario-visible tbody tr").length).toBe(3);
    await elegir("#selector-ronda", "Final");
    await elegir("#selector-torneo", "3");
    expect(contenedor.querySelector("#selector-ronda").value).toBe("");
    expect(contenedor.querySelectorAll("#calendario-visible tbody tr").length).toBe(2);
    await elegir("#selector-ronda", "Ronda 2");
    expect(contenedor.querySelector("#calendario-visible").textContent).toContain("Participante por definir");
    expect(contenedor.querySelector("#calendario-visible").textContent).toContain("Por definir");
  });
  it("muestra el calendario vacío sin selector si no hay partidas", async () => {
    spyOn(arenaService, "cargar").and.resolveTo(db);
    simularApiDeDetalle();
    await montar(<App />, "/detalle-torneo.html?id=2");
    expect(contenedor.querySelector("#selector-ronda")).toBeNull();
    expect(contenedor.querySelector("#calendario-visible").textContent).toContain("No hay partidas programadas");
  });
  it("un torneo inexistente muestra un aviso", async () => {
    spyOn(arenaService, "cargar").and.resolveTo(db);
    await montar(<App />, "/detalle-torneo.html?id=999");
    expect(contenedor.textContent).toContain("El torneo no existe");
  });
  it("avisa que el catálogo de inscripción está vacío y ofrece volver a Torneos", async () => {
    torneosApi.cargarCatalogo.and.resolveTo({ torneos: [], juegos: [] });
    await montar(<Inscripcion sesion={{ userId: 17, nickname: "jugador" }} />, "/inscripcion.html");

    expect(contenedor.querySelector("#ins-torneo")).toBeNull();
    expect(contenedor.textContent).toContain("No hay torneos disponibles para inscribirte.");
    expect(contenedor.querySelector('main a[href="/torneos.html"]')).not.toBeNull();
  });

  it("solo ofrece torneos en los que todavía se puede inscribir", async () => {
    const abierto = {
      id: 21, nombre: "Copa abierta", estado: "Abierto", modalidad: "Individual",
      cupoActual: 1, cupoMaximo: 2, fechaCierre: "2099-12-31T12:00:00", cierre: "2099-12-31",
    };
    torneosApi.cargarCatalogo.and.resolveTo({ juegos: [], torneos: [
      abierto,
      { ...abierto, id: 22, cupoActual: 2 },
      { ...abierto, id: 23, fechaCierre: "2000-01-01T12:00:00" },
      { ...abierto, id: 24, estado: "En curso" },
    ] });
    spyOn(globalThis, "fetch").and.callFake(async (url) => ({
      ok: true,
      json: async () => url.includes("/sanciones/verificar") ? { sancionado: false } : [],
    }));
    await montar(<Inscripcion sesion={{ userId: 17, nickname: "jugador", token: "token" }} />, "/inscripcion.html");

    expect(Array.from(contenedor.querySelector("#ins-torneo").options, ({ value }) => value))
      .toEqual(["", "21"]);
    await elegir("#ins-torneo", "21");
    expect(contenedor.querySelector(".formulario button").disabled).toBeFalse();
  });

  it("oculta el selector de detalle cuando todavía no hay torneos", async () => {
    torneosApi.cargarCatalogo.and.resolveTo({ torneos: [], juegos: [] });
    await montar(<App />, "/detalle-torneo.html");

    expect(contenedor.querySelector("#selector-torneo")).toBeNull();
    expect(contenedor.textContent).toContain("No hay torneos disponibles.");
  });

  it("inscribe solo un equipo elegible y refresca los cupos", async () => {
    const torneo = { ...db.torneos[1], juegoId: 9, jugadoresPorEquipo: 2, cupoMaximo: 16, cupoActual: 2 };
    const sesion = { token: "token", userId: 17, nickname: "Capitana", roles: ["JUGADOR"] };
    torneosApi.cargarCatalogo.and.resolveTo({ torneos: [torneo] });
    const fetchApi = spyOn(globalThis, "fetch").and.callFake(async (url, opciones) => {
      const ruta = new URL(url).pathname.replace("/api/v1/", "");
      if (ruta === "inscripciones") {
        expect(opciones.method).toBe("POST");
        expect(opciones.headers.Authorization).toBe("Bearer token");
        expect(JSON.parse(opciones.body)).toEqual({ torneoId: torneo.id, tipoParticipante: "EQUIPO", equipoId: 31 });
        return { ok: true, json: async () => ({ estado: "PENDIENTE" }) };
      }
      if (ruta === "sanciones/verificar") return { ok: true, json: async () => ({ sancionado: false }) };
      if (ruta === `inscripciones/cupos/${torneo.id}`) return { ok: true, json: async () => 4 };
      if (ruta === "inscripciones/equipo/31") return { ok: true, json: async () => [] };
      if (ruta === "equipos/31/miembros") {
        return { ok: true, json: async () => [{ usuarioId: 17 }, { usuarioId: 18 }] };
      }
      const equipos = [
        { equipoId: 31, nombre: "Equipo elegible", juegoPrincipalId: 9, capitanId: 17, estado: true },
        { equipoId: 32, nombre: "Otro capitán", juegoPrincipalId: 9, capitanId: 19, estado: true },
        { equipoId: 33, nombre: "Otro juego", juegoPrincipalId: 10, capitanId: 17, estado: true },
        { equipoId: 34, nombre: "Inactivo", juegoPrincipalId: 9, capitanId: 17, estado: false },
      ];
      return { ok: ruta === "equipos/mis", json: async () => equipos };
    });

    await montar(<Inscripcion sesion={sesion} />, `/inscripcion.html?id=${torneo.id}`);
    expect([...contenedor.querySelector("#ins-participante").options].map((o) => o.value)).toEqual(["", "31"]);
    await elegir("#ins-participante", "31");
    await pulsar("form button");
    expect(contenedor.textContent).toContain("Inscripción registrada");
    expect(contenedor.textContent).toContain("ya está inscrito");
    expect(contenedor.querySelector("aside .ficha-datos").textContent).toContain("Cupos disponibles12");
    expect(contenedor.querySelector("form button").disabled).toBeTrue();
    expect(fetchApi).toHaveBeenCalledWith(jasmine.stringMatching(/equipos\/mis$/),
      jasmine.objectContaining({ headers: jasmine.objectContaining({ Authorization: "Bearer token" }) }));
    expect(fetchApi).toHaveBeenCalledWith(jasmine.stringMatching(/sanciones\/verificar\?equipoId=31$/),
      jasmine.objectContaining({ headers: jasmine.objectContaining({ Authorization: "Bearer token" }) }));
  });

  it("recupera una inscripción guardada y muestra si otro equipo está incompleto", async () => {
    const torneo = { ...db.torneos[1], juegoId: 9, jugadoresPorEquipo: 2, cupoMaximo: 16, cupoActual: 2 };
    const sesion = { token: "token", userId: 17, nickname: "Capitana", roles: ["JUGADOR"] };
    torneosApi.cargarCatalogo.and.resolveTo({ torneos: [torneo] });
    const equipos = [
      { equipoId: 31, nombre: "Equipo registrado", juegoPrincipalId: 9, capitanId: 17, estado: true },
      { equipoId: 32, nombre: "Equipo incompleto", juegoPrincipalId: 9, capitanId: 17, estado: true },
    ];
    const respuestas = {
      "equipos/mis": equipos,
      "sanciones/verificar": { sancionado: false },
      "inscripciones/equipo/31": [{ torneoId: torneo.id, estado: "CONFIRMADA" }],
      "inscripciones/equipo/32": [],
      "equipos/31/miembros": [{ usuarioId: 17 }, { usuarioId: 18 }],
      "equipos/32/miembros": [{ usuarioId: 17 }, { usuarioId: 17 }],
    };
    spyOn(globalThis, "fetch").and.callFake(async (url) => {
      const ruta = new URL(url).pathname.replace("/api/v1/", "");
      return { ok: Object.hasOwn(respuestas, ruta), json: async () => respuestas[ruta] };
    });

    await montar(<Inscripcion sesion={sesion} />, `/inscripcion.html?id=${torneo.id}&equipo=31`);
    expect(contenedor.querySelector("#ins-participante").value).toBe("31");
    expect(contenedor.textContent).toContain("Estado: confirmada.");
    expect(contenedor.querySelector('form button[type="submit"]').disabled).toBeTrue();
    await elegir("#ins-participante", "32");
    expect(contenedor.textContent).toContain("Al equipo le falta 1 integrante para inscribirse.");
    expect(contenedor.querySelector("aside .ficha-datos").textContent).toContain("1 de 2 requeridos");
    expect(contenedor.querySelector('form button[type="submit"]').disabled).toBeTrue();
  });

  it("mantiene bloqueada la inscripción antes y después de detectar una sanción individual", async () => {
    const torneo = { ...db.torneos[2], estado: "Abierto", modalidad: "Individual", cupoActual: 0 };
    torneosApi.cargarCatalogo.and.resolveTo({ torneos: [torneo] });
    let responder;
    const api = spyOn(globalThis, "fetch").and.callFake(async (url) =>
      url.includes("/sanciones/verificar")
        ? new Promise((resolve) => { responder = resolve; })
        : { ok: true, json: async () => [] });

    await montar(<Inscripcion sesion={{ userId: 17, nickname: "jugador", token: "token" }} />, `/inscripcion.html?id=${torneo.id}`);
    expect(contenedor.querySelector('form button:not([type="button"])').disabled).toBeTrue();
    expect(contenedor.textContent).toContain("Comprobando sanciones");
    await act(async () => responder({ ok: true, json: async () => ({ sancionado: true }) }));

    expect(contenedor.textContent).toContain("Tienes una sanción vigente");
    expect(contenedor.querySelector('form button:not([type="button"])').disabled).toBeTrue();
    expect(api).toHaveBeenCalledWith(jasmine.stringMatching(/sanciones\/verificar\?usuarioId=17$/),
      jasmine.objectContaining({ method: "GET" }));
  });

  it("regresa al torneo tras iniciar sesión y envía al jugador de la cuenta", async () => {
    const torneo = { ...db.torneos[2], estado: "Abierto", modalidad: "Individual", cupoActual: 0 };
    torneosApi.cargarCatalogo.and.resolveTo({ torneos: [torneo] });
    const datos = { exp: Math.floor(Date.now() / 1000) + 120, sub: "solista",
      userId: 17, roles: ["JUGADOR"] };
    const jwt = `cabecera.${btoa(JSON.stringify(datos)).replace(/=+$/, "")}.firma`;
    spyOn(authApi, "ingresar").and.resolveTo({ token: jwt });
    const fetchApi = spyOn(globalThis, "fetch").and.callFake(async (url, opciones) => {
      const ruta = new URL(url).pathname;
      if (ruta.endsWith("/inscripciones")) {
        expect(JSON.parse(opciones.body)).toEqual({
          torneoId: torneo.id, tipoParticipante: "INDIVIDUAL", jugadorId: 17,
        });
        return { ok: true, json: async () => ({ estado: "PENDIENTE" }) };
      }
      if (ruta.endsWith("/sanciones/verificar")) return { ok: true, json: async () => ({ sancionado: false }) };
      if (ruta.endsWith("/inscripciones/jugador/17")) return { ok: true, json: async () => [] };
      return { ok: ruta.includes("/cupos/"), json: async () => 1 };
    });

    await montar(<App />, `/inscripcion.html?id=${torneo.id}`);
    await escribir("#acceso-nickname", "solista");
    await escribir("#acceso-password", "clave123");
    await pulsar("form button[type=submit]");
    expect(contenedor.querySelector("#ins-torneo").value).toBe(String(torneo.id));
    expect(contenedor.querySelector("#ins-participante")).toBeNull();
    await pulsar("form button");
    expect(contenedor.textContent).toContain("Inscripción registrada");
    expect(contenedor.textContent).toContain("solista");
    expect(fetchApi).toHaveBeenCalledWith(jasmine.stringMatching(/inscripciones\/jugador\/17$/),
      jasmine.objectContaining({ method: "GET" }));
  });
  it("crea un equipo usando la cuenta autenticada como capitán", async () => {
    const sesion = { token: "token", userId: 17, nickname: "Capitana", roles: ["JUGADOR"] };
    const equipo = { equipoId: 31, nombre: "Equipo real", juegoPrincipalId: 9, capitanId: 17, estado: true };
    const fetchApi = spyOn(globalThis, "fetch").and.callFake(async (url, opciones) => {
      const ruta = new URL(url).pathname.replace("/api/v1/", "");
      if (opciones.method === "POST") {
        expect(ruta).toBe("equipos");
        expect(opciones.headers.Authorization).toBe("Bearer token");
        expect(JSON.parse(opciones.body)).toEqual({
          nombre: "Equipo real", juegoPrincipalId: 9, capitanId: 17,
        });
        return { ok: true, json: async () => equipo };
      }
      const respuestas = {
        "equipos/mis": [],
        juegos: [{ juegoId: 9, nombre: "Valorant", estado: true }],
        "usuarios/jugadores": [],
        "equipos/31/miembros": [{ usuarioId: 17, rolDentroEquipo: "CAPITAN" }],
      };
      return { ok: Object.hasOwn(respuestas, ruta), json: async () => respuestas[ruta] };
    });

    await montar(<Equipo sesion={sesion} />);
    await escribir("#eq-crear-nombre", "Equipo real");
    await elegir("#eq-crear-juego", "9");
    await pulsar("form button");
    expect(fetchApi).toHaveBeenCalled();
    expect(contenedor.textContent).toContain("Equipo creado.");
    expect(contenedor.querySelector("tbody").textContent).toContain("Capitana");
    expect(contenedor.querySelector("tbody button")).toBeNull();
  });
  it("perfil rechaza un correo malo y luego guarda el correcto", async () => {
    const alCambiar = jasmine.createSpy("alCambiar");
    await montar(<Perfil db={db} perfil={perfil} alCambiar={alCambiar} />);
    await escribir("#pf-correo", "mal");
    await pulsar("button");
    expect(contenedor.textContent).toContain("correo válido");
    expect(alCambiar).not.toHaveBeenCalled();
    await escribir("#pf-correo", "nuevo@example.com");
    await pulsar("button");
    expect(alCambiar).toHaveBeenCalled();
    expect(contenedor.textContent).toContain("Perfil actualizado");
  });
  it("se puede consultar otro perfil y ver su sanción sin editarlo", async () => {
    await montar(<Perfil db={db} perfil={perfil} alCambiar={() => {}} />);
    await elegir("#selector-jugador", "4");
    expect(contenedor.textContent).toContain("Alineación indebida");
    expect(contenedor.querySelector("button").disabled).toBeTrue();
  });
  it("la raíz abre inicio y una ruta desconocida avisa", async () => {
    spyOn(arenaService, "cargar").and.resolveTo(db);
    await montar(<App />, "/");
    expect(contenedor.textContent).toContain("Tu próxima victoria");
    await act(async () => raiz.unmount());
    raiz = createRoot(contenedor);
    await montar(<App />, "/inventada");
    expect(contenedor.textContent).toContain("Página no encontrada");
  });
  it("permite al administrador desactivar un equipo ajeno", async () => {
    const datos = { exp: Math.floor(Date.now() / 1000) + 120, sub: "admin",
      userId: 7, roles: ["ADMINISTRADOR"] };
    const jwt = `cabecera.${btoa(JSON.stringify(datos)).replace(/=+$/, "")}.firma`;
    localStorage.getItem.withArgs("arena_sesion").and.returnValue(jwt);
    spyOn(window, "confirm").and.returnValue(true);
    const equipo = { equipoId: 31, nombre: "Equipo de Felipe", juegoPrincipalId: 9, capitanId: 17, estado: true };
    const fetchApi = spyOn(globalThis, "fetch").and.callFake(async (url, peticion) => {
      const ruta = new URL(url).pathname.replace("/api/v1/", "");
      const respuestas = {
        equipos: [equipo],
        juegos: [{ juegoId: 9, nombre: "Minecraft", estado: true }],
        "usuarios/jugadores": [{ usuarioId: 17, nickname: "felipe" }],
        "equipos/31/miembros": [{ usuarioId: 17, rolDentroEquipo: "CAPITAN" }],
        "equipos/31": { ...equipo, estado: false },
      };
      const datosRespuesta = respuestas[ruta];
      if (!datosRespuesta) throw new Error(`Petición inesperada: ${ruta}`);
      return { ok: true, json: async () => datosRespuesta };
    });

    await montar(<App />, "/equipos.html");
    expect(contenedor.textContent).toContain("Equipos registrados");
    expect(contenedor.querySelector("#eq-crear-capitan").options[1].textContent).toBe("felipe");
    await elegir("#eq-seleccion", "31");
    await act(async () => [...contenedor.querySelectorAll("button")]
      .find((boton) => boton.textContent === "Desactivar equipo").click());

    expect(fetchApi).toHaveBeenCalledWith(jasmine.stringMatching(/\/api\/v1\/equipos\/31$/),
      jasmine.objectContaining({ method: "DELETE", headers: jasmine.objectContaining({ Authorization: `Bearer ${jwt}` }) }));
    expect(contenedor.textContent).toContain("Inactivo");
  });
  it("permite al capitán agregar y quitar integrantes y limita al resto a consultar", async () => {
    const equipo = { equipoId: 31, nombre: "Equipo real", juegoPrincipalId: 9, capitanId: 17, estado: true };
    const respuestas = {
      "equipos/mis": [equipo],
      juegos: [{ juegoId: 9, nombre: "Valorant", estado: true }],
      "usuarios/jugadores": [
        { usuarioId: 17, nickname: "Capitana" },
        { usuarioId: 19, nickname: "Apoyo" },
      ],
      "equipos/31/miembros": [{ usuarioId: 17, rolDentroEquipo: "CAPITAN" }],
    };
    const fetchApi = spyOn(globalThis, "fetch").and.callFake(async (url, opciones) => {
      const ruta = new URL(url).pathname.replace("/api/v1/", "");
      if (opciones.method === "POST" && ruta === "equipos/miembros") {
        expect(JSON.parse(opciones.body)).toEqual({
          equipoId: 31, usuarioId: 19, rolDentroEquipo: "SUPLENTE",
        });
        return { ok: true, json: async () => ({ usuarioId: 19, rolDentroEquipo: "SUPLENTE" }) };
      }
      if (opciones.method === "PUT" && ruta === "equipos/31") {
        expect(JSON.parse(opciones.body)).toEqual({
          nombre: "Equipo actualizado", juegoPrincipalId: 9, capitanId: 17,
        });
        return { ok: true, json: async () => ({ ...equipo, nombre: "Equipo actualizado" }) };
      }
      if (opciones.method === "DELETE" && ruta === "equipos/31/miembros/19") {
        return { ok: true, json: async () => { throw new SyntaxError("Sin contenido"); } };
      }
      return { ok: Object.hasOwn(respuestas, ruta), json: async () => respuestas[ruta] };
    });

    const sesion = { token: "token", userId: 17, nickname: "Capitana", roles: ["JUGADOR"] };
    await montar(<Equipo sesion={sesion} />);
    await elegir("#eq-seleccion", "31");
    await elegir("#int-jugador", "19");
    await elegir("#int-rol", "SUPLENTE");
    await pulsar("form:has(#int-rol) button");
    expect(contenedor.querySelector("tbody").textContent).toContain("Apoyo");
    await escribir("#eq-editar-nombre", "Equipo actualizado");
    await pulsar("form:has(#eq-editar-nombre) button");
    expect(contenedor.querySelector("h3").textContent).toBe("Equipo actualizado");
    expect(contenedor.querySelector("tbody").textContent).toContain("Apoyo");
    await pulsar('button[aria-label="Quitar a Apoyo"]');
    expect(contenedor.querySelector("tbody").textContent).not.toContain("Apoyo");
    expect(fetchApi).toHaveBeenCalledWith(jasmine.stringMatching(/equipos\/31\/miembros\/19$/),
      jasmine.objectContaining({ method: "DELETE" }));

    await act(async () => raiz.unmount());
    raiz = createRoot(contenedor);
    await montar(<Equipo sesion={{ ...sesion, userId: 19, nickname: "Apoyo" }} />);
    await elegir("#eq-seleccion", "31");
    expect(contenedor.querySelector("tbody").textContent).toContain("Capitana");
    expect(contenedor.querySelector("#int-jugador")).toBeNull();
    expect(contenedor.querySelector("#eq-editar-nombre")).toBeNull();
  });
});
