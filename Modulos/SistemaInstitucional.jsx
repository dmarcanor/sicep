import { useEffect, useMemo, useState } from "react";
import ErrorBoundary from "./ErrorBoundary";
import Perfil from "./Perfil";
import Usuarios from "./Usuarios";
import RecuperarPassword from "./RecuperarPassword";
import SetupInicial from "../componentes/SetupInicial";
import "../src/App.css";
import "./css/PanelPrincipal.css";

import RecepcionURD from "./RecepcionURD";
import Expedientes from "./Expedientes";
import SolicitudArchivos from "./SolicitudArchivos";
import Reportes from "./Reportes";
import Configuracion from "./Configuracion";
import PanelPrincipal from "./PanelPrincipal";
import Plantillas from "./Plantillas";
import HistorialSistema from "./HistorialSistema";
import AsignacionCasos from "./AsignacionCasos";
import Nna from "./Nna";
import Representantes from "./Representantes";
import logoSicep from "../img/logo.png";
import { api, getAuthToken, setPinConfigurado } from "../src/api";
import { cargarInstitucion, useInstitucion } from "../src/institucion";

// Minutos sin actividad antes de cerrar la sesión.
const MINUTOS_INACTIVIDAD = 60;

const TITULOS_MODULOS = {
  principal: "Panel Principal",

  urd: "Recepción",
  nna: "NNA",
  representantes: "Representantes",
  expedientes: "Expedientes",
  asignacionCasos: "Asignación de Casos",
  solicitudArchivos: "Solicitud de Archivos",

  usuarios: "Usuarios",

  reportes: "Reportes",
  plantillas: "Plantillas",
  historial: "Historial",
  configuracion: "Configuración",
};
const ICONOS_MODULOS = {
  principal: "🏛️",
  urd: "🧾",
  nna: "👶",
  representantes: "👨‍👩‍👧",
  expedientes: "🗂️",
  solicitudArchivos: "📦",
  usuarios: "👥",
  reportes: "📊",
  plantillas: "📄",
  historial: "🕘",
  configuracion: "⚙️",
  asignacionCasos: "⚖️"
};

function Pill({ children, tone = "default" }) {
  return <span className={`pill ${tone}`}>{children}</span>;
}

function StatCard({ title, value, subtitle, tone }) {
  return (
    <article className={`stat-card ${tone}`}>
      <div className="stat-top">
        <span className="stat-title">{title}</span>
        <span className="stat-dot" />
      </div>
      <div className="stat-value">{value}</div>
      <div className="stat-subtitle">{subtitle}</div>
    </article>
  );
}

function BarraLateral({ abierta, moduloActivo, cambiarModulo, modulos }) {
  const inst = useInstitucion();
  const modulosVisibles = Object.keys(TITULOS_MODULOS).filter((modulo) =>
    modulos.includes(modulo)
  );

  return (
    <aside className={`sidebar ${abierta ? "" : "collapsed"}`}>
{/*       <div className="brand">
        <div className="brand-badge">SICEP-NNA</div>
        <div className="brand-text">
          <h1>Sistema de Protección</h1>
          <span>URD · Municipio Benítez</span>
        </div>
      </div> */}
      
        <div className="brand">
          <img
            src={logoSicep}
            alt={inst.nombre_institucion}
            className="brand-logo"
          />
        </div>
      <nav className="nav">
        {modulosVisibles.map((modulo) => (
          <button
            key={modulo}
            className={`nav-item ${moduloActivo === modulo ? "active" : ""}`}
            onClick={() => cambiarModulo(modulo)}
          >
            <span className="nav-ico">{ICONOS_MODULOS[modulo]}</span>
            <span className="nav-txt">{TITULOS_MODULOS[modulo]}</span>
          </button>
        ))}
      </nav>
    </aside>
  );
}

