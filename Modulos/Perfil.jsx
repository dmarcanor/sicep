import { useEffect, useState } from "react";
import "./css/Perfil.css";
import { api } from "../src/api";
import { usePinAction } from "../src/hooks/usePinAction";
import { EntradaDigitos, EntradaTelefono } from "../componentes/entradas";
import PasswordInput from "../componentes/PasswordInput";
import LeyendaObligatorio from "../componentes/LeyendaObligatorio";

const PREGUNTAS_DISPONIBLES = [
  "¿Cuál es el nombre de tu primera mascota?",
  "¿En qué ciudad naciste?",
  "¿Cuál es tu comida favorita?",
  "¿Cuál es el nombre de tu mejor amigo de la infancia?",
  "¿Cuál es tu película favorita?",
  "¿En qué calle creciste?",
  "¿Cuál es el segundo nombre de tu madre?",
  "¿Cuál es tu libro favorito?",
  "¿Cuál es el nombre de tu escuela primaria?",
  "¿Cuál es tu color favorito?",
];

export default function Perfil({ usuarioBase }) {

  const [perfil, setPerfil] = useState({
    name: "",
    email: "",
    phone: "",
    position: "",
  });

  const [errores, setErrores] = useState({});
  const [mensaje, setMensaje] = useState("");
  const { executeWithPin, PinModalWrapper } = usePinAction();

  const [pines, setPines] = useState({ actual: "", nuevo: "", repetir: "" });
  const [errorPin, setErrorPin] = useState("");
  const [cambiandoPin, setCambiandoPin] = useState(false);

  const [claves, setClaves] = useState({ actual: "", nueva: "", repetir: "" });
  const [errorClave, setErrorClave] = useState("");
  const [cambiandoClave, setCambiandoClave] = useState(false);

  const [preguntasConfig, setPreguntasConfig] = useState([
    { pregunta: "", respuesta: "" },
    { pregunta: "", respuesta: "" },
  ]);
  const [errorPreguntas, setErrorPreguntas] = useState("");
  const [guardandoPreguntas, setGuardandoPreguntas] = useState(false);
  const [preguntasCargadas, setPreguntasCargadas] = useState(false);

  const cambiarContrasena = async () => {
    if (!claves.actual) {
      setErrorClave("Indique su contraseña actual.");
      return;
    }
    if (claves.nueva.length < 8) {
      setErrorClave(`La contraseña nueva debe tener al menos 8 caracteres (tiene ${claves.nueva.length}).`);
      return;
    }
    if (!/[A-Za-z]/.test(claves.nueva) || !/[0-9]/.test(claves.nueva)) {
      setErrorClave("La contraseña nueva debe combinar letras y números.");
      return;
    }
    if (claves.nueva !== claves.repetir) {
      setErrorClave("La contraseña nueva y su repetición no coinciden.");
      return;
    }

    setErrorClave("");
    setCambiandoClave(true);

    try {
      await executeWithPin(
        (pin) => api.changePassword(claves.actual, claves.nueva, pin),
        "Cambiar contraseña",
      );
      setClaves({ actual: "", nueva: "", repetir: "" });
      setMensaje("Contraseña actualizada correctamente");
      setTimeout(() => setMensaje(""), 4000);
    } catch (error) {
      if (error.message !== "Acción cancelada") {
        setErrorClave(error.message || "No se pudo cambiar la contraseña.");
      }
    } finally {
      setCambiandoClave(false);
    }
  };

  const cambiarPin = async () => {
    if (pines.nuevo.length < 4 || pines.nuevo.length > 6) {
      setErrorPin("El PIN nuevo debe tener entre 4 y 6 dígitos.");
      return;
    }
    if (pines.nuevo !== pines.repetir) {
      setErrorPin("El PIN nuevo y su repetición no coinciden.");
      return;
    }
    if (!pines.actual) {
      setErrorPin("Indique su PIN actual.");
      return;
    }

    setErrorPin("");
    setCambiandoPin(true);

    try {
      await api.changePin(pines.actual, pines.nuevo);
      setPines({ actual: "", nuevo: "", repetir: "" });
      setMensaje("PIN actualizado correctamente");
      setTimeout(() => setMensaje(""), 4000);
    } catch (error) {
      setErrorPin(error.message || "No se pudo cambiar el PIN.");
    } finally {
      setCambiandoPin(false);
    }
  };

  const guardarPreguntas = async () => {
    // Validar que ambas preguntas estén seleccionadas y respondidas
    if (!preguntasConfig[0].pregunta || !preguntasConfig[1].pregunta) {
      setErrorPreguntas("Seleccione dos preguntas de seguridad.");
      return;
    }
    if (!preguntasConfig[0].respuesta.trim() || !preguntasConfig[1].respuesta.trim()) {
      setErrorPreguntas("Responda ambas preguntas de seguridad.");
      return;
    }
    if (preguntasConfig[0].respuesta.trim().length < 2 || preguntasConfig[1].respuesta.trim().length < 2) {
      setErrorPreguntas("Las respuestas deben tener al menos 2 caracteres.");
      return;
    }

    setErrorPreguntas("");
    setGuardandoPreguntas(true);

    try {
      await executeWithPin(
        (pin) =>
          api.configurarPreguntas(
            preguntasConfig.map((p) => ({
              pregunta: p.pregunta,
              respuesta: p.respuesta.trim(),
            })),
            pin
          ),
        "Configurar preguntas de seguridad"
      );
      setMensaje("Preguntas de seguridad configuradas correctamente");
      setTimeout(() => setMensaje(""), 4000);
    } catch (error) {
      if (error.message !== "Acción cancelada") {
        setErrorPreguntas(error.message || "No se pudieron configurar las preguntas.");
      }
    } finally {
      setGuardandoPreguntas(false);
    }
  };

  useEffect(() => {
    cargarPerfil();
  }, []);

  const cargarPerfil = async () => {
    try {
      const data = await api.getMe();
      setPerfil({
        name: data.name || "",
        email: data.email || "",
        phone: data.phone || "",
        position: data.position || "",
      });
    } catch (error) {
      console.error("Error cargando perfil:", error);
    }
  };

  const manejarCambio = (e) => {
    const { name, value } = e.target;
    
    // Convertir a mayúsculas campos de texto (excepto email y password)
    let valorTransformado = value;
    if (name !== 'email' && name !== 'password' && name !== 'phone') {
      valorTransformado = value.toUpperCase();
    }

    setPerfil((prev) => ({
      ...prev,
      [name]: valorTransformado,
    }));
  };

  const validar = () => {
    const err = {};

    if (!perfil.name.trim()) err.name = true;
    
    const regexCorreo = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!regexCorreo.test(perfil.email)) err.email = true;

    if (!perfil.phone.trim()) err.phone = true;

    setErrores(err);

    return Object.keys(err).length === 0;
  };

  const guardarPerfil = async () => {
    if (!validar()) return;

    try {
      await executeWithPin(async (pin) => {
        await api.updateProfile(perfil, pin);
      }, "Actualizar Perfil");
      setMensaje("Perfil actualizado correctamente.");
      setTimeout(() => setMensaje(""), 3000);
    } catch (error) {
      if (error.message !== "Acción cancelada") {
        setMensaje(error.message || "Error al actualizar perfil");
        setTimeout(() => setMensaje(""), 3000);
      }
    }
  };

  const resetPerfil = async () => {
    await cargarPerfil();
    setErrores({});
  };

  return (
    <div className="perfil">

      
      <div className="perfil-header">
        <div>
          <span className="perfil-badge">Configuración</span>
          <h2>Editar Perfil</h2>
          <p>Actualiza la información personal del usuario del sistema.</p>
        </div>
      </div>

      
      {mensaje && <div className="toast-exito">{mensaje}</div>}

      <div className="perfil-card">
        <h3>Contraseña</h3>
        <p className="perfil-nota">
          Es la que usa para entrar al sistema. Debe tener al menos 8 caracteres,
          combinar letras y números, y no contener su nombre de usuario.
        </p>

        <div className="perfil-grid">
          <div className="campo">
            <label>Contraseña actual <span className="req">*</span></label>
            <PasswordInput
              value={claves.actual}
              onChange={(e) => setClaves((c) => ({ ...c, actual: e.target.value }))}
              className={errorClave ? "error" : ""}
            />
          </div>

          <div className="campo">
            <label>Contraseña nueva <span className="req">*</span></label>
            <PasswordInput
              value={claves.nueva}
              onChange={(e) => setClaves((c) => ({ ...c, nueva: e.target.value }))}
              className={errorClave ? "error" : ""}
            />
          </div>

          <div className="campo">
            <label>Repetir contraseña nueva <span className="req">*</span></label>
            <PasswordInput
              value={claves.repetir}
              onChange={(e) => setClaves((c) => ({ ...c, repetir: e.target.value }))}
              className={errorClave ? "error" : ""}
            />
          </div>
        </div>

        {errorClave && <small className="campo-error">{errorClave}</small>}

        <div className="perfil-actions-top">
          <button className="btn-primary" onClick={cambiarContrasena} disabled={cambiandoClave}>
            {cambiandoClave ? "Cambiando..." : "Cambiar contraseña"}
          </button>
        </div>
      </div>

      <div className="perfil-card">
        <h3>PIN de seguridad</h3>
        <p className="perfil-nota">
          Con este PIN se confirman las acciones delicadas: registrar o aprobar
          un expediente y descargar un documento legal. Es personal: cámbielo si
          todavía usa el que le entregaron.
        </p>

        <div className="perfil-grid">
          <div className="campo">
            <label>PIN actual <span className="req">*</span></label>
            <EntradaDigitos
              value={pines.actual}
              maxLength={6}
              onChange={(v) => setPines((p) => ({ ...p, actual: v }))}
              className={errorPin ? "error" : ""}
              placeholder="••••"
            />
          </div>

          <div className="campo">
            <label>PIN nuevo <span className="req">*</span></label>
            <EntradaDigitos
              value={pines.nuevo}
              maxLength={6}
              onChange={(v) => setPines((p) => ({ ...p, nuevo: v }))}
              className={errorPin ? "error" : ""}
              placeholder="4 a 6 dígitos"
            />
          </div>

          <div className="campo">
            <label>Repetir PIN nuevo <span className="req">*</span></label>
            <EntradaDigitos
              value={pines.repetir}
              maxLength={6}
              onChange={(v) => setPines((p) => ({ ...p, repetir: v }))}
              className={errorPin ? "error" : ""}
            />
          </div>
        </div>

        {errorPin && <small className="campo-error">{errorPin}</small>}

        <div className="perfil-actions-top">
          <button className="btn-primary" onClick={cambiarPin} disabled={cambiandoPin}>
            {cambiandoPin ? "Cambiando..." : "Cambiar PIN"}
          </button>
        </div>
      </div>

      <div className="perfil-card">
        <h3>Preguntas de seguridad</h3>
        <p className="perfil-nota">
          Configure dos preguntas de seguridad para recuperar su contraseña en caso de olvido.
          Estas preguntas le permitirán restablecer su acceso sin intervención de un administrador.
        </p>

        <div className="perfil-grid">
          <div className="campo">
            <label>Pregunta 1 <span className="req">*</span></label>
            <select
              value={preguntasConfig[0].pregunta}
              onChange={(e) =>
                setPreguntasConfig([
                  { ...preguntasConfig[0], pregunta: e.target.value },
                  preguntasConfig[1],
                ])
              }
              className={errorPreguntas ? "error" : ""}
            >
              <option value="">Seleccione una pregunta...</option>
              {PREGUNTAS_DISPONIBLES.map((p, idx) => (
                <option key={idx} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </div>

          <div className="campo">
            <label>Respuesta 1 <span className="req">*</span></label>
            <input
              type="text"
              value={preguntasConfig[0].respuesta}
              onChange={(e) =>
                setPreguntasConfig([
                  { ...preguntasConfig[0], respuesta: e.target.value },
                  preguntasConfig[1],
                ])
              }
              placeholder="Su respuesta"
              className={errorPreguntas ? "error" : ""}
            />
          </div>

          <div className="campo">
            <label>Pregunta 2 <span className="req">*</span></label>
            <select
              value={preguntasConfig[1].pregunta}
              onChange={(e) =>
                setPreguntasConfig([
                  preguntasConfig[0],
                  { ...preguntasConfig[1], pregunta: e.target.value },
                ])
              }
              className={errorPreguntas ? "error" : ""}
            >
              <option value="">Seleccione una pregunta...</option>
              {PREGUNTAS_DISPONIBLES.map((p, idx) => (
                <option key={idx} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </div>

          <div className="campo">
            <label>Respuesta 2 <span className="req">*</span></label>
            <input
              type="text"
              value={preguntasConfig[1].respuesta}
              onChange={(e) =>
                setPreguntasConfig([
                  preguntasConfig[0],
                  { ...preguntasConfig[1], respuesta: e.target.value },
                ])
              }
              placeholder="Su respuesta"
              className={errorPreguntas ? "error" : ""}
            />
          </div>
        </div>

        {errorPreguntas && <small className="campo-error">{errorPreguntas}</small>}

        <div className="perfil-actions-top">
          <button
            className="btn-primary"
            onClick={guardarPreguntas}
            disabled={guardandoPreguntas}
          >
            {guardandoPreguntas ? "Guardando..." : "Guardar preguntas"}
          </button>
        </div>
      </div>

      
      <div className="perfil-card">

        <div className="perfil-grid">

          <div className="campo ancho">
            <label>Nombre completo <span className="req">*</span></label>
            <input
              name="name"
              value={perfil.name}
              onChange={manejarCambio}
              className={errores.name ? "error" : ""}
            />
          </div>

          <div className="campo ancho">
            <label>Correo <span className="req">*</span> <small style={{fontWeight: 'normal', color: '#999'}}>(campo obligatorio)</small></label>
            <input
              name="email"
              type="email"
              value={perfil.email}
              onChange={manejarCambio}
              onBlur={(e) => {
                const valor = e.target.value;
                if (valor && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(valor)) {
                  setErrores(prev => ({ ...prev, email: 'Formato de correo inválido' }));
                } else {
                  setErrores(prev => ({ ...prev, email: null }));
                }
              }}
              className={errores.email ? "error" : ""}
            />
            {errores.email && typeof errores.email === 'string' && (
              <small style={{ color: '#E05656', fontSize: '11px' }}>{errores.email}</small>
            )}
          </div>

          <div className="campo">
            <label>Teléfono <span className="req">*</span></label>
            <EntradaTelefono
              value={perfil.phone}
              onChange={(valor) => manejarCambio({ target: { name: "phone", value: valor } })}
              className={errores.phone ? "error" : ""}
            />
          </div>

          <div className="campo">
            <label>Cargo</label>
            <input
              name="position"
              value={perfil.position}
              onChange={manejarCambio}
            />
          </div>

        </div>

        
        <div className="perfil-preview">
          <h4>Vista previa</h4>

          <div className="preview-box">
            <p><b>Nombre:</b> {perfil.name}</p>
            <p><b>Correo:</b> {perfil.email}</p>
            <p><b>Teléfono:</b> {perfil.phone}</p>
            <p><b>Cargo:</b> {perfil.position}</p>
          </div>
        </div>

      </div>

      <div className="perfil-actions-bottom">
        <button className="btn-secondary" onClick={resetPerfil}>
          Restablecer
        </button>

        <button className="btn-primary" onClick={guardarPerfil}>
          Guardar cambios
        </button>
      </div>

      <PinModalWrapper />
    </div>
  );
}
