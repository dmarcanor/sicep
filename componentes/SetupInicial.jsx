import { useState } from "react";
import { api } from "../src/api";
import PasswordInput from "./PasswordInput";
import "../Modulos/css/RecepcionURD.css";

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

export default function SetupInicial({ onComplete }) {
  const [paso, setPaso] = useState(1);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState("");

  // Paso 1: Cambiar contraseña
  const [passwordActual, setPasswordActual] = useState("");
  const [passwordNueva, setPasswordNueva] = useState("");
  const [passwordRepetir, setPasswordRepetir] = useState("");

  // Paso 2: Establecer PIN
  const [pin, setPin] = useState("");
  const [pinRepetir, setPinRepetir] = useState("");

  // Paso 3: Preguntas de seguridad
  const [preguntas, setPreguntas] = useState([
    { pregunta: "", respuesta: "" },
    { pregunta: "", respuesta: "" },
  ]);

  const validarPassword = () => {
    if (!passwordActual || !passwordNueva || !passwordRepetir) {
      setError("Complete todos los campos");
      return false;
    }
    if (passwordNueva.length < 8) {
      setError("La nueva contraseña debe tener al menos 8 caracteres");
      return false;
    }
    if (passwordNueva !== passwordRepetir) {
      setError("Las contraseñas nuevas no coinciden");
      return false;
    }
    if (!/[A-Za-z]/.test(passwordNueva) || !/[0-9]/.test(passwordNueva)) {
      setError("La contraseña debe combinar letras y números");
      return false;
    }
    return true;
  };

  const validarPin = () => {
    if (!pin || !pinRepetir) {
      setError("Complete todos los campos");
      return false;
    }
    if (pin.length < 4 || pin.length > 6) {
      setError("El PIN debe tener entre 4 y 6 dígitos");
      return false;
    }
    if (!/^\d+$/.test(pin)) {
      setError("El PIN solo puede contener números");
      return false;
    }
    if (pin !== pinRepetir) {
      setError("Los PINs no coinciden");
      return false;
    }
    return true;
  };

  const validarPreguntas = () => {
    if (!preguntas[0].pregunta || !preguntas[1].pregunta) {
      setError("Seleccione dos preguntas de seguridad");
      return false;
    }
    if (!preguntas[0].respuesta.trim() || !preguntas[1].respuesta.trim()) {
      setError("Responda ambas preguntas");
      return false;
    }
    if (preguntas[0].pregunta === preguntas[1].pregunta) {
      setError("Las dos preguntas deben ser diferentes");
      return false;
    }
    return true;
  };

  const continuarPaso1 = async () => {
    if (!validarPassword()) return;
    setError("");
    setCargando(true);
    try {
      await api.setupCambiarPassword(passwordActual, passwordNueva);
      setPaso(2);
    } catch (err) {
      setError(err.message || "Error al cambiar la contraseña");
    } finally {
      setCargando(false);
    }
  };

  const continuarPaso2 = async () => {
    if (!validarPin()) return;
    setError("");
    setCargando(true);
    try {
      await api.setupPin(pin);
      setPaso(3);
    } catch (err) {
      setError(err.message || "Error al configurar el PIN");
    } finally {
      setCargando(false);
    }
  };

  const continuarPaso3 = async () => {
    if (!validarPreguntas()) return;
    setError("");
    setCargando(true);
    try {
      await api.setupConfigurarPreguntas(preguntas);
      await api.completarSetup();
      onComplete();
    } catch (err) {
      setError(err.message || "Error al configurar las preguntas");
    } finally {
      setCargando(false);
    }
  };

  return (
    <div style={{
      minHeight: "100vh",
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      background: "linear-gradient(135deg, #18304E 0%, #2457A6 100%)",
      padding: "20px",
    }}>
      <div style={{
        background: "white",
        borderRadius: "16px",
        padding: "40px",
        maxWidth: "500px",
        width: "100%",
        boxShadow: "0 20px 60px rgba(0,0,0,0.3)",
      }}>
        <div style={{ textAlign: "center", marginBottom: "30px" }}>
          <div style={{
            fontSize: "48px",
            marginBottom: "10px",
          }}>
            {paso === 1 ? "🔑" : paso === 2 ? "🔐" : "❓"}
          </div>
          <h2 style={{ color: "#18304E", margin: "0 0 5px 0" }}>
            Configuración Inicial
          </h2>
          <p style={{ color: "#666", margin: 0 }}>
            Paso {paso} de 3
          </p>
          <div style={{
            display: "flex",
            justifyContent: "center",
            gap: "8px",
            marginTop: "15px",
          }}>
            {[1, 2, 3].map(p => (
              <div
                key={p}
                style={{
                  width: "40px",
                  height: "6px",
                  borderRadius: "3px",
                  background: p <= paso ? "#2457A6" : "#e0e0e0",
                }}
              />
            ))}
          </div>
        </div>

        {error && (
          <div style={{
            background: "#fff3cd",
            border: "1px solid #ffc107",
            borderRadius: "8px",
            padding: "12px",
            marginBottom: "20px",
            color: "#856404",
            fontSize: "13px",
          }}>
            {error}
          </div>
        )}

        {paso === 1 && (
          <div>
            <h3 style={{ color: "#18304E", marginBottom: "15px" }}>
              Cambiar Contraseña
            </h3>
            <p style={{ color: "#666", fontSize: "13px", marginBottom: "20px" }}>
              Por seguridad, debe cambiar su contraseña la primera vez que ingresa al sistema.
            </p>
            
            <div style={{ marginBottom: "15px" }}>
              <label style={{ display: "block", marginBottom: "5px", fontWeight: "600", fontSize: "13px" }}>
                Contraseña Actual *
              </label>
              <PasswordInput
                value={passwordActual}
                onChange={(e) => setPasswordActual(e.target.value)}
                placeholder="Ingrese su contraseña actual"
              />
            </div>

            <div style={{ marginBottom: "15px" }}>
              <label style={{ display: "block", marginBottom: "5px", fontWeight: "600", fontSize: "13px" }}>
                Contraseña Nueva *
              </label>
              <PasswordInput
                value={passwordNueva}
                onChange={(e) => setPasswordNueva(e.target.value)}
                placeholder="Mínimo 8 caracteres, letras y números"
              />
            </div>

            <div style={{ marginBottom: "20px" }}>
              <label style={{ display: "block", marginBottom: "5px", fontWeight: "600", fontSize: "13px" }}>
                Repetir Contraseña Nueva *
              </label>
              <PasswordInput
                value={passwordRepetir}
                onChange={(e) => setPasswordRepetir(e.target.value)}
                placeholder="Repita la nueva contraseña"
              />
            </div>

            <button
              onClick={continuarPaso1}
              disabled={cargando}
              style={{
                width: "100%",
                padding: "12px",
                background: "linear-gradient(135deg, #2457A6 0%, #2F80ED 100%)",
                color: "white",
                border: "none",
                borderRadius: "8px",
                fontWeight: "600",
                cursor: cargando ? "not-allowed" : "pointer",
                fontSize: "14px",
              }}
            >
              {cargando ? "Cambiando..." : "Continuar"}
            </button>
          </div>
        )}

        {paso === 2 && (
          <div>
            <h3 style={{ color: "#18304E", marginBottom: "15px" }}>
              Establecer PIN
            </h3>
            <p style={{ color: "#666", fontSize: "13px", marginBottom: "20px" }}>
              El PIN se usará para confirmar acciones importantes como registrar expedientes o descargar documentos.
            </p>

            <div style={{ marginBottom: "15px" }}>
              <label style={{ display: "block", marginBottom: "5px", fontWeight: "600", fontSize: "13px" }}>
                PIN Nuevo *
              </label>
              <input
                type="text"
                value={pin}
                onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="4 a 6 dígitos"
                maxLength={6}
                style={{
                  width: "100%",
                  padding: "10px",
                  border: "1px solid #ddd",
                  borderRadius: "8px",
                  fontSize: "16px",
                  textAlign: "center",
                  letterSpacing: "4px",
                }}
              />
            </div>

            <div style={{ marginBottom: "20px" }}>
              <label style={{ display: "block", marginBottom: "5px", fontWeight: "600", fontSize: "13px" }}>
                Repetir PIN *
              </label>
              <input
                type="text"
                value={pinRepetir}
                onChange={(e) => setPinRepetir(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="Repita el PIN"
                maxLength={6}
                style={{
                  width: "100%",
                  padding: "10px",
                  border: "1px solid #ddd",
                  borderRadius: "8px",
                  fontSize: "16px",
                  textAlign: "center",
                  letterSpacing: "4px",
                }}
              />
            </div>

            <button
              onClick={continuarPaso2}
              disabled={cargando}
              style={{
                width: "100%",
                padding: "12px",
                background: "linear-gradient(135deg, #2457A6 0%, #2F80ED 100%)",
                color: "white",
                border: "none",
                borderRadius: "8px",
                fontWeight: "600",
                cursor: cargando ? "not-allowed" : "pointer",
                fontSize: "14px",
              }}
            >
              {cargando ? "Configurando..." : "Continuar"}
            </button>
          </div>
        )}

        {paso === 3 && (
          <div>
            <h3 style={{ color: "#18304E", marginBottom: "15px" }}>
              Preguntas de Seguridad
            </h3>
            <p style={{ color: "#666", fontSize: "13px", marginBottom: "20px" }}>
              Configure dos preguntas de seguridad para recuperar su contraseña en caso de olvido.
            </p>

            <div style={{ marginBottom: "15px" }}>
              <label style={{ display: "block", marginBottom: "5px", fontWeight: "600", fontSize: "13px" }}>
                Pregunta 1 *
              </label>
              <select
                value={preguntas[0].pregunta}
                onChange={(e) => setPreguntas([{ ...preguntas[0], pregunta: e.target.value }, preguntas[1]])}
                style={{
                  width: "100%",
                  padding: "10px",
                  border: "1px solid #ddd",
                  borderRadius: "8px",
                  fontSize: "13px",
                }}
              >
                <option value="">Seleccione una pregunta</option>
                {PREGUNTAS_DISPONIBLES.map((p, i) => (
                  <option key={i} value={p}>{p}</option>
                ))}
              </select>
            </div>

            <div style={{ marginBottom: "15px" }}>
              <label style={{ display: "block", marginBottom: "5px", fontWeight: "600", fontSize: "13px" }}>
                Respuesta 1 *
              </label>
              <input
                type="text"
                value={preguntas[0].respuesta}
                onChange={(e) => setPreguntas([{ ...preguntas[0], respuesta: e.target.value }, preguntas[1]])}
                placeholder="Su respuesta"
                style={{
                  width: "100%",
                  padding: "10px",
                  border: "1px solid #ddd",
                  borderRadius: "8px",
                  fontSize: "13px",
                }}
              />
            </div>

            <div style={{ marginBottom: "15px" }}>
              <label style={{ display: "block", marginBottom: "5px", fontWeight: "600", fontSize: "13px" }}>
                Pregunta 2 *
              </label>
              <select
                value={preguntas[1].pregunta}
                onChange={(e) => setPreguntas([preguntas[0], { ...preguntas[1], pregunta: e.target.value }])}
                style={{
                  width: "100%",
                  padding: "10px",
                  border: "1px solid #ddd",
                  borderRadius: "8px",
                  fontSize: "13px",
                }}
              >
                <option value="">Seleccione una pregunta</option>
                {PREGUNTAS_DISPONIBLES.map((p, i) => (
                  <option key={i} value={p}>{p}</option>
                ))}
              </select>
            </div>

            <div style={{ marginBottom: "20px" }}>
              <label style={{ display: "block", marginBottom: "5px", fontWeight: "600", fontSize: "13px" }}>
                Respuesta 2 *
              </label>
              <input
                type="text"
                value={preguntas[1].respuesta}
                onChange={(e) => setPreguntas([preguntas[0], { ...preguntas[1], respuesta: e.target.value }])}
                placeholder="Su respuesta"
                style={{
                  width: "100%",
                  padding: "10px",
                  border: "1px solid #ddd",
                  borderRadius: "8px",
                  fontSize: "13px",
                }}
              />
            </div>

            <button
              onClick={continuarPaso3}
              disabled={cargando}
              style={{
                width: "100%",
                padding: "12px",
                background: "linear-gradient(135deg, #1F8A4C 0%, #2ecc71 100%)",
                color: "white",
                border: "none",
                borderRadius: "8px",
                fontWeight: "600",
                cursor: cargando ? "not-allowed" : "pointer",
                fontSize: "14px",
              }}
            >
              {cargando ? "Finalizando..." : "Finalizar Configuración"}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
