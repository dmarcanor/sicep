import { useEffect, useState } from "react";
import "./css/RecepcionURD.css";
import { api } from "../src/api";
import { usePinAction } from "../src/hooks/usePinAction";
import { formatearFecha, hoyISO } from "../src/formato";
import Campo from "../componentes/Campo";
import { AYUDAS_EXPEDIENTE } from "../src/ayudas";
import SelectorConAlta, {
  CAMPOS_NNA,
  CAMPOS_REPRESENTANTE,
  etiquetaNna,
  etiquetaRepresentante,
} from "../componentes/SelectorConAlta";

export default function RecepcionURD() {
  const [errores, setErrores] = useState({});

  const [reincidencia, setReincidencia] = useState(null);
  const [mostrarModal, setMostrarModal] = useState(false);

  const [nnas, setNnas] = useState([]);
  const [representantes, setRepresentantes] = useState([]);
  const [registrando, setRegistrando] = useState(false);
  const [ultimoCodigo, setUltimoCodigo] = useState("");

  const { executeWithPin, PinModalWrapper } = usePinAction();

  const [formulario, setFormulario] = useState({
    nna_id: null,
    representante_id: null,
    fecha: hoyISO(),
    sector: "",
    prioridad: "Media",
    tipificacion: "",
    causa: "",
  });

  useEffect(() => {
    api.getNna().then(setNnas).catch(console.error);
    api.getRepresentantes().then(setRepresentantes).catch(console.error);
  }, []);

  const actualizar = (e) => {
    setFormulario((prev) => ({ ...prev, [e.target.name]: e.target.value }));
    setErrores((prev) => ({ ...prev, [e.target.name]: false }));
  };

  // La reincidencia se evalúa contra el historial real del NNA seleccionado.
  const seleccionarNna = async (id) => {
    setFormulario((prev) => ({ ...prev, nna_id: id }));
    setErrores((prev) => ({ ...prev, nna_id: false }));
    setReincidencia(null);
    setMostrarModal(false);

    if (!id) return;

    try {
      const resultado = await api.getExpedientesAbiertosNna(id);

      if (resultado?.total > 0) {
        setReincidencia({
          tiene_historial: true,
          cantidad_expedientes: resultado.total,
        });
        setMostrarModal(true);
      }
    } catch (error) {
      console.error("Error verificando expedientes del NNA:", error);
    }
  };

  const crearNna = async (datos) => {
    const creado = await executeWithPin(
      (pin) => api.createNna(datos, pin),
      "Registrar NNA"
    );
    setNnas((prev) => [...prev, creado]);
    return creado;
  };

  const crearRepresentante = async (datos) => {
    const creado = await executeWithPin(
      (pin) => api.createRepresentante(datos, pin),
      "Registrar representante"
    );
    setRepresentantes((prev) => [...prev, creado]);
    return creado;
  };

  const verificarDuplicadoNna = async (datos) => {
    return api.verificarDuplicadoNna({
      nombres: datos.nombres,
      apellidos: datos.apellidos,
      fecha_nacimiento: datos.fecha_nacimiento,
      sexo: datos.sexo,
    });
  };

  const verificarDuplicadoRepresentante = async (datos) => {
    return api.verificarDuplicadoRepresentante({
      nombres: datos.nombres,
      apellidos: datos.apellidos,
      cedula: datos.cedula || null,
    });
  };

  const validar = () => {
    const nuevosErrores = {};

    if (!formulario.nna_id) nuevosErrores.nna_id = "Seleccione el Niño, Niña o Adolescente.";
    if (!formulario.representante_id)
      nuevosErrores.representante_id = "Seleccione el representante.";
    if (!formulario.fecha) {
      nuevosErrores.fecha = "Indique la fecha de ingreso.";
    } else if (formulario.fecha > hoyISO()) {
      nuevosErrores.fecha = "La fecha del expediente no puede ser futura.";
    }
    if (!formulario.sector.trim()) nuevosErrores.sector = "Indique el sector.";
    if (!formulario.prioridad) nuevosErrores.prioridad = "Seleccione la prioridad.";

    setErrores(nuevosErrores);
    return Object.keys(nuevosErrores).length === 0;
  };

  const registrar = async () => {
    if (!validar()) return;

    setRegistrando(true);

    try {
      await executeWithPin(async (pin) => {
        const creado = await api.createExpediente(
          {
            nna_id: formulario.nna_id,
            representante_id: formulario.representante_id,
            fecha: formulario.fecha,
            sector: formulario.sector.trim(),
            prioridad: formulario.prioridad,
            tipificacion: formulario.tipificacion || null,
            causa: formulario.causa || null,
          },
          pin
        );

        setUltimoCodigo(creado.codigo);
        setFormulario({
          nna_id: null,
          representante_id: null,
          fecha: hoyISO(),
          sector: "",
          prioridad: "Media",
          tipificacion: "",
          causa: "",
        });
        setReincidencia(null);
      }, "Registrar expediente");
    } catch (error) {
      if (error.message !== "Acción cancelada") {
        alert(error.message || "Error al registrar el expediente");
      }
    } finally {
      setRegistrando(false);
    }
  };

  return (
    <div className="recepcion-urd">
      <PinModalWrapper />

      {mostrarModal && reincidencia && (
        <div
          className="expedientes-modal-overlay"
          onClick={() => setMostrarModal(false)}
        >
          <div
            className="expedientes-modal alerta-reincidencia"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="expedientes-modal-header">
              <div>
                <span className="expedientes-badge">Alerta de reincidencia</span>
                <h3>⚠️ Este NNA ya tiene expedientes</h3>
                <p>
                  Posee {reincidencia.cantidad_expedientes} expediente(s)
                  previo(s) registrado(s). Se sugiere revisar el historial del
                  caso y evaluar la severidad de la medida.
                </p>
              </div>

              <button className="btn-close" onClick={() => setMostrarModal(false)}>
                ✕
              </button>
            </div>

            <div className="detalle-footer">
              <button
                className="btn-primary"
                onClick={() => setMostrarModal(false)}
              >
                Entendido
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="recepcion-header">
        <div>
          <span className="recepcion-badge">Recepción Inicial</span>

          <h2>Recepción y Control de Ingresos</h2>

          <p>
            Registro institucional para la apertura de expedientes de niños,
            niñas y adolescentes.
          </p>
        </div>
      </div>

      {reincidencia?.tiene_historial && (
        <div className="alerta-banner">
          ⚠️ Alerta de Reincidencia: Este NNA posee{" "}
          {reincidencia.cantidad_expedientes} expediente(s) previo(s)
          registrado(s).
        </div>
      )}

      {ultimoCodigo && (
        <div className="alerta-banner" style={{ background: "#e7f6ec", color: "#1d6f42" }}>
          ✔ Expediente {ultimoCodigo} registrado correctamente.
        </div>
      )}

      <div className="recepcion-resumen">
        <div className="recepcion-kpi">
          <span>Código de expediente</span>
          <strong>Se genera al registrar</strong>
        </div>

        <div className="recepcion-kpi">
          <span>Fecha de ingreso</span>
          <strong>{formatearFecha(formulario.fecha)}</strong>
        </div>

        <div className="recepcion-kpi">
          <span>Estado</span>
          <strong className="estado-activo">Recepción</strong>
        </div>
      </div>

      <div className="recepcion-grid">
        <div className="recepcion-panel">
          <h3>Datos del Niño, Niña o Adolescente</h3>

          <div className="recepcion-form">
            <SelectorConAlta
              label="Niño, Niña o Adolescente (NNA) *"
              value={formulario.nna_id}
              onChange={seleccionarNna}
              opciones={nnas}
              getEtiqueta={etiquetaNna}
              camposAlta={CAMPOS_NNA}
              onCrear={crearNna}
              onVerificarDuplicado={verificarDuplicadoNna}
              error={errores.nna_id}
                ayuda={AYUDAS_EXPEDIENTE.nna}
              placeholder="Seleccione un NNA"
              textoAlta="+ Nuevo NNA"
            />
          </div>
        </div>

        <div className="recepcion-panel">
          <h3>Datos del Representante</h3>

          <div className="recepcion-form">
            <SelectorConAlta
              label="Representante *"
              value={formulario.representante_id}
              onChange={(id) =>
                setFormulario((prev) => ({ ...prev, representante_id: id }))
              }
              opciones={representantes}
              getEtiqueta={etiquetaRepresentante}
              camposAlta={CAMPOS_REPRESENTANTE}
              onCrear={crearRepresentante}
              onVerificarDuplicado={verificarDuplicadoRepresentante}
              error={errores.representante_id}
                ayuda={AYUDAS_EXPEDIENTE.representante}
              placeholder="Seleccione un representante"
              textoAlta="+ Nuevo representante"
            />
          </div>
        </div>

        <div className="recepcion-panel">
          <h3>Datos del Caso</h3>

          <div className="recepcion-form">
            <Campo
              label="Fecha *"
              ayuda={AYUDAS_EXPEDIENTE.fecha}
              error={errores.fecha}
            >
              <input
                type="date"
                name="fecha"
                value={formulario.fecha}
                onChange={actualizar}
                max={hoyISO()}
                className={errores.fecha ? "error" : ""}
              />
              {errores.fecha && (
                <small style={{ color: "#c0392b", display: "block", marginTop: "4px" }}>
                  {errores.fecha}
                </small>
              )}
            </Campo>

            <Campo
              label="Sector *"
              ayuda={AYUDAS_EXPEDIENTE.sector}
              error={errores.sector}
            >
              <input
                name="sector"
                value={formulario.sector}
                onChange={actualizar}
                maxLength={60}
                className={errores.sector ? "error" : ""}
                placeholder="Ej. Centro, Guariquén..."
              />
            </Campo>

            <Campo
              label="Prioridad *"
              ayuda={AYUDAS_EXPEDIENTE.prioridad}
              error={errores.prioridad}
            >
              <select
                name="prioridad"
                value={formulario.prioridad}
                onChange={actualizar}
                className={errores.prioridad ? "error" : ""}
              >
                <option>Baja</option>
                <option>Media</option>
                <option>Alta</option>
              </select>
            </Campo>

            <Campo
              label="Tipificación"
              ayuda={AYUDAS_EXPEDIENTE.tipificacion}
              error={errores.tipificacion}
            >
              <select
                name="tipificacion"
                value={formulario.tipificacion}
                onChange={actualizar}
              >
                <option value="">Seleccione</option>
                <option>Maltrato Físico</option>
                <option>Abuso Sexual</option>
                <option>Negligencia</option>
                <option>Acoso Escolar</option>
                <option>Trabajo Infantil</option>
                <option>Violencia Psicológica</option>
                <option>Abandono</option>
                <option>Explotación</option>
                <option>Otro</option>
              </select>
            </Campo>

            <Campo
              label="Causa"
              ayuda={AYUDAS_EXPEDIENTE.causa}
              error={errores.causa}
              ancho
            >
              <textarea
                name="causa"
                value={formulario.causa}
                onChange={actualizar}
                rows={3}
                placeholder="Describa la causa del expediente"
              />
            </Campo>
          </div>
        </div>
      </div>

      <div className="recepcion-footer">
        <button
          className="recepcion-btn-principal"
          onClick={registrar}
          disabled={registrando}
        >
          {registrando
            ? "Registrando..."
            : "Registrar Caso y Generar Expediente"}
        </button>
      </div>
    </div>
  );
}
