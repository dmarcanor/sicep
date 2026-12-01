import { useEffect, useState, useRef } from "react";
import DataTable from "react-data-table-component";
import * as XLSX from "xlsx";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { api } from "../src/api";
import { membretePDF, pieDePaginaPDF, hojaConMembrete } from "../src/exportar";
import { useBusquedaDiferida } from "../src/hooks/useBusquedaDiferida";
import { usePinAction } from "../src/hooks/usePinAction";
import { formatearFecha } from "../src/formato";
import { estilosTabla } from "../src/tablaEstilos";
import Campo from "../componentes/Campo";
import { EntradaDocumento, EntradaTelefono, LIMITES } from "../componentes/entradas";
import { AYUDAS_REPRESENTANTE } from "../src/ayudas";
import ConfirmarModal from "../componentes/ConfirmarModal";
import Toast from "../componentes/Toast";
import "./css/Expedientes.css";
import "./css/Representantes.css";

export default function Representantes() {
  const [representantes, setRepresentantes] = useState([]);
  const [busqueda, setBusqueda] = useState("");
  const [mostrarModal, setMostrarModal] = useState(false);
  const [representanteSeleccionado, setRepresentanteSeleccionado] = useState(null);
  const [mostrarDetalle, setMostrarDetalle] = useState(false);
  const [cargando, setCargando] = useState(true);
  const [errores, setErrores] = useState({});
  const { executeWithPin, PinModalWrapper } = usePinAction();
  const [toast, setToast] = useState({ mensaje: "", tipo: "success", visible: false });
  const [confirmarModal, setConfirmarModal] = useState({ abierto: false, titulo: "", mensaje: "", tipo: "info", action: null });
  const [advertenciaCedula, setAdvertenciaCedula] = useState("");
  const [advertenciaDuplicado, setAdvertenciaDuplicado] = useState("");
  const timeoutCedulaRef = useRef(null);
  const timeoutDuplicadoRef = useRef(null);

  const [form, setForm] = useState({
    cedula: "",
    nombres: "",
    apellidos: "",
    telefono: "",
    direccion: "",
    email: "",
    profesion: "",
    lugar_trabajo: "",
  });

  useEffect(() => {
    return () => {
      if (timeoutCedulaRef.current) clearTimeout(timeoutCedulaRef.current);
      if (timeoutDuplicadoRef.current) clearTimeout(timeoutDuplicadoRef.current);
    };
  }, []);

  const cargarRepresentantes = async (search = busqueda) => {
    try {
      setCargando(true);
      const data = await api.getRepresentantes(search.trim() ? { search: search.trim() } : {});
      setRepresentantes(data);
    } catch (error) {
      console.error("Error cargando representantes:", error);
    } finally {
      setCargando(false);
    }
  };

  const busquedaDiferida = useBusquedaDiferida(busqueda);

  useEffect(() => {
    cargarRepresentantes(busquedaDiferida);
  }, [busquedaDiferida]);

  const representantesFiltrados = representantes;

  const validarCedula = (cedula) => {
    if (!cedula) return true; // Cédula opcional
    const regex = /^[VE]-?\d{6,8}$/i;
    return regex.test(cedula);
  };

  // Verificación de cédula en tiempo real
  const verificarCedulaEnTiempoReal = async (cedula) => {
    if (!cedula.trim() || !validarCedula(cedula)) {
      setAdvertenciaCedula("");
      return;
    }

    try {
      const resultado = await api.buscarRepresentantePorCedula(cedula);
      if (resultado.existe) {
        const existente = resultado.representante;
        if (representanteSeleccionado && existente.id === representanteSeleccionado.id) {
          setAdvertenciaCedula("");
          return;
        }
        setAdvertenciaCedula(
          `⚠️ Esta cédula ya está registrada a nombre de ${existente.nombres} ${existente.apellidos}${existente.codigo_interno ? ` (${existente.codigo_interno})` : ""}.`
        );
      } else {
        setAdvertenciaCedula("");
      }
    } catch {
      setAdvertenciaCedula("");
    }
  };

  // Verificación de duplicados por nombre + cédula
  const verificarDuplicado = async () => {
    if (!form.nombres.trim() || !form.apellidos.trim()) return;

    try {
      const resultado = await api.verificarDuplicadoRepresentante({
        nombres: form.nombres.trim(),
        apellidos: form.apellidos.trim(),
        cedula: form.cedula.trim() || null,
        exclude_id: representanteSeleccionado?.id,
      });

      if (resultado.existe) {
        const existente = resultado.representante;
        setAdvertenciaDuplicado(
          `⚠️ Ya existe un registro con estos datos: ${existente.codigo_interno} - ${existente.nombres} ${existente.apellidos}` +
          (existente.cedula ? ` (Cédula: ${existente.cedula})` : "") +
          `. Considere usar el registro existente.`
        );
      } else {
        setAdvertenciaDuplicado("");
      }
    } catch {
      setAdvertenciaDuplicado("");
    }
  };

  const validar = () => {
    const nuevosErrores = {};

    // Cédula es obligatoria, pero si se ingresa debe ser válida y única
    if (!form.cedula.trim()) {
      nuevosErrores.cedula = "La cédula es obligatoria";
    } else if (!validarCedula(form.cedula)) {
      nuevosErrores.cedula = "Formato inválido (V-12345678 o E-12345678)";
    } else if (
      // Al editar, el propio registro no cuenta como duplicado de sí mismo.
      representantes.some(
        (r) => r.cedula === form.cedula.trim() && r.id !== representanteSeleccionado?.id
      )
    ) {
      nuevosErrores.cedula = "Esta cédula ya está registrada";
    }

    if (!form.nombres.trim()) {
      nuevosErrores.nombres = "Los nombres son obligatorios";
    }

    if (!form.apellidos.trim()) {
      nuevosErrores.apellidos = "Los apellidos son obligatorios";
    }

    if (form.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)) {
      nuevosErrores.email = "Email inválido";
    }

    setErrores(nuevosErrores);
    return Object.keys(nuevosErrores).length === 0;
  };

  // Se exporta lo que hay en pantalla, con el filtro de búsqueda ya aplicado.
  const filasExportables = () =>
    representantesFiltrados.map((r) => ({
      "Código Interno": r.codigo_interno,
      Cedula: r.cedula || "",
      Nombres: r.nombres,
      Apellidos: r.apellidos,
      Telefono: r.telefono || "",
      Email: r.email || "",
      Direccion: r.direccion || "",
      Profesion: r.profesion || "",
      "Lugar de trabajo": r.lugar_trabajo || "",
      Expedientes: r.expedientes_count || 0,
    }));

  const exportarExcel = () => {
    const ws = hojaConMembrete(filasExportables(), "REGISTRO DE REPRESENTANTES");
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Representantes");
    XLSX.writeFile(wb, "representantes.xlsx");
  };

  const exportarPDF = () => {
    const doc = new jsPDF();

    const inicioY = membretePDF(doc, "REGISTRO DE REPRESENTANTES");

    autoTable(doc, {
      startY: inicioY,
      head: [["Código", "Cédula", "Nombres", "Apellidos", "Teléfono", "Email", "Expedientes"]],
      body: filasExportables().map((r) => [
        r["Código Interno"],
        r.Cedula,
        r.Nombres,
        r.Apellidos,
        r.Telefono,
        r.Email,
        r.Expedientes,
      ]),
      styles: { fontSize: 9, cellPadding: 3 },
      headStyles: { fillColor: [184, 212, 232] },
    });

    pieDePaginaPDF(doc);

    doc.save("representantes.pdf");
  };

  const abrirNuevo = () => {
    setForm({
      cedula: "",
      nombres: "",
      apellidos: "",
      telefono: "",
      direccion: "",
      email: "",
      profesion: "",
      lugar_trabajo: "",
    });
    setRepresentanteSeleccionado(null);
    setErrores({});
    setMostrarModal(true);
    setAdvertenciaCedula("");
    setAdvertenciaDuplicado("");
  };

  const abrirEdicion = (item) => {
    setForm({
      cedula: item.cedula || "",
      nombres: item.nombres || "",
      apellidos: item.apellidos || "",
      telefono: item.telefono || "",
      direccion: item.direccion || "",
      email: item.email || "",
      profesion: item.profesion || "",
      lugar_trabajo: item.lugar_trabajo || "",
    });
    setRepresentanteSeleccionado(item);
    setErrores({});
    setMostrarModal(true);
    setAdvertenciaCedula("");
    setAdvertenciaDuplicado("");
  };

  const abrirDetalle = async (item) => {
    setRepresentanteSeleccionado(item);
    setMostrarDetalle(true);

    try {
      setRepresentanteSeleccionado(await api.getRepresentante(item.id));
    } catch (error) {
      console.error("Error cargando el detalle del representante:", error);
    }
  };

  const guardar = async () => {
    if (!validar()) return;

    const titulo = representanteSeleccionado ? "Editar Representante" : "Crear Representante";
    const mensaje = representanteSeleccionado
      ? `¿Está seguro de que desea editar el registro de ${form.nombres} ${form.apellidos}?`
      : `¿Está seguro de que desea registrar a ${form.nombres} ${form.apellidos}?`;

    setConfirmarModal({
      abierto: true,
      titulo,
      mensaje,
      tipo: "info",
      action: async () => {
        try {
          if (representanteSeleccionado) {
            await executeWithPin(async (pin) => {
              await api.updateRepresentante(representanteSeleccionado.id, form, pin);
            }, "Editar Representante");
          } else {
            await executeWithPin(async (pin) => {
              await api.createRepresentante(form, pin);
            }, "Crear Representante");
          }
          await cargarRepresentantes();
          setMostrarModal(false);
          setToast({
            mensaje: representanteSeleccionado ? "Representante editado correctamente" : "Representante registrado correctamente",
            tipo: "success",
            visible: true,
          });
        } catch (error) {
          if (error.message !== "Acción cancelada") {
            setToast({
              mensaje: error.message || "Error al guardar",
              tipo: "error",
              visible: true,
            });
          }
        }
        setConfirmarModal({ abierto: false, action: null });
      },
    });
  };

  if (cargando) {
    return <div className="modulo">Cargando representantes...</div>;
  }

  const columnas = [
    { name: "Código", selector: (r) => r.codigo_interno, sortable: true, width: "130px" },
    { name: "Cédula", selector: (r) => r.cedula, sortable: true, width: "140px" },
    { name: "Nombres", selector: (r) => r.nombres, sortable: true },
    { name: "Apellidos", selector: (r) => r.apellidos, sortable: true },
    { name: "Teléfono", selector: (r) => r.telefono || "-", width: "150px" },
    { name: "Email", selector: (r) => r.email || "-" },
    {
      name: "Expedientes",
      selector: (r) => r.expedientes_count ?? 0,
      sortable: true,
      width: "130px",
      cell: (r) => <span className="badge">{r.expedientes_count || 0}</span>,
    },
    {
      name: "Acciones",
      width: "170px",
      cell: (row) => (
        <div className="acciones">
          <button className="btn-secondary" onClick={() => abrirDetalle(row)}>Ver</button>
          <button className="btn-secondary" onClick={() => abrirEdicion(row)}>Editar</button>
        </div>
      ),
    },
  ];

  return (
    <div className="modulo">
      <div className="cabeceraModulo">
        <div>
          <h2>Gestión de Representantes</h2>
          <p>Registro y consulta de representantes legales</p>
        </div>
        <button className="botonPrimario" onClick={abrirNuevo}>
          + Nuevo Representante
        </button>
      </div>

      <div className="toolbar">
        <input
          type="text"
          placeholder="Buscar por código, nombre, apellido o cédula..."
          value={busqueda}
          onChange={(e) => setBusqueda(e.target.value)}
          className="inputBusqueda"
        />

        <div className="toolbar-right">
          <button className="btn-export" onClick={exportarExcel}>📊 Excel</button>
          <button className="btn-export" onClick={exportarPDF}>🧾 PDF</button>
        </div>
      </div>

      <DataTable
        customStyles={estilosTabla}
        columns={columnas}
        data={representantesFiltrados}
        progressPending={cargando}
        pagination
        highlightOnHover
        noDataComponent="No hay representantes registrados"
      />

      {mostrarModal && (
        <div className="expedientes-modal-overlay" onClick={() => setMostrarModal(false)}>
          <div className="expedientes-modal modal-nuevo" onClick={(e) => e.stopPropagation()}>
            <div className="expedientes-modal-header">
              <div>
                <span className="expedientes-badge">Registro de representante</span>
                <h3>{representanteSeleccionado ? `Editar ${representanteSeleccionado.nombres} ${representanteSeleccionado.apellidos}` : "Nuevo Representante"}</h3>
                <p>
                  Datos del representante legal. Los campos marcados con <b>*</b>{" "}
                  son obligatorios.
                </p>
              </div>

              <button className="btn-close" onClick={() => setMostrarModal(false)}>
                ✕
              </button>
            </div>

            <div className="form-nuevo-expediente">
              {advertenciaDuplicado && (
                <div style={{
                  gridColumn: "1 / -1",
                  padding: "10px 14px",
                  background: "#fff3cd",
                  border: "1px solid #ffc107",
                  borderRadius: "6px",
                  color: "#856404",
                  fontSize: "13px",
                  marginBottom: "8px",
                }}>
                  {advertenciaDuplicado}
                </div>
              )}

              <Campo
                label="Código Interno"
                ayuda="Asignado automáticamente por el sistema"
              >
                <input
                  type="text"
                  value={representanteSeleccionado?.codigo_interno || "Se generará al guardar"}
                  disabled
                  style={{ background: "#f0f0f0", cursor: "not-allowed" }}
                />
              </Campo>

              <Campo
                label="Cédula *"
                ayuda={AYUDAS_REPRESENTANTE.cedula}
                error={errores.cedula}
              >
                <EntradaDocumento
                  value={form.cedula}
                  onChange={(valor) => {
                    setForm({ ...form, cedula: valor });
                    setErrores({ ...errores, cedula: "" });
                    if (timeoutCedulaRef.current) clearTimeout(timeoutCedulaRef.current);
                    timeoutCedulaRef.current = setTimeout(() => {
                      verificarCedulaEnTiempoReal(valor);
                    }, 600);
                  }}
                  className={errores.cedula ? "error" : ""}
                />
                {advertenciaCedula && !errores.cedula && (
                  <small style={{ color: "#856404", display: "block", marginTop: "4px" }}>
                    {advertenciaCedula}
                  </small>
                )}
              </Campo>

              <Campo
                label="Nombres *"
                ayuda={AYUDAS_REPRESENTANTE.nombres}
                error={errores.nombres}
              >
                <input
                  type="text"
                  value={form.nombres}
                  maxLength={LIMITES.nombres}
                  onChange={(e) => {
                    setForm({ ...form, nombres: e.target.value.toUpperCase() });
                    setErrores({ ...errores, nombres: "" });
                    if (timeoutDuplicadoRef.current) clearTimeout(timeoutDuplicadoRef.current);
                    timeoutDuplicadoRef.current = setTimeout(() => {
                      if (form.apellidos) verificarDuplicado();
                    }, 800);
                  }}
                  className={errores.nombres ? "error" : ""}
                />
              </Campo>

              <Campo
                label="Apellidos *"
                ayuda={AYUDAS_REPRESENTANTE.apellidos}
                error={errores.apellidos}
              >
                <input
                  type="text"
                  value={form.apellidos}
                  maxLength={LIMITES.apellidos}
                  onChange={(e) => {
                    setForm({ ...form, apellidos: e.target.value.toUpperCase() });
                    setErrores({ ...errores, apellidos: "" });
                    if (timeoutDuplicadoRef.current) clearTimeout(timeoutDuplicadoRef.current);
                    timeoutDuplicadoRef.current = setTimeout(() => {
                      if (form.nombres) verificarDuplicado();
                    }, 800);
                  }}
                  className={errores.apellidos ? "error" : ""}
                />
              </Campo>

              <Campo
                label="Teléfono"
                ayuda={AYUDAS_REPRESENTANTE.telefono}
                error={errores.telefono}
              >
                <EntradaTelefono
                  value={form.telefono}
                  onChange={(valor) => setForm({ ...form, telefono: valor })}
                  placeholder="0414-1234567"
                />
              </Campo>

              <Campo
                label="Email"
                ayuda={AYUDAS_REPRESENTANTE.email}
                error={errores.email}
              >
                <input
                  type="email"
                  value={form.email}
                  onChange={(e) => {
                    setForm({ ...form, email: e.target.value });
                    setErrores({ ...errores, email: "" });
                  }}
                  className={errores.email ? "error" : ""}
                />
              </Campo>

              <Campo
                label="Profesión"
                ayuda={AYUDAS_REPRESENTANTE.profesion}
                error={errores.profesion}
              >
                <input
                  type="text"
                  value={form.profesion}
                  onChange={(e) => setForm({ ...form, profesion: e.target.value })}
                />
              </Campo>

              <Campo
                label="Dirección"
                ayuda={AYUDAS_REPRESENTANTE.direccion}
                error={errores.direccion}
                ancho
              >
                <textarea
                  value={form.direccion}
                  onChange={(e) => setForm({ ...form, direccion: e.target.value })}
                  rows={2}
                />
              </Campo>

              <Campo
                label="Lugar de Trabajo"
                ayuda={AYUDAS_REPRESENTANTE.lugar_trabajo}
                error={errores.lugar_trabajo}
                ancho
              >
                <input
                  type="text"
                  value={form.lugar_trabajo}
                  onChange={(e) => setForm({ ...form, lugar_trabajo: e.target.value })}
                />
              </Campo>
            </div>

            <div className="detalle-footer">
              <button className="btn-secondary" onClick={() => setMostrarModal(false)}>
                Cancelar
              </button>
              <button className="btn-primary" onClick={guardar}>
                {representanteSeleccionado ? "Actualizar" : "Crear"}
              </button>
            </div>
          </div>
        </div>
      )}

      {mostrarDetalle && representanteSeleccionado && (
        <div className="expedientes-modal-overlay" onClick={() => setMostrarDetalle(false)}>
          <div className="expedientes-modal" onClick={(e) => e.stopPropagation()}>
            <div className="expedientes-modal-header">
              <div>
                <span className="expedientes-badge">Detalle del representante</span>
                <h3>
                  {representanteSeleccionado.nombres}{" "}
                  {representanteSeleccionado.apellidos}
                </h3>
                <p>{representanteSeleccionado.codigo_interno}</p>
              </div>

              <button className="btn-close" onClick={() => setMostrarDetalle(false)}>
                ✕
              </button>
            </div>

            <div className="detalle-grid">
              <div>
                <strong>Código Interno:</strong>
                <p>{representanteSeleccionado.codigo_interno}</p>
              </div>
              <div>
                <strong>Cédula:</strong>
                <p>{representanteSeleccionado.cedula || "No registrada"}</p>
              </div>
              <div>
                <strong>Nombre Completo:</strong>
                <p>{representanteSeleccionado.nombres} {representanteSeleccionado.apellidos}</p>
              </div>
              <div>
                <strong>Teléfono:</strong>
                <p>{representanteSeleccionado.telefono || "No registrado"}</p>
              </div>
              <div>
                <strong>Email:</strong>
                <p>{representanteSeleccionado.email || "No registrado"}</p>
              </div>
              <div>
                <strong>Profesión:</strong>
                <p>{representanteSeleccionado.profesion || "No registrada"}</p>
              </div>
              <div>
                <strong>Lugar de Trabajo:</strong>
                <p>{representanteSeleccionado.lugar_trabajo || "No registrado"}</p>
              </div>
              <div className="ancho">
                <strong>Dirección:</strong>
                <p>{representanteSeleccionado.direccion || "No registrada"}</p>
              </div>
            </div>

            {representanteSeleccionado.expedientes && representanteSeleccionado.expedientes.length > 0 && (
              <div style={{ marginTop: "20px" }}>
                <h4>Expedientes Asociados ({representanteSeleccionado.expedientes.length})</h4>
                <div className="tabla-scroll">
                <table className="tabla-simple">
                  <thead>
                    <tr>
                      <th>Código</th>
                      <th>Niño/Niña/Adol. (NNA)</th>
                      <th>Fecha</th>
                      <th>Estado</th>
                      <th>Prioridad</th>
                    </tr>
                  </thead>
                  <tbody>
                    {representanteSeleccionado.expedientes.map((exp) => (
                      <tr key={exp.id}>
                        <td>{exp.codigo}</td>
                        <td>{exp.nna_nombre}</td>
                        <td>{formatearFecha(exp.fecha)}</td>
                        <td>{exp.estatus}</td>
                        <td>{exp.prioridad}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                </div>
              </div>
            )}

            <div className="detalle-footer">
              <button className="btn-secondary" onClick={() => setMostrarDetalle(false)}>
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}

      <PinModalWrapper />
      
      <ConfirmarModal
        isOpen={confirmarModal.abierto}
        onClose={() => setConfirmarModal({ abierto: false, action: null })}
        onConfirm={() => confirmarModal.action && confirmarModal.action()}
        titulo={confirmarModal.titulo}
        mensaje={confirmarModal.mensaje}
        tipo={confirmarModal.tipo}
      />
      
      <Toast
        message={toast.mensaje}
        type={toast.tipo}
        isVisible={toast.visible}
        onClose={() => setToast({ mensaje: "", tipo: "success", visible: false })}
      />
    </div>
  );
}
