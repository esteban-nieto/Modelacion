const sesion = {
  token: sessionStorage.getItem("token"),
  rol: sessionStorage.getItem("rol"),
  nombre: sessionStorage.getItem("nombre"),
};

const catalogos = { sedes: [], servicios: [], profesionales: [], roles: [] };

const $ = (selector) => document.querySelector(selector);

function crear(etiqueta, atributos = {}, ...hijos) {
  const nodo = document.createElement(etiqueta);
  for (const [clave, valor] of Object.entries(atributos)) {
    if (valor === false || valor === null || valor === undefined) continue;
    if (clave === "texto") nodo.textContent = valor;
    else if (clave.startsWith("on")) nodo.addEventListener(clave.slice(2), valor);
    else nodo.setAttribute(clave, valor === true ? "" : valor);
  }
  nodo.append(...hijos.flat().filter((h) => h !== null && h !== undefined));
  return nodo;
}

function mensajeDeError(cuerpo) {
  if (!cuerpo || !cuerpo.detail) return "No pudimos completar la operación. Intente de nuevo.";
  if (typeof cuerpo.detail === "string") return cuerpo.detail;
  return cuerpo.detail
    .map((e) => {
      const campo = e.loc.slice(1).join(".");
      const mensaje = e.msg.replace("Value error, ", "");
      return campo ? `${campo}: ${mensaje}` : mensaje;
    })
    .join(" | ");
}

async function api(ruta, { metodo = "GET", cuerpo, crudo = false } = {}) {
  const cabeceras = { Authorization: `Bearer ${sesion.token}` };
  if (cuerpo) cabeceras["Content-Type"] = "application/json";
  const respuesta = await fetch(ruta, { method: metodo, headers: cabeceras, body: cuerpo ? JSON.stringify(cuerpo) : undefined });
  if (respuesta.status === 401 && ruta !== "/api/auth/login") {
    cerrarSesion();
    throw new Error("La sesión expiró, ingrese de nuevo");
  }
  if (!respuesta.ok) throw new Error(mensajeDeError(await respuesta.json().catch(() => null)));
  if (crudo) return respuesta;
  return respuesta.status === 204 ? null : respuesta.json();
}

function avisar(texto) {
  $("#mensaje").textContent = texto;
}

function nombreDe(lista, id) {
  const encontrado = lista.find((e) => e.id === id);
  return encontrado ? encontrado.nombre : id;
}

function formatoFecha(texto) {
  return texto ? texto.replace("T", " ").slice(0, 16) : "";
}

const hora = (texto) => (texto ? texto.slice(11, 16) : "--:--");
const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
const fechaCorta = (texto) => (texto ? `${texto.slice(8, 10)} ${MESES[Number(texto.slice(5, 7)) - 1]} ${texto.slice(0, 4)}` : "");
const cifra = (valor) => (typeof valor === "number" ? valor.toLocaleString("es-CO", { maximumFractionDigits: 2 }) : String(valor ?? "—"));
const sinMovimiento = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

// Trazos de 2 px como en el manual de marca (viewBox 24).
const TRAZOS = {
  tablero: '<path d="M3 3v18h18"/><path d="M7 15l4-4 3 3 5-6"/>',
  cola: '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l3 2M10 2h4"/>',
  reportes: '<path d="M6 3h9l4 4v14H6z"/><path d="M14 3v5h5M9 13h7M9 17h5"/>',
  citas: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  pacientes: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  profesionales: '<path d="M6 3v5a5 5 0 0 0 10 0V3"/><path d="M11 13v3a4 4 0 0 0 8 0v-2"/><circle cx="19" cy="12" r="2"/>',
  servicios: '<rect x="3" y="3" width="18" height="18" rx="4"/><path d="M12 8v8M8 12h8"/>',
  sedes: '<path d="M3 20l6-12 4 7 3-4 5 9z"/>',
  usuarios: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><path d="M16 4.5a3.5 3.5 0 0 1 0 7M18 14a6.5 6.5 0 0 1 3.5 6"/>',
  auditoria: '<path d="M12 3l8 3v6c0 4.5-3.4 8-8 9-4.6-1-8-4.5-8-9V6z"/><path d="M9 12l2 2 4-4"/>',
  silla: '<path d="M6 12V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v7"/><path d="M4 12h16v3H4zM6 15v6M18 15v6"/>',
  vacio: '<circle cx="12" cy="12" r="9"/><path d="M8 12h8"/>',
  ok: '<circle cx="12" cy="12" r="9"/><path d="M8 12l3 3 5-6"/>',
};