function EncabezadoSuperior({
  institucion,
  abrirPanel,
  moduloActivo,
  menuUsuarioAbierto,
  alternarMenuUsuario,
  abrirPerfil,
  cerrarSesion,
  usuario,
}) {
  const tituloModulo = TITULOS_MODULOS[moduloActivo] || "Configuración";

  const rolVisible =
    usuario?.rol === "administrador"
      ? "Administrador"
      : usuario?.rol === "supervisor"
      ? "Supervisor"
      : usuario?.rol === "consejero"
      ? "Consejero"
      : "Usuario";

  return (
    <header className="header">
      <div className="header-left">
        <button className="icon-btn" onClick={abrirPanel}>
          ☰
        </button>

        <div className="title-block">
          <div className="system-name">
            {institucion.nombre_corto} | Municipio {institucion.municipio}
          </div>
          <div className="module-name">{institucion.nombre_institucion}</div>
        </div>
      </div>

      <div className="header-right">
        <div className="header-chips-wrap">
          <div className="header-chip">
            <span className="chip-dot" />
            {tituloModulo}
          </div>

          <div className="header-chip" title="Rol activo">
            <span className="chip-dot" />
            {rolVisible}
          </div>

          <div className="header-chip" title="Usuario activo">
            <span className="chip-dot" />
            {usuario?.display_name || usuario?.name || "Usuario"}
          </div>
        </div>

        <div className="user-menu-wrap">
          <button className="user-btn" onClick={alternarMenuUsuario} aria-label="Menú de usuario">
            👤
          </button>

          {menuUsuarioAbierto && (
            <div className="user-menu">
              <button onClick={abrirPerfil}>Editar perfil</button>
              <button onClick={cerrarSesion}>Cerrar sesión</button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}

const esMovil = () => window.matchMedia("(max-width: 900px)").matches;

export default function SistemaInstitucional() {
  const [panelLateralAbierto, setPanelLateralAbierto] = useState(() => !esMovil());
  const [menuUsuarioAbierto, setMenuUsuarioAbierto] = useState(false);
  const [moduloActivo, setModuloActivo] = useState("principal");
  const [verPerfil, setVerPerfil] = useState(false);

  const [usuario, setUsuario] = useState(null);
  const [vista, setVista] = useState("login");
  const [mostrarRecuperacion, setMostrarRecuperacion] = useState(false);
  const [mostrarSetup, setMostrarSetup] = useState(false);

  const [loginData, setLoginData] = useState({
    user: "",
    pass: "",
  });
  const [loginError, setLoginError] = useState("");
  const [ingresando, setIngresando] = useState(false);
  const [mostrarClave, setMostrarClave] = useState(false);

  // Los módulos visibles los decide el servidor a partir de la matriz de
  // Configuración; el frontend nunca los deduce del rol por su cuenta.
  const [modulos, setModulos] = useState([]);
  const institucion = useInstitucion();

  const puedeVerModulo = (modulo) => modulos.includes(modulo);

  const moduloInicialPermitido = useMemo(
    () => (modulos.includes("principal") ? "principal" : modulos[0] ?? "principal"),
    [modulos],
  );

  useEffect(() => {
    const token = getAuthToken();
    if (!token) return;

    api.getMe().then((user) => {
      setUsuario(user);
      setModulos(user.modulos ?? []);
      setPinConfigurado(user.pin_configurado);
      setModuloActivo("principal");
      cargarInstitucion();
      
      // Verificar si el usuario necesita completar el setup inicial
      if (!user.setup_completado) {
        setMostrarSetup(true);
      }
      
      setVista("app");
    }).catch(() => {
      localStorage.removeItem("sicep_user");
    });
  }, []);

  // Se revalidan en cada cambio de pantalla: si un administrador retira un
  // módulo, deja de estar disponible sin necesidad de volver a iniciar sesión.
  useEffect(() => {
    if (vista !== "app") return;
    let vigente = true;

    cargarInstitucion();

    api.getMisPermisos()
      .then(({ modulos: vigentes }) => {
        if (vigente) setModulos(vigentes ?? []);
      })
      .catch((error) => {
        console.error("Error verificando permisos:", error);
      });

    return () => {
      vigente = false;
    };
  }, [vista, moduloActivo]);

  useEffect(() => {
    if (vista !== "app" || modulos.length === 0) return;

    if (!puedeVerModulo(moduloActivo)) {
      setModuloActivo(moduloInicialPermitido);
    }
  }, [moduloActivo, vista, modulos, moduloInicialPermitido]);

  const cambiarModulo = (nuevoModulo) => {
    if (!puedeVerModulo(nuevoModulo)) {
      alert("Acceso denegado para su nivel de usuario");
      return;
    }

    setModuloActivo(nuevoModulo);
    setVerPerfil(false);
    setMenuUsuarioAbierto(false);
    if (esMovil()) setPanelLateralAbierto(false);
  };

  const abrirPerfil = () => {
    setVerPerfil(true);
    setMenuUsuarioAbierto(false);
  };

  const cerrarSesion = async () => {
    try {
      await api.logout();
    } catch (error) {
      console.error('Error al cerrar sesión:', error);
    }
    setUsuario(null);
    setModulos([]);
    setVista("login");
    setVerPerfil(false);
    setMenuUsuarioAbierto(false);
    setModuloActivo("principal");
    localStorage.removeItem("sicep_user");
  };

  // Se cierra la sesión tras un rato sin actividad: es un sistema con datos
  // de NNA en pantallas compartidas.
  useEffect(() => {
    if (vista !== "app") return;

    const minutos = MINUTOS_INACTIVIDAD;

    let temporizador;
    const reiniciar = () => {
      window.clearTimeout(temporizador);
      temporizador = window.setTimeout(() => {
        alert(`Su sesión se cerró tras ${minutos} minutos sin actividad.`);
        cerrarSesion();
      }, minutos * 60000);
    };

    const eventos = ["mousedown", "keydown", "touchstart", "scroll"];
    eventos.forEach((e) => window.addEventListener(e, reiniciar, { passive: true }));
    reiniciar();

    return () => {
      window.clearTimeout(temporizador);
      eventos.forEach((e) => window.removeEventListener(e, reiniciar));
    };
  }, [vista]);

  const ingresar = async () => {
    if (ingresando) return;

    if (!loginData.user.trim() || !loginData.pass) {
      setLoginError("Indique usuario y clave de acceso.");
      return;
    }

    setIngresando(true);
    setLoginError("");

    try {
      const data = await api.login(loginData.user, loginData.pass);
      setUsuario(data.user);
      setModulos(data.user.modulos ?? []);
      setPinConfigurado(data.user.pin_configurado);
      cargarInstitucion();
      setModuloActivo("principal");
      
      // Verificar si el usuario necesita completar el setup inicial
      if (!data.user.setup_completado) {
        setMostrarSetup(true);
        setVista("app"); // Cambiar a "app" para que pueda renderizar el SetupInicial
      } else {
        setVista("app");
      }
    } catch (error) {
      // Una cuenta deshabilitada (403) se informa tal cual para que el usuario
      // sepa que debe acudir al administrador; el 401 se mantiene genérico y no
      // revela si el usuario existe o si falló la clave.
      if (error.status === 403) {
        setLoginError(error.message);
      } else if (error.status === 401) {
        setLoginError("Credenciales inválidas.");
      } else {
        setLoginError(error.message || "No fue posible iniciar sesión.");
      }
    } finally {
      setIngresando(false);
    }
  };

  // Mostrar setup inicial si el usuario no lo ha completado
  // Esta verificación debe ir ANTES de la verificación de vista === "login"
  if (mostrarSetup) {
    return (
      <ErrorBoundary>
        <SetupInicial
          onComplete={() => {
            setMostrarSetup(false);
            setVista("app");
          }}
        />
      </ErrorBoundary>
    );
  }

  if (vista === "login") {
    if (mostrarRecuperacion) {
      return (
        <ErrorBoundary>
          <RecuperarPassword
            onVolver={() => setMostrarRecuperacion(false)}
            onExito={() => setMostrarRecuperacion(false)}
          />
        </ErrorBoundary>
      );
    }

    return (
      <div className="login-root">
        <div className="login-bg">
          <div className="bg-overlay" />
          <div className="bg-shapes">
            <span />
            <span />
            <span />
          </div>
        </div>

        <div className="login-shell">
          <div className="login-info">

            <div className="brand">
          <img
            src={logoSicep}
            alt="Logo SICEP-NNA"
            className="brand-logo"
          />
        </div>

            <div style={{ display: "grid", gap: "10px", marginTop: "22px" }}>
              <div className="login-role-card">
                <strong>Consejero</strong>
                <span>URD, expedientes y panel principal</span>
              </div>
              <div className="login-role-card">
                <strong>Supervisor</strong>
                <span>URD, expedientes, reportes e historial</span>
              </div>
              <div className="login-role-card">
                <strong>Administrador</strong>
                <span>Acceso total al sistema</span>
              </div>
            </div>

            <div className="institution-footer">
              LOPNNA · República Bolivariana · Sistema Oficial de Gestión Social
            </div>
          </div>

          <div className="login-panel">
            <div className="login-head">
              <div className="login-badge">ACCESO RESTRINGIDO</div>
              <h1 style={{ letterSpacing: "0px" }}>
                Ingreso al Sistema
              </h1>             
               <p>Autenticación institucional obligatoria</p>
            </div>

            <div className="login-form">
              <label>Usuario</label>
              <input
                placeholder="Código institucional"
                value={loginData.user}
                onChange={(e) => {
                  setLoginData({ ...loginData, user: e.target.value });
                  setLoginError("");
                }}
                onKeyDown={(e) => e.key === "Enter" && ingresar()}
              />

              <label>Clave de acceso</label>
              <div style={{ position: "relative" }}>
                <input
                  type={mostrarClave ? "text" : "password"}
                  placeholder="••••••••••"
                  value={loginData.pass}
                  onChange={(e) => {
                    setLoginData({ ...loginData, pass: e.target.value });
                    setLoginError("");
                  }}
                  onKeyDown={(e) => e.key === "Enter" && ingresar()}
                  style={{ width: "100%", paddingRight: "40px" }}
                />
                <button
                  type="button"
                  onClick={() => setMostrarClave(!mostrarClave)}
                  style={{
                    position: "absolute",
                    right: "10px",
                    top: "50%",
                    transform: "translateY(-50%)",
                    background: "none",
                    border: "none",
                    cursor: "pointer",
                    fontSize: "18px",
                    padding: "4px",
                  }}
                  title={mostrarClave ? "Ocultar contraseña" : "Mostrar contraseña"}
                >
                  {mostrarClave ? "🙈" : "👁️"}
                </button>
              </div>

              {loginError && (
                <div className="login-error" role="alert">
                  {loginError}
                </div>
              )}

              <button className="login-btn" onClick={ingresar} disabled={ingresando}>
                {ingresando ? "Verificando..." : "Acceder al sistema"}
              </button>

              <button
                type="button"
                className="login-forgot-link"
                onClick={() => setMostrarRecuperacion(true)}
              >
                ¿Olvidaste tu contraseña?
              </button>
            </div>

            <div className="login-secure-note">
              🔒 Conexión segura · Registro auditado · Uso institucional exclusivo
            </div>
          </div>
        </div>
      </div>
    );
  }

  const renderizarModulo = () => {
    if (verPerfil) {
      return (
        <Perfil
          usuarioBase={{
            nombre: usuario?.nombreVisible || "Usuario",
            apellido: "Sistema",
            correo: `${usuario?.usuario || "admin"}@sicep.com`,
            telefono: "0000000000",
            cargo:
              usuario?.rol === "administrador"
                ? "Administrador"
                : usuario?.rol === "supervisor"
                ? "Supervisor"
                : usuario?.rol === "consejero"
                ? "Consejero"
                : "Usuario",
          }}
        />
      );
    }

    if (modulos.length === 0) {
      return <p className="cargando-modulos">Verificando permisos...</p>;
    }

    if (!puedeVerModulo(moduloActivo)) {
      return <p className="cargando-modulos">No tiene acceso a este módulo.</p>;
    }

    switch (moduloActivo) {
      case "principal":
        return <PanelPrincipal irAModulo={cambiarModulo} />;

      case "urd":
        return <RecepcionURD irAModulo={cambiarModulo} />;

      case "nna":
        return <Nna />;

      case "representantes":
        return <Representantes />;

      case "expedientes":
        return <Expedientes />;

      case "solicitudArchivos":
        return <SolicitudArchivos />;

      case "usuarios":
        return <Usuarios />;

      case "reportes":
        return <Reportes />;

      case "plantillas":
        return <Plantillas />;

      case "historial":
        return <HistorialSistema />;

      case "configuracion":
        return <Configuracion />;
        case "asignacionCasos":
        return <AsignacionCasos />;

      default:
        return <PanelPrincipal irAModulo={cambiarModulo} />;
    }
  };

  return (
    <div className="envolturaAplicacion">
      <BarraLateral
        abierta={panelLateralAbierto}
        moduloActivo={moduloActivo}
        cambiarModulo={cambiarModulo}
        modulos={modulos}
      />

      <div
        className={`sidebar-backdrop ${panelLateralAbierto ? "visible" : ""}`}
        onClick={() => setPanelLateralAbierto(false)}
      />

      <main
        className={`contenidoPrincipal ${
          panelLateralAbierto ? "" : "contraido"
        }`}
      >
        <EncabezadoSuperior
          institucion={institucion}
          abrirPanel={() => setPanelLateralAbierto((v) => !v)}
          moduloActivo={moduloActivo}
          menuUsuarioAbierto={menuUsuarioAbierto}
          alternarMenuUsuario={() => setMenuUsuarioAbierto((v) => !v)}
          abrirPerfil={abrirPerfil}
          cerrarSesion={cerrarSesion}
          usuario={usuario}
        />

        <section className="areaModulo">{renderizarModulo()}</section>
      </main>
    </div>
  );
}