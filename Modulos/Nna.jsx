import { useEffect, useState, useRef } from "react";
import DataTable from "react-data-table-component";
import * as XLSX from "xlsx";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { api } from "../src/api";
import { membretePDF, pieDePaginaPDF, hojaConMembrete } from "../src/exportar";
import { useBusquedaDiferida } from "../src/hooks/useBusquedaDiferida";
import { usePinAction } from "../src/hooks/usePinAction";
import { formatearFecha, fechaParaInput } from "../src/formato";
import { estilosTabla } from "../src/tablaEstilos";
import Campo from "../componentes/Campo";
import { EntradaDocumento, EntradaFecha, LIMITES } from "../componentes/entradas";
import { AYUDAS_NNA } from "../src/ayudas";
import { textoSoloLetras, fechaMaximaNacimiento } from "../src/validaciones";
import ConfirmarModal from "../componentes/ConfirmarModal";
import Toast from "../componentes/Toast";
import LeyendaObligatorio from "../componentes/LeyendaObligatorio";
import "./css/Expedientes.css";

export default function Nna() {
  const [nna, setNna] = useState([]);
  const [busqueda, setBusqueda] = useState("");
  const [mostrarModal, setMostrarModal] = useState(false);
  const [nnaSeleccionado, setNnaSeleccionado] = useState(null);
  const [mostrarDetalle, setMostrarDetalle] = useState(false);
  const [cargando, setCargando] = useState(true);
  const [errores, setErrores] = useState({});
  const { executeWithPin, PinModalWrapper } = usePinAction();
  const [toast, setToast] = useState({ mensaje: "", tipo: "success", visible: false });
  const [confirmarModal, setConfirmarModal] = useState({ abierto: false, titulo: "", mensaje: "", tipo: "info", action: null });
  const [advertenciaDocumento, setAdvertenciaDocumento] = useState("");
  const [advertenciaDuplicado, setAdvertenciaDuplicado] = useState("");
  const timeoutDocumentoRef = useRef(null);
  const timeoutDuplicadoRef = useRef(null);

  const [form, setForm] = useState({
    documento_identidad: "",
    nombres: "",
    apellidos: "",
    fecha_nacimiento: "",
    sexo: "",
    lugar_nacimiento: "",
    observaciones: "",
  });

  // Limpiar timeouts al desmontar
  useEffect(() => {
    return () => {
      if (timeoutDocumentoRef.current) clearTimeout(timeoutDocumentoRef.current);
      if (timeoutDuplicadoRef.current) clearTimeout(timeoutDuplicadoRef.current);
    };
  }, []);

  const cargarNna = async (search = busqueda) => {
    try {
      setCargando(true);
      const data = await api.getNna(search.trim() ? { search: search.trim() } : {});
      setNna(data);
    } catch (error) {
      console.error("Error cargando NNA:", error);
    } finally {
      setCargando(false);
    }
  };

  const busquedaDiferida = useBusquedaDiferida(busqueda);

  useEffect(() => {
    cargarNna(busquedaDiferida);
  }, [busquedaDiferida]);

  const nnaFiltrado = nna;

  const validarDocumento = (documento) => {
    if (!documento) return true; // El documento es opcional
    // Formato venezolano: V-12345678 o E-12345678
    const regex = /^[VE]-?\d{6,8}$/i;
    return regex.test(documento);
  };

  const validarFechaNacimiento = (fecha) => {
    if (!fecha) return false;
    const fechaNacimiento = new Date(fecha);
    const hoy = new Date();
    if (fechaNacimiento > hoy) return false;
    
    // Validar que sea menor de 18 años (nacido después de la fecha de hace 18 años)
    const fechaMinima = new Date(hoy.getFullYear() - 18, hoy.getMonth(), hoy.getDate());
    return fechaNacimiento > fechaMinima;
  };

  const validar = () => {
    const nuevosErrores = {};

    // Documento de identidad es opcional, pero si se ingresa debe ser válido y único
    if (form.documento_identidad.trim() && !validarDocumento(form.documento_identidad)) {
      nuevosErrores.documento_identidad = "Formato inválido (V-12345678 o E-12345678)";
    } else if (
      form.documento_identidad.trim() &&
      nna.some(
        (n) =>
          n.documento_identidad === form.documento_identidad.trim() &&
          n.id !== nnaSeleccionado?.id
      )
    ) {
      nuevosErrores.documento_identidad = "Este documento ya está registrado";
    }

    if (!form.nombres.trim()) {
      nuevosErrores.nombres = "Los nombres son obligatorios";
    }

    if (!form.apellidos.trim()) {
      nuevosErrores.apellidos = "Los apellidos son obligatorios";
    }

    if (!form.fecha_nacimiento) {
      nuevosErrores.fecha_nacimiento = "La fecha de nacimiento es obligatoria";
    } else if (!validarFechaNacimiento(form.fecha_nacimiento)) {
      nuevosErrores.fecha_nacimiento = "La fecha no puede ser futura y debe ser menor de 18 años";
    }

    if (!form.sexo) {
      nuevosErrores.sexo = "El sexo es obligatorio";
    }

    setErrores(nuevosErrores);
    return Object.keys(nuevosErrores).length === 0;
  };

  // Verificación de duplicados por nombre + fecha + sexo en tiempo real
  const verificarDuplicado = async () => {
    if (!form.nombres.trim() || !form.apellidos.trim() || !form.fecha_nacimiento || !form.sexo) {
      return;
    }

    try {
      const resultado = await api.verificarDuplicadoNna({
        nombres: form.nombres.trim(),
        apellidos: form.apellidos.trim(),
        fecha_nacimiento: form.fecha_nacimiento,
        sexo: form.sexo,
        exclude_id: nnaSeleccionado?.id,
      });

      if (resultado.existe) {
        const existente = resultado.nna;
        setAdvertenciaDuplicado(
          `⚠️ Ya existe un registro con estos datos: ${existente.codigo_interno} - ${existente.nombres} ${existente.apellidos}` +
          (existente.documento_identidad ? ` (Doc: ${existente.documento_identidad})` : "") +
          `. Considere usar el registro existente.`
        );
      } else {
        setAdvertenciaDuplicado("");
      }
    } catch {
      setAdvertenciaDuplicado("");
    }
  };

  // Verificación de documento en tiempo real
  const verificarDocumentoEnTiempoReal = async (documento) => {
    if (!documento.trim() || !validarDocumento(documento)) {
      setAdvertenciaDocumento("");
      return;
    }

    try {
      const resultado = await api.verificarDocumentoNna(documento);
      if (resultado.existe) {
        const existente = resultado.nna;
        // No advertir si estamos editando el mismo registro
        if (nnaSeleccionado && existente.id === nnaSeleccionado.id) {
          setAdvertenciaDocumento("");
          return;
        }
        setAdvertenciaDocumento(
          `⚠️ Este documento ya está registrado a nombre de ${existente.nombres} ${existente.apellidos}${existente.codigo_interno ? ` (${existente.codigo_interno})` : ""}.`
        );
      } else {
        setAdvertenciaDocumento("");
      }
    } catch {
      setAdvertenciaDocumento("");
    }
  };

  const abrirNuevo = () => {
    setForm({
      documento_identidad: "",
      nombres: "",
      apellidos: "",
      fecha_nacimiento: "",
      sexo: "",
      lugar_nacimiento: "",
      observaciones: "",
    });
    setNnaSeleccionado(null);
    setMostrarModal(true);
    setAdvertenciaDocumento("");
    setAdvertenciaDuplicado("");
  };

  const abrirEdicion = (item) => {
    setForm({
      documento_identidad: item.documento_identidad || "",
      nombres: item.nombres || "",
      apellidos: item.apellidos || "",
      fecha_nacimiento: fechaParaInput(item.fecha_nacimiento),
      sexo: item.sexo || "",
      lugar_nacimiento: item.lugar_nacimiento || "",
      observaciones: item.observaciones || "",
    });
    setNnaSeleccionado(item);
    setMostrarModal(true);
    setAdvertenciaDocumento("");
    setAdvertenciaDuplicado("");
  };

  const abrirDetalle = async (item) => {
    setNnaSeleccionado(item);
    setMostrarDetalle(true);

    try {
      setNnaSeleccionado(await api.getNnaById(item.id));
    } catch (error) {
      console.error("Error cargando el detalle del NNA:", error);
    }
  };

  const guardar = async () => {
    if (!validar()) return;

    const titulo = nnaSeleccionado ? "Editar NNA" : "Crear NNA";
    const mensaje = nnaSeleccionado
      ? `¿Está seguro de que desea editar el registro de ${form.nombres} ${form.apellidos}?`
      : `¿Está seguro de que desea registrar a ${form.nombres} ${form.apellidos}?`;

    setConfirmarModal({
      abierto: true,
      titulo,
      mensaje,
      tipo: "info",
      action: async () => {
        try {
          if (nnaSeleccionado) {
            await executeWithPin(async (pin) => {
              await api.updateNna(nnaSeleccionado.id, form, pin);
            }, "Editar NNA");
          } else {
            await executeWithPin(async (pin) => {
              await api.createNna(form, pin);
            }, "Crear NNA");
          }
          await cargarNna();
          setMostrarModal(false);
          setErrores({});
          setToast({
            mensaje: nnaSeleccionado ? "NNA editado correctamente" : "NNA registrado correctamente",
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

  // Se exporta lo que hay en pantalla, con el filtro de búsqueda ya aplicado.
  const filasExportables = () =>
    nnaFiltrado.map((n) => ({
      "Código Interno": n.codigo_interno,
      Nombres: n.nombres,
      Apellidos: n.apellidos,
      Documento: n.documento_identidad || "",
      "Fecha de nacimiento": formatearFecha(n.fecha_nacimiento),
      Sexo: n.sexo,
      "Lugar de nacimiento": n.lugar_nacimiento || "",
      Expedientes: n.expedientes_count ?? 0,
    }));

  const exportarExcel = () => {
    const ws = hojaConMembrete(filasExportables(), "REGISTRO DE NIÑOS, NIÑAS Y ADOLESCENTES");
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "NNA");
    XLSX.writeFile(wb, "nna.xlsx");
  };

  const exportarPDF = () => {
    const doc = new jsPDF();

    const inicioY = membretePDF(doc, "REGISTRO DE NIÑOS, NIÑAS Y ADOLESCENTES");

    autoTable(doc, {
      startY: inicioY,
      head: [["Código", "Nombres", "Apellidos", "Documento", "F. nacimiento", "Sexo", "Expedientes"]],
      body: filasExportables().map((n) => [
        n["Código Interno"],
        n.Nombres,
        n.Apellidos,
        n.Documento,
        n["Fecha de nacimiento"],
        n.Sexo,
        n.Expedientes,
      ]),
      styles: { fontSize: 9, cellPadding: 3 },
      headStyles: { fillColor: [184, 212, 232] },
    });

    pieDePaginaPDF(doc);

    doc.save("nna.pdf");
  };

  const columnas = [
    { name: "Código", selector: (r) => r.codigo_interno, sortable: true, width: "130px" },
    { name: "Nombres", selector: (r) => r.nombres, sortable: true },
    { name: "Apellidos", selector: (r) => r.apellidos, sortable: true },
    { 
      name: "Documento", 
      selector: (r) => r.documento_identidad || "—",
      sortable: true,
      width: "140px",
    },
    {
      name: "Fecha Nac.",
      selector: (r) => r.fecha_nacimiento || "",
      format: (r) => formatearFecha(r.fecha_nacimiento),
      sortable: true,
      width: "120px",
    },
    { name: "Sexo", selector: (r) => r.sexo, width: "100px" },
    {
      name: "Expedientes",
      selector: (r) => r.expedientes_count ?? 0,
      width: "110px",
    },
    {
      name: "Acciones",
      cell: (row) => (
        <div style={{ display: "flex", gap: "8px" }}>
          <button className="btn-secondary" onClick={() => abrirDetalle(row)}>
            Ver
          </button>
          <button className="btn-secondary" onClick={() => abrirEdicion(row)}>
            Editar
          </button>
        </div>
      ),
      width: "150px",
    },
  ];

  return (
    <div className="modulo">
      <div className="cabeceraModulo">
        <div>
          <h2>Gestión de Niños, Niñas y Adolescentes (NNA)</h2>
          <p>Registro y consulta de NNA</p>
        </div>
        <button className="botonPrimario" onClick={abrirNuevo}>
          + Nuevo NNA
        </button>
      </div>

      <div className="toolbar">
        <input
          type="text"
          placeholder="Buscar por código, nombre, apellido o documento..."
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
        data={nnaFiltrado}
        progressPending={cargando}
        pagination
        highlightOnHover
        noDataComponent="No hay NNA registrados"
      />

      {mostrarModal && (
        <div className="expedientes-modal-overlay" onClick={() => setMostrarModal(false)}>
          <div className="expedientes-modal modal-nuevo" onClick={(e) => e.stopPropagation()}>
            <div className="expedientes-modal-header">
              <div>
                <span className="expedientes-badge">Registro de NNA</span>
                <h3>{nnaSeleccionado ? `Editar ${nnaSeleccionado.nombres} ${nnaSeleccionado.apellidos}` : "Nuevo NNA"}</h3>
                <p>
                  Datos del niño, niña o adolescente. Los campos marcados con{" "}
                  <b>*</b> son obligatorios. El documento de identidad es opcional.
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
                  value={nnaSeleccionado?.codigo_interno || "Se generará al guardar"}
                  disabled
                  style={{ background: "#f0f0f0", cursor: "not-allowed" }}
                />
              </Campo>

              <Campo
                label="Documento de Identidad (opcional)"
                ayuda={AYUDAS_NNA.documento_identidad}
                error={errores.documento_identidad}
              >
                <EntradaDocumento
                  value={form.documento_identidad}
                  onChange={(valor) => {
                    setForm({ ...form, documento_identidad: valor });
                    setErrores({ ...errores, documento_identidad: "" });
                    // Verificación en tiempo real con debounce
                    if (timeoutDocumentoRef.current) clearTimeout(timeoutDocumentoRef.current);
                    timeoutDocumentoRef.current = setTimeout(() => {
                      verificarDocumentoEnTiempoReal(valor);
                    }, 600);
                  }}
                  className={errores.documento_identidad ? "error" : ""}
                />
                {advertenciaDocumento && !errores.documento_identidad && (
                  <small style={{ color: "#856404", display: "block", marginTop: "4px" }}>
                    {advertenciaDocumento}
                  </small>
                )}
              </Campo>

              <Campo
                label="Nombres *"
                ayuda={AYUDAS_NNA.nombres}
                error={errores.nombres}
              >
                <input
                  type="text"
                  value={form.nombres}
                  maxLength={LIMITES.nombres}
                  onChange={(e) => {
                    // No permitir números
                    const valor = e.target.value.replace(/[0-9]/g, '').toUpperCase();
                    setForm({ ...form, nombres: valor });
                    setErrores({ ...errores, nombres: "" });
                    // Verificar duplicado después de escribir nombre y apellido
                    if (timeoutDuplicadoRef.current) clearTimeout(timeoutDuplicadoRef.current);
                    timeoutDuplicadoRef.current = setTimeout(() => {
                      if (form.apellidos && form.fecha_nacimiento && form.sexo) {
                        verificarDuplicado();
                      }
                    }, 800);
                  }}
                  className={errores.nombres ? "error" : ""}
                />
              </Campo>

              <Campo
                label="Apellidos *"
                ayuda={AYUDAS_NNA.apellidos}
                error={errores.apellidos}
              >
                <input
                  type="text"
                  value={form.apellidos}
                  maxLength={LIMITES.apellidos}
                  onChange={(e) => {
                    // No permitir números
                    const valor = e.target.value.replace(/[0-9]/g, '').toUpperCase();
                    setForm({ ...form, apellidos: valor });
                    setErrores({ ...errores, apellidos: "" });
                    if (timeoutDuplicadoRef.current) clearTimeout(timeoutDuplicadoRef.current);
                    timeoutDuplicadoRef.current = setTimeout(() => {
                      if (form.nombres && form.fecha_nacimiento && form.sexo) {
                        verificarDuplicado();
                      }
                    }, 800);
                  }}
                  className={errores.apellidos ? "error" : ""}
                />
              </Campo>

              <Campo
                label="Fecha de Nacimiento *"
                ayuda="Solo se permiten menores de 18 años"
                error={errores.fecha_nacimiento}
              >
                <EntradaFecha
                  value={form.fecha_nacimiento}
                  onChange={(valor) => {
                    setForm({ ...form, fecha_nacimiento: valor });
                    setErrores({ ...errores, fecha_nacimiento: "" });
                    if (timeoutDuplicadoRef.current) clearTimeout(timeoutDuplicadoRef.current);
                    timeoutDuplicadoRef.current = setTimeout(() => {
                      if (form.nombres && form.apellidos && form.sexo) {
                        verificarDuplicado();
                      }
                    }, 800);
                  }}
                  min={fechaMaximaNacimiento()}
                  className={errores.fecha_nacimiento ? "error" : ""}
                />
              </Campo>

              <Campo
                label="Sexo *"
                ayuda={AYUDAS_NNA.sexo}
                error={errores.sexo}
              >
                <select
                  value={form.sexo}
                  onChange={(e) => {
                    setForm({ ...form, sexo: e.target.value });
                    setErrores({ ...errores, sexo: "" });
                    if (timeoutDuplicadoRef.current) clearTimeout(timeoutDuplicadoRef.current);
                    timeoutDuplicadoRef.current = setTimeout(() => {
                      if (form.nombres && form.apellidos && form.fecha_nacimiento) {
                        verificarDuplicado();
                      }
                    }, 800);
                  }}
                  className={errores.sexo ? "error" : ""}
                >
                  <option value="">Seleccione</option>
                  <option value="Masculino">Masculino</option>
                  <option value="Femenino">Femenino</option>
                </select>
              </Campo>

              <Campo
                label="Lugar de Nacimiento"
                ayuda={AYUDAS_NNA.lugar_nacimiento}
                error={errores.lugar_nacimiento}
              >
                <input
                  type="text"
                  value={form.lugar_nacimiento}
                  onChange={(e) => setForm({ ...form, lugar_nacimiento: e.target.value })}
                />
              </Campo>

              <Campo
                label="Observaciones"
                ayuda={AYUDAS_NNA.observaciones}
                error={errores.observaciones}
                ancho
              >
                <textarea
                  value={form.observaciones}
                  onChange={(e) => setForm({ ...form, observaciones: e.target.value })}
                  rows={3}
                />
              </Campo>
            </div>

            <div className="detalle-footer">
              <button className="btn-secondary" onClick={() => setMostrarModal(false)}>
                Cancelar
              </button>
              <button className="btn-primary" onClick={guardar}>
                {nnaSeleccionado ? "Actualizar" : "Crear"}
              </button>
            </div>
          </div>
        </div>
      )}

      {mostrarDetalle && nnaSeleccionado && (
        <div className="expedientes-modal-overlay" onClick={() => setMostrarDetalle(false)}>
          <div className="expedientes-modal" onClick={(e) => e.stopPropagation()}>
            <div className="expedientes-modal-header">
              <div>
                <span className="expedientes-badge">Detalle de NNA</span>
                <h3>
                  {nnaSeleccionado.nombres} {nnaSeleccionado.apellidos}
                </h3>
                <p>{nnaSeleccionado.codigo_interno}</p>
              </div>

              <button className="btn-close" onClick={() => setMostrarDetalle(false)}>
                ✕
              </button>
            </div>

            <div className="detalle-grid">
              <div>
                <strong>Código Interno:</strong>
                <p>{nnaSeleccionado.codigo_interno}</p>
              </div>
              <div>
                <strong>Documento:</strong>
                <p>{nnaSeleccionado.documento_identidad || "No registrado"}</p>
              </div>
              <div>
                <strong>Nombre Completo:</strong>
                <p>{nnaSeleccionado.nombres} {nnaSeleccionado.apellidos}</p>
              </div>
              <div>
                <strong>Fecha de Nacimiento:</strong>
                <p>{formatearFecha(nnaSeleccionado.fecha_nacimiento)}</p>
              </div>
              <div>
                <strong>Sexo:</strong>
                <p>{nnaSeleccionado.sexo}</p>
              </div>
              <div>
                <strong>Lugar de Nacimiento:</strong>
                <p>{nnaSeleccionado.lugar_nacimiento || "No registrado"}</p>
              </div>
              <div>
                <strong>Observaciones:</strong>
                <p>{nnaSeleccionado.observaciones || "Sin observaciones"}</p>
              </div>
            </div>

            {nnaSeleccionado.expedientes && nnaSeleccionado.expedientes.length > 0 && (
              <div style={{ marginTop: "20px" }}>
                <h4>Expedientes Asociados ({nnaSeleccionado.expedientes.length})</h4>
                <div className="tabla-scroll">
                <table className="tabla-simple">
                  <thead>
                    <tr>
                      <th>Código</th>
                      <th>Fecha</th>
                      <th>Estado</th>
                      <th>Prioridad</th>
                    </tr>
                  </thead>
                  <tbody>
                    {nnaSeleccionado.expedientes.map((exp) => (
                      <tr key={exp.id}>
                        <td>{exp.codigo}</td>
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