function icono(nombre, tamano = 20) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  for (const [k, v] of Object.entries({ width: tamano, height: tamano, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", "stroke-width": 2, "stroke-linecap": "round", "stroke-linejoin": "round", "aria-hidden": "true", class: "icono" })) svg.setAttribute(k, v);
  svg.innerHTML = TRAZOS[nombre] || "";
  return svg;
}

function cabecera(titulo, lede, ...extra) {
  const hoy = new Date().toLocaleDateString("es-CO", { weekday: "long", day: "numeric", month: "long" });
  const sede = catalogos.sedes[0] ? ` · ${catalogos.sedes[0].nombre}` : "";
  return crear(
    "header",
    { class: "cabecera-seccion" },
    crear("p", { class: "antetitulo", texto: hoy + sede }),
    crear("h2", { texto: titulo }),
    lede ? crear("p", { class: "lede", texto: lede }) : null,
    ...extra
  );
}

function contarHasta(nodo, valor) {
  nodo.textContent = cifra(valor);
  if (typeof valor !== "number" || sinMovimiento()) return;
  const inicio = performance.now();
  const decimales = Number.isInteger(valor) ? 0 : 2;
  const paso = (t) => {
    const avance = Math.min(1, (t - inicio) / 700);
    const actual = valor * (1 - Math.pow(1 - avance, 3));
    nodo.textContent = cifra(Number(actual.toFixed(decimales)));
    if (avance < 1) requestAnimationFrame(paso);
  };
  requestAnimationFrame(paso);
}

const estados = {
  programada: { texto: "Programada", clase: "neutra" },
  atendida: { texto: "■ Atendida", clase: "exito" },
  cancelada: { texto: "✕ Cancelada", clase: "apagada" },
  no_asistio: { texto: "● Inasistió", clase: "peligro" },
  normal: { texto: "Normal", clase: "neutra" },
  prioritaria: { texto: "Prioritaria", clase: "destacada" },
};

function insignia(valor) {
  const estado = estados[valor] || { texto: valor, clase: "neutra" };
  return crear("span", { class: `insignia ${estado.clase}`, texto: estado.texto });
}

const puedeEscribir = () => ["administrador", "operador"].includes(sesion.rol);
const esAdmin = () => sesion.rol === "administrador";

const recursos = {
  citas: {
    titulo: "Citas",
    nuevo: "Nueva cita",
    columnas: [
      { campo: "id", etiqueta: "ID", orden: true },
      { campo: "llegada", etiqueta: "Llegada", orden: true, ver: (f) => formatoFecha(f.llegada) },
      { campo: "paciente_id", etiqueta: "Paciente" },
      { campo: "servicio_id", etiqueta: "Servicio", ver: (f) => nombreDe(catalogos.servicios, f.servicio_id) },
      { campo: "profesional_id", etiqueta: "Profesional", ver: (f) => nombreDe(catalogos.profesionales, f.profesional_id) },
      { campo: "estado", etiqueta: "Estado", orden: true, insignia: true },
      { campo: "prioridad", etiqueta: "Prioridad", orden: true, insignia: true },
    ],
    campos: [
      { nombre: "documento_paciente", etiqueta: "Documento del paciente", tipo: "text", requerido: true, patron: "\\d{5,15}" },
      { nombre: "sede_id", etiqueta: "Sede", tipo: "select", fuente: "sedes", requerido: true },
      { nombre: "servicio_id", etiqueta: "Servicio", tipo: "select", fuente: "servicios", requerido: true },
      { nombre: "profesional_id", etiqueta: "Profesional", tipo: "select", fuente: "profesionales", requerido: true },
      { nombre: "llegada", etiqueta: "Llegada", tipo: "datetime-local", requerido: true },
      { nombre: "inicio_atencion", etiqueta: "Inicio de atención", tipo: "datetime-local" },
      { nombre: "fin_atencion", etiqueta: "Fin de atención", tipo: "datetime-local" },
      { nombre: "estado", etiqueta: "Estado", tipo: "select", opciones: ["programada", "atendida", "cancelada", "no_asistio"], requerido: true },
      { nombre: "prioridad", etiqueta: "Prioridad", tipo: "select", opciones: ["normal", "prioritaria"], requerido: true },
    ],
    valoresIniciales: { estado: "programada", prioridad: "normal" },
    vista: "boletos",
    lede: "Cada cita es un boleto: la hora de llegada va en el talón.",
  },
  pacientes: {
    titulo: "Pacientes",
    nuevo: "Nuevo paciente",
    columnas: [
      { campo: "id", etiqueta: "ID", orden: true },
      { campo: "documento", etiqueta: "Documento", orden: true },
      { campo: "nombre", etiqueta: "Nombre", orden: true },
      { campo: "telefono", etiqueta: "Teléfono" },
    ],
    campos: [
      { nombre: "documento", etiqueta: "Documento", tipo: "text", requerido: true, patron: "\\d{5,15}" },
      { nombre: "nombre", etiqueta: "Nombre completo", tipo: "text", requerido: true, min: 3, max: 100 },
      { nombre: "telefono", etiqueta: "Teléfono", tipo: "text", requerido: true, patron: "\\d{7,15}" },
      { nombre: "fecha_nacimiento", etiqueta: "Fecha de nacimiento", tipo: "date", requerido: true },
    ],
  },
  profesionales: {
    titulo: "Profesionales",
    nuevo: "Nuevo profesional",
    columnas: [
      { campo: "id", etiqueta: "ID", orden: true },
      { campo: "nombre", etiqueta: "Nombre", orden: true },
      { campo: "sede_id", etiqueta: "Sede", ver: (f) => nombreDe(catalogos.sedes, f.sede_id) },
      { campo: "servicios", etiqueta: "Servicios", ver: (f) => f.servicios.map((s) => s.nombre).join(", ") },
    ],
    campos: [
      { nombre: "nombre", etiqueta: "Nombre", tipo: "text", requerido: true, min: 3, max: 100 },
      { nombre: "sede_id", etiqueta: "Sede", tipo: "select", fuente: "sedes", requerido: true },
      { nombre: "servicios_ids", etiqueta: "Servicios que presta", tipo: "multiple", fuente: "servicios" },
    ],
  },
  servicios: {
    titulo: "Servicios",
    nuevo: "Nuevo servicio",
    columnas: [
      { campo: "id", etiqueta: "ID", orden: true },
      { campo: "nombre", etiqueta: "Nombre", orden: true },
      { campo: "duracion_media_min", etiqueta: "Duración media (min)", orden: true },
    ],
    campos: [
      { nombre: "nombre", etiqueta: "Nombre", tipo: "text", requerido: true, min: 3, max: 100 },
      { nombre: "duracion_media_min", etiqueta: "Duración media (min)", tipo: "number", requerido: true, min: 1, max: 240 },
    ],
  },
  sedes: {
    titulo: "Sedes",
    nuevo: "Nueva sede",
    columnas: [
      { campo: "id", etiqueta: "ID", orden: true },
      { campo: "nombre", etiqueta: "Nombre", orden: true },
      { campo: "vereda", etiqueta: "Vereda", orden: true },
    ],
    campos: [
      { nombre: "nombre", etiqueta: "Nombre", tipo: "text", requerido: true, min: 3, max: 100 },
      { nombre: "vereda", etiqueta: "Vereda", tipo: "text", requerido: true, min: 3, max: 100 },
    ],
  },
  usuarios: {
    titulo: "Usuarios",
    nuevo: "Nuevo usuario",
    soloAdmin: true,
    columnas: [
      { campo: "id", etiqueta: "ID", orden: true },
      { campo: "nombre", etiqueta: "Nombre", orden: true },
      { campo: "correo", etiqueta: "Correo", orden: true },
      { campo: "rol", etiqueta: "Rol", ver: (f) => f.rol.nombre },
    ],
    campos: [
      { nombre: "nombre", etiqueta: "Nombre", tipo: "text", requerido: true, min: 3, max: 100 },
      { nombre: "correo", etiqueta: "Correo", tipo: "email", requerido: true },
      { nombre: "clave", etiqueta: "Clave (dejar vacía para no cambiar)", tipo: "password", min: 8 },
      { nombre: "rol_id", etiqueta: "Rol", tipo: "select", fuente: "roles", requerido: true },
    ],
  },
  auditoria: {
    titulo: "Auditoría",
    soloAdmin: true,
    soloLectura: true,
    sinBusqueda: true,
    columnas: [
      { campo: "id", etiqueta: "ID" },
      { campo: "fecha", etiqueta: "Fecha", ver: (f) => formatoFecha(f.fecha) },
      { campo: "usuario_id", etiqueta: "Usuario" },
      { campo: "entidad", etiqueta: "Entidad" },
      { campo: "registro_id", etiqueta: "Registro" },
      { campo: "accion", etiqueta: "Acción" },
    ],
    ruta: "/api/auditoria",
  },
};

const vistas = {
  tablero: { titulo: "Tablero", dibujar: dibujarTablero },
  cola: { titulo: "Cola de atención", dibujar: dibujarCola },
  reportes: { titulo: "Reportes", dibujar: dibujarReportes },
};

function opcionesDe(campo) {
  if (campo.opciones) return campo.opciones.map((o) => ({ valor: o, texto: estados[o] ? estados[o].texto.replace(/^\S\s/, "") : o }));
  return catalogos[campo.fuente].map((e) => ({ valor: e.id, texto: e.nombre }));
}

async function cargarCatalogos() {
  const [sedes, servicios, profesionales] = await Promise.all(
    ["sedes", "servicios", "profesionales"].map((r) => api(`/api/${r}?tamano=100`))
  );
  catalogos.sedes = sedes.items;
  catalogos.servicios = servicios.items;
  catalogos.profesionales = profesionales.items;
  if (esAdmin()) catalogos.roles = await api("/api/auth/roles");
}

function construirCampo(campo, valor) {
  const atributos = { name: campo.nombre, required: campo.requerido, id: `campo-${campo.nombre}` };
  if (campo.tipo === "multiple") {
    const marcados = new Set(valor || []);
    const casillas = opcionesDe(campo).map((o) =>
      crear("label", {}, crear("input", { type: "checkbox", name: campo.nombre, value: o.valor, checked: marcados.has(o.valor) }), o.texto)
    );
    return crear("fieldset", {}, crear("legend", { texto: campo.etiqueta }), crear("div", { class: "opciones" }, casillas));
  }
  let entrada;
  if (campo.tipo === "select") {
    entrada = crear("select", atributos, opcionesDe(campo).map((o) => crear("option", { value: o.valor, texto: o.texto })));
    if (valor !== undefined) entrada.value = valor;
  } else {
    entrada = crear("input", {
      ...atributos,
      type: campo.tipo,
      pattern: campo.patron,
      minlength: campo.tipo === "text" || campo.tipo === "password" ? campo.min : null,
      maxlength: campo.max && campo.tipo === "text" ? campo.max : null,
      min: campo.tipo === "number" ? campo.min : null,
      max: campo.tipo === "number" ? campo.max : null,
      autocomplete: campo.tipo === "password" ? "new-password" : "off",
    });
    entrada.value = valor ?? "";
  }
  return crear("label", {}, campo.etiqueta, entrada);
}

function valoresParaFormulario(config, registro) {
  if (!registro) return config.valoresIniciales || {};
  const valores = { ...registro };
  if (registro.servicios) valores.servicios_ids = registro.servicios.map((s) => s.id);
  if (registro.rol) valores.rol_id = registro.rol.id;
  for (const campo of config.campos) {
    if (campo.tipo === "datetime-local" && valores[campo.nombre]) valores[campo.nombre] = valores[campo.nombre].slice(0, 16);
    if (campo.tipo === "date" && valores[campo.nombre]) valores[campo.nombre] = valores[campo.nombre].slice(0, 10);
  }
  return valores;
}

async function leerFormulario(config, formulario) {
  const datos = {};
  for (const campo of config.campos) {
    if (campo.tipo === "multiple") {
      datos[campo.nombre] = [...formulario.querySelectorAll(`[name="${campo.nombre}"]:checked`)].map((c) => Number(c.value));
      continue;
    }
    const bruto = formulario.elements[campo.nombre].value.trim();
    if (campo.tipo === "number" || (campo.tipo === "select" && campo.fuente)) datos[campo.nombre] = Number(bruto);
    else if (campo.tipo === "datetime-local") datos[campo.nombre] = bruto ? `${bruto}:00` : null;
    else if (campo.tipo === "date") datos[campo.nombre] = `${bruto}T00:00:00`;
    else if (campo.tipo === "password") datos[campo.nombre] = bruto || null;
    else datos[campo.nombre] = bruto;
  }
  if (config.titulo === "Citas") await resolverPaciente(datos);
  return datos;
}

async function resolverPaciente(datos) {
  const resultado = await api(`/api/pacientes?busqueda=${encodeURIComponent(datos.documento_paciente)}&tamano=1`);
  const paciente = resultado.items.find((p) => p.documento === datos.documento_paciente);
  if (!paciente) throw new Error("No encontramos un paciente con ese documento. Revise el número.");
  datos.paciente_id = paciente.id;
  delete datos.documento_paciente;
}

async function abrirFormulario(nombre, config, registro, alGuardar) {
  const dialogo = $("#dialogo");
  const valores = valoresParaFormulario(config, registro);
  if (registro && nombre === "citas") {
    const paciente = await api(`/api/pacientes/${registro.paciente_id}`);
    valores.documento_paciente = paciente.documento;
  }
  $("#titulo-dialogo").textContent = registro ? `Editar ${config.nuevo.split(" ")[1]}` : config.nuevo;
  $("#campos-dialogo").replaceChildren(...config.campos.map((c) => construirCampo(c, valores[c.nombre])));
  $("#error-dialogo").textContent = "";
  const formulario = $("#form-dialogo");
  formulario.onsubmit = async (evento) => {
    evento.preventDefault();
    try {
      const datos = await leerFormulario(config, formulario);
      const ruta = registro ? `/api/${nombre}/${registro.id}` : `/api/${nombre}`;
      await api(ruta, { metodo: registro ? "PUT" : "POST", cuerpo: datos });
      dialogo.close();
      if (nombre === "profesionales" || nombre === "sedes" || nombre === "servicios") await cargarCatalogos();
      avisar("Registro guardado");
      alGuardar();
    } catch (error) {
      $("#error-dialogo").textContent = error.message;
    }
  };
  dialogo.showModal();
}

function dibujarLista(nombre) {
  const config = recursos[nombre];
  const ruta = config.ruta || `/api/${nombre}`;
  const consulta = { pagina: 1, tamano: 10, busqueda: "", orden: "id", direccion: "asc" };
  const contenedor = crear("div");

  async function cargar() {
    const parametros = new URLSearchParams({ pagina: consulta.pagina, tamano: consulta.tamano });
    if (!config.soloLectura) {
      parametros.set("orden", consulta.orden);
      parametros.set("direccion", consulta.direccion);
    }
    if (consulta.busqueda) parametros.set("busqueda", consulta.busqueda);
    try {
      pintar(await api(`${ruta}?${parametros}`));
    } catch (error) {
      avisar(error.message);
    }
  }

  function pintarBoletos(pagina) {
    const boletos = pagina.items.map((registro, i) => {
      const boleto = crear(
        "article",
        { class: `boleto estado-${registro.estado}`, "aria-label": `Cita ${registro.id}` },
        crear(
          "div",
          { class: "talon" },
          crear("span", { class: "talon-rotulo", texto: "Llegada" }),
          crear("time", { class: "talon-hora", datetime: registro.llegada, texto: hora(registro.llegada) }),
          crear("span", { class: "talon-fecha", texto: fechaCorta(registro.llegada) })
        ),
        crear(
          "div",
          { class: "boleto-cuerpo" },
          crear("p", { class: "boleto-numero" }, crear("span", { texto: `Cita Nº ${registro.id}` }), crear("span", { class: "boleto-paciente", texto: `Paciente ${registro.paciente_id}` })),
          crear("h3", { class: "boleto-servicio", texto: nombreDe(catalogos.servicios, registro.servicio_id) }),
          crear("p", { class: "boleto-profesional" }, icono("profesionales", 16), nombreDe(catalogos.profesionales, registro.profesional_id)),
          crear("div", { class: "boleto-pie" }, insignia(registro.estado), insignia(registro.prioridad), config.soloLectura ? null : acciones(registro))
        )
      );
      boleto.style.setProperty("--retraso", `${i * 35}ms`);
      return boleto;
    });
    return boletos.length ? crear("div", { class: "boletos" }, boletos) : vacio("No hay citas con ese filtro.");
  }

  function paginacion(pagina) {
    return crear(
      "div",
      { class: "paginacion" },
      crear("button", { class: "secundario", texto: "Anterior", disabled: pagina.pagina <= 1, onclick: () => { consulta.pagina -= 1; cargar(); } }),
      crear("span", { texto: `Página ${pagina.pagina} de ${Math.max(pagina.paginas, 1)} (${pagina.total} registros)` }),
      crear("button", { class: "secundario", texto: "Siguiente", disabled: pagina.pagina >= pagina.paginas, onclick: () => { consulta.pagina += 1; cargar(); } })
    );
  }

  function pintar(pagina) {
    if (config.vista === "boletos") {
      contenedor.querySelector(".resultado").replaceChildren(pintarBoletos(pagina), paginacion(pagina));
      return;
    }
    const encabezados = config.columnas.map((c) => {
      const marca = c.orden && consulta.orden === c.campo ?(consulta.direccion === "asc" ? " ▲" : " ▼") : "";
      return crear("th", {
        class: c.orden ? "ordenable" : null,
        texto: c.etiqueta + marca,
        onclick: c.orden
          ? () => {
              consulta.direccion = consulta.orden === c.campo && consulta.direccion === "asc" ? "desc" : "asc";
              consulta.orden = c.campo;
              cargar();
            }
          : null,
      });
    });
    if (!config.soloLectura) encabezados.push(crear("th", { texto: "Acciones" }));
    const filas = pagina.items.map((registro) => {
      const celdas = config.columnas.map((c) => {
        if (c.insignia) return crear("td", { "data-etiqueta": c.etiqueta }, insignia(registro[c.campo]));
        const texto = String(c.ver ? c.ver(registro) : registro[c.campo] ?? "");
        return crear("td", { class: c.campo === "id" ? "celda-id" : null, "data-etiqueta": c.etiqueta, texto: c.campo === "id" ? `Nº ${texto}` : texto });
      });
      if (!config.soloLectura) celdas.push(crear("td", {}, acciones(registro)));
      return crear("tr", {}, celdas);
    });
    contenedor.querySelector(".resultado").replaceChildren(
      filas.length
        ? crear("div", { class: "tabla-contenedor registro" }, crear("table", {}, crear("thead", {}, crear("tr", {}, encabezados)), crear("tbody", {}, filas)))
        : vacio("No encontramos registros con esa búsqueda."),
      paginacion(pagina)
    );
  }

  function acciones(registro) {
    const botones = [];
    if (puedeEscribir()) botones.push(crear("button", { class: "secundario compacto", texto: "Editar", onclick: () => abrirFormulario(nombre, config, registro, cargar) }));
    if (esAdmin()) botones.push(crear("button", { class: "peligro compacto", texto: "Eliminar", onclick: () => eliminar(registro) }));
    return crear("div", { class: "celda-acciones" }, botones);
  }

  async function eliminar(registro) {
    if (!window.confirm("¿Eliminar este registro? Quedará marcado como eliminado.")) return;
    try {
      await api(`/api/${nombre}/${registro.id}`, { metodo: "DELETE" });
      avisar("Registro eliminado");
      cargar();
    } catch (error) {
      avisar(error.message);
    }
  }

  const herramientas = crear("div", { class: "herramientas" });
  if (!config.sinBusqueda) {
    herramientas.append(
      crear("input", {
        type: "search",
        placeholder: "Buscar",
        "aria-label": "Buscar",
        oninput: (e) => {
          consulta.busqueda = e.target.value;
          consulta.pagina = 1;
          cargar();
        },
      })
    );
  }
  if (config.vista === "boletos") {
    const ordenables = config.columnas.filter((c) => c.orden);
    const opciones = ordenables.flatMap((c) => [
      crear("option", { value: `${c.campo}:asc`, texto: `${c.etiqueta} ↑` }),
      crear("option", { value: `${c.campo}:desc`, texto: `${c.etiqueta} ↓` }),
    ]);
    herramientas.append(
      crear(
        "label",
        { class: "campo-orden" },
        "Ordenar por",
        crear("select", {
          name: "orden",
          onchange: (e) => {
            [consulta.orden, consulta.direccion] = e.target.value.split(":");
            consulta.pagina = 1;
            cargar();
          },
        }, opciones)
      )
    );
  }
  if (puedeEscribir() && !config.soloLectura && !(config.soloAdmin && !esAdmin())) {
    herramientas.append(crear("button", { class: "principal", texto: "Nuevo", onclick: () => abrirFormulario(nombre, config, null, cargar) }));
  }
  contenedor.append(cabecera(config.titulo, config.lede), herramientas, crear("div", { class: "resultado" }));
  cargar();
  return contenedor;
}

function vacio(texto, nombreIcono = "vacio") {
  return crear("div", { class: "vacio" }, icono(nombreIcono, 28), crear("p", { texto }));
}

function dibujarTablero() {
  const contenedor = crear("div", {}, cabecera("Tablero", "Indicadores reales del puesto frente a la simulación de turnos."));
  api("/api/tablero")
    .then((datos) => {
      const { reales, proyectados, alertas } = datos;
      const intervalo = (m) => (m ? `${cifra(m.media)} (IC 95%: ${cifra(m.ic_inf)} a ${cifra(m.ic_sup)})` : "Sin simulación");
      const filas = [
        ["Espera media (min)", cifra(reales.espera_media_min), proyectados && intervalo(proyectados.base.espera_media_min), proyectados && intervalo(proyectados.recomendado.espera_media_min)],
        ["Ocupación media (%)", cifra(reales.ocupacion_media_pct), proyectados && intervalo(proyectados.base.ocupacion_pct), proyectados && intervalo(proyectados.recomendado.ocupacion_pct)],
      ];
      contenedor.append(
        crear("div", { class: "cifras" }, [
          celdaCifra("Citas atendidas", reales.citas_atendidas, "en total"),
          celdaCifra("Espera media real", reales.espera_media_min, "min"),
          celdaCifra("Atención media real", reales.atencion_media_min, "min"),
          celdaCifra("Ocupación media real", reales.ocupacion_media_pct, "%"),
        ]),
        crear(
          "section",
          { class: "bloque bloque-grafico" },
          crear("h3", { texto: "Espera media: real frente a simulación" }),
          graficoComparativo([
            ["Real", reales.espera_media_min],
            ["Simulación base", proyectados && proyectados.base.espera_media_min.media],
            ["Recomendado", proyectados && proyectados.recomendado.espera_media_min.media],
          ])
        ),
        crear(
          "div",
          { class: "tablero-columnas" },
          crear(
            "section",
            { class: "bloque" },
            crear("h3", { texto: "Real frente a simulación" }),
            tablaSimple(
              ["Indicador", "Real", "Simulación base", proyectados ? `Recomendado: ${proyectados.recomendado.nombre}` : "Recomendado"],
              filas.map((f) => f.map((v) => v ?? "Sin simulación"))
            )
          ),
          crear(
            "section",
            { class: "bloque" },
            crear("h3", { texto: "Alertas de capacidad" }),
            alertas.length
              ? crear("ul", { class: "alertas" }, alertas.map((a) => crear("li", { class: "alerta", texto: `▲ ${a.servicio}: espera media de ${a.espera_media_min} min supera el umbral de ${a.umbral_min} min` })))
              : vacio("Sin alertas: las esperas están dentro del umbral.", "ok")
          )
        )
      );
    })
    .catch((error) => avisar(error.message));
  return contenedor;
}

// Barras horizontales; los valores sin simulación se omiten. El ancho se fija con CSSOM
// (style.width) porque la política CSP no permite atributos style en línea.
function graficoComparativo(filas) {
  const validas = filas.filter(([, valor]) => typeof valor === "number");
  const maximo = Math.max(1, ...validas.map(([, valor]) => valor));
  return crear(
    "div",
    { class: "grafico", role: "img", "aria-label": validas.map(([n, v]) => `${n}: ${cifra(v)} minutos`).join(", ") },
    validas.map(([nombre, valor], i) => {
      const relleno = crear("div", { class: i === 0 ? "relleno" : "relleno simulado" });
      relleno.style.width = `${(100 * valor) / maximo}%`;
      return crear("div", { class: "fila" }, crear("span", { texto: nombre }), crear("div", { class: "pista" }, relleno), crear("span", { texto: `${cifra(valor)} min` }));
    })
  );
}

function celdaCifra(etiqueta, valor, unidad) {
  const numero = crear("span", { class: "indicador" });
  contarHasta(numero, valor);
  return crear("div", { class: "celda-cifra" }, crear("div", { class: "etiqueta", texto: etiqueta }), crear("div", { class: "valor" }, numero, crear("span", { class: "unidad", texto: unidad })));
}

function tablaSimple(encabezados, filas) {
  return crear(
    "div",
    { class: "tabla-contenedor registro" },
    crear(
      "table",
      {},
      crear("thead", {}, crear("tr", {}, encabezados.map((e) => crear("th", { texto: e })))),
      crear("tbody", {}, filas.map((f) => crear("tr", {}, f.map((v, i) => (v instanceof Node ? crear("td", {}, v) : crear("td", { "data-etiqueta": encabezados[i], texto: String(v) }))))))
    )
  );
}

function codigoTurno(cita, posicion) {
  const servicio = nombreDe(catalogos.servicios, cita.servicio_id);
  const letra = typeof servicio === "string" ? servicio.charAt(0).toUpperCase() : "T";
  return `${letra}-${String(posicion).padStart(3, "0")}`;
}

function dibujarCola() {
  const selector = crear("select", { "aria-label": "Sede", name: "sede" }, catalogos.sedes.map((s) => crear("option", { value: s.id, texto: s.nombre })));
  const resultado = crear("div");
  async function cargar() {
    try {
      const citas = await api(`/api/citas/cola?sede_id=${selector.value}`);
      if (!citas.length) {
        resultado.replaceChildren(salaVacia());
        return;
      }
      const [actual, ...siguientes] = citas;
      const pantalla = crear(
        "section",
        { class: "pantalla", "aria-label": "Turno actual" },
        crear("p", { class: "pantalla-rotulo" }, crear("span", { class: "punto-activo" }), "Turno actual"),
        crear("p", { class: "pantalla-numero", texto: codigoTurno(actual, 1) }),
        crear("p", { class: "pantalla-servicio", texto: nombreDe(catalogos.servicios, actual.servicio_id) }),
        crear(
          "dl",
          { class: "pantalla-datos" },
          crear("div", {}, crear("dt", { texto: "Profesional" }), crear("dd", { texto: nombreDe(catalogos.profesionales, actual.profesional_id) })),
          crear("div", {}, crear("dt", { texto: "Llegada" }), crear("dd", { texto: hora(actual.llegada) })),
          crear("div", {}, crear("dt", { texto: "Prioridad" }), crear("dd", {}, insignia(actual.prioridad)))
        ),
        crear("p", { class: "pantalla-banda", texto: "Turno activo" })
      );
      const linea = siguientes.length
        ? crear(
            "ol",
            { class: "linea-turnos" },
            siguientes.map((c, i) => {
              const item = crear(
                "li",
                { class: `turno ${c.prioridad === "prioritaria" ? "es-prioritario" : ""}` },
                crear("span", { class: "turno-nodo", "aria-hidden": "true" }),
                crear("span", { class: "turno-codigo", texto: codigoTurno(c, i + 2) }),
                crear("span", { class: "turno-hora", texto: hora(c.llegada) }),
                crear("span", { class: "turno-detalle", texto: `${nombreDe(catalogos.servicios, c.servicio_id)} · ${nombreDe(catalogos.profesionales, c.profesional_id)}` }),
                insignia(c.prioridad)
              );
              item.style.setProperty("--retraso", `${i * 60}ms`);
              return item;
            })
          )
        : vacio("Nadie más en espera por ahora.", "silla");
      resultado.replaceChildren(
        crear(
          "div",
          { class: "cola" },
          pantalla,
          crear("section", { class: "siguientes" }, crear("h3", {}, "Siguientes turnos ", crear("span", { class: "contador", texto: String(siguientes.length) })), linea)
        )
      );
    } catch (error) {
      avisar(error.message);
    }
  }
  selector.addEventListener("change", cargar);
  cargar();
  return crear(
    "div",
    {},
    cabecera("Cola de atención", "Las citas prioritarias pasan primero."),
    crear("div", { class: "herramientas" }, crear("label", { class: "campo-orden" }, "Sede", selector)),
    resultado
  );
}

function salaVacia() {
  const sillas = crear("div", { class: "sillas", "aria-hidden": "true" }, [1, 2, 3, 4].map(() => icono("silla", 44)));
  return crear("div", { class: "vacio sala-vacia" }, sillas, crear("p", { texto: "No hay citas programadas en espera." }));
}

function dibujarReportes() {
  const tipo = crear("select", { "aria-label": "Reporte", name: "reporte" }, [
    crear("option", { value: "tiempos", texto: "Tiempos de espera y atención por servicio" }),
    crear("option", { value: "ocupacion", texto: "Ocupación por profesional" }),
    crear("option", { value: "volumen", texto: "Volumen de citas por periodo" }),
  ]);
  const desde = crear("input", { type: "date", "aria-label": "Desde", name: "desde" });
  const hasta = crear("input", { type: "date", "aria-label": "Hasta", name: "hasta" });
  const periodo = crear("select", { "aria-label": "Periodo", name: "periodo" }, [crear("option", { value: "dia", texto: "Por día" }), crear("option", { value: "mes", texto: "Por mes" })]);
  const resultado = crear("div", {}, vacio("Elija un reporte y pulse Consultar.", "reportes"));

  const parametros = (formato) => {
    const p = new URLSearchParams({ formato, periodo: periodo.value });
    if (desde.value) p.set("desde", desde.value);
    if (hasta.value) p.set("hasta", `${hasta.value}T23:59:59`);
    return p;
  };

  async function consultar() {
    try {
      const filas = await api(`/api/reportes/${tipo.value}?${parametros("json")}`);
      resultado.replaceChildren(
        filas.length
          ? tablaSimple(Object.keys(filas[0]).map((k) => k.replaceAll("_", " ")), filas.map((f) => Object.values(f).map(cifra)))
          : vacio("Sin datos para el filtro.")
      );
    } catch (error) {
      avisar(error.message);
    }
  }

  const campo = (texto, control, clase) => crear("label", { class: clase }, texto, control);
  return crear(
    "div",
    {},
    cabecera("Reportes", "Consulte tiempos, ocupación y volumen, o descárguelos en CSV."),
    crear(
      "div",
      { class: "filtros" },
      campo("Reporte", tipo, "filtro-ancho"),
      campo("Desde", desde),
      campo("Hasta", hasta),
      campo("Periodo", periodo),
      crear(
        "div",
        { class: "filtros-acciones" },
        crear("button", { class: "principal", texto: "Consultar", onclick: consultar }),
        crear("button", { class: "secundario", texto: "Descargar CSV", onclick: () => descargar(`/api/reportes/${tipo.value}?${parametros("csv")}`, `${tipo.value}.csv`) }),
        puedeEscribir() ? crear("button", { class: "secundario", texto: "Exportar datos para simulación", onclick: () => descargar("/api/exportar/citas.csv", "citas_historicas.csv") }) : null
      )
    ),
    resultado
  );
}

async function descargar(ruta, nombreArchivo) {
  try {
    const respuesta = await api(ruta, { crudo: true });
    const url = URL.createObjectURL(await respuesta.blob());
    crear("a", { href: url, download: nombreArchivo }).click();
    URL.revokeObjectURL(url);
  } catch (error) {
    avisar(error.message);
  }
}

const GRUPOS = [
  ["Atención", ["tablero", "cola", "citas"]],
  ["Análisis", ["reportes"]],
  ["Registros", ["pacientes", "profesionales", "servicios", "sedes"]],
  ["Administración", ["usuarios", "auditoria"]],
];

function disponibles() {
  const lista = Object.entries(vistas).map(([clave, v]) => ({ clave, titulo: v.titulo }));
  for (const [clave, r] of Object.entries(recursos)) {
    if (!r.soloAdmin || esAdmin()) lista.push({ clave, titulo: r.titulo });
  }
  return lista;
}

function construirMenu() {
  const porClave = Object.fromEntries(disponibles().map((v) => [v.clave, v]));
  return GRUPOS.map(([grupo, claves]) => {
    const botones = claves
      .filter((c) => porClave[c])
      .map((c) => crear("button", { type: "button", "data-vista": c, onclick: () => mostrar(c) }, icono(c), crear("span", { texto: porClave[c].titulo })));
    return botones.length ? crear("div", { class: "grupo-menu" }, crear("p", { class: "grupo-titulo", texto: grupo }), botones) : null;
  }).filter(Boolean);
}

function alternarMenu(abrir) {
  const abierto = abrir ?? !document.querySelector(".lateral").classList.contains("menu-abierto");
  document.querySelector(".lateral").classList.toggle("menu-abierto", abierto);
  $("#abrir-menu").setAttribute("aria-expanded", String(abierto));
}

function mostrar(clave) {
  alternarMenu(false);
  avisar("");
  for (const boton of document.querySelectorAll("#menu button")) {
    const activo = boton.dataset.vista === clave;
    boton.classList.toggle("activo", activo);
    if (activo) boton.setAttribute("aria-current", "page");
    else boton.removeAttribute("aria-current");
  }
  const contenido = vistas[clave] ? vistas[clave].dibujar() : dibujarLista(clave);
  $("#contenido").replaceChildren(contenido);
  window.scrollTo(0, 0);
}

async function entrar() {
  $("#vista-login").hidden = true;
  $("#vista-app").hidden = false;
  $("#usuario").replaceChildren(crear("strong", { texto: sesion.nombre }), crear("span", { texto: sesion.rol }));
  $("#iniciales").textContent = (sesion.nombre || "?").split(/\s+/).map((p) => p[0]).slice(0, 2).join("").toUpperCase();
  await cargarCatalogos();
  const sede = catalogos.sedes[0];
  $("#puesto").textContent = sede ? `${sede.nombre} · vereda ${sede.vereda}` : "";
  $("#menu").replaceChildren(...construirMenu());
  mostrar("tablero");
}

function cerrarSesion() {
  sessionStorage.clear();
  sesion.token = null;
  $("#vista-app").hidden = true;
  $("#vista-login").hidden = false;
}

$("#form-login").addEventListener("submit", async (evento) => {
  evento.preventDefault();
  const formulario = evento.target;
  $("#error-login").textContent = "";
  if (!formulario.checkValidity()) {
    $("#error-login").textContent = "Ingrese un correo válido y su clave";
    return;
  }
  try {
    const cuerpo = { correo: formulario.correo.value, clave: formulario.clave.value };
    const datos = await api("/api/auth/login", { metodo: "POST", cuerpo });
    Object.assign(sesion, { token: datos.token, rol: datos.rol, nombre: datos.nombre });
    sessionStorage.setItem("token", datos.token);
    sessionStorage.setItem("rol", datos.rol);
    sessionStorage.setItem("nombre", datos.nombre);
    formulario.reset();
    await entrar();
  } catch (error) {
    $("#error-login").textContent = error.message;
  }
});

$("#salir").addEventListener("click", cerrarSesion);
$("#abrir-menu").addEventListener("click", () => alternarMenu());
$("#cancelar-dialogo").addEventListener("click", () => $("#dialogo").close());

if (sesion.token) entrar().catch(cerrarSesion);
