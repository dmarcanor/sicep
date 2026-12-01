import { useCallback, useEffect, useState } from "react";
import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Tooltip,
  Legend,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  LineChart,
  Line,
} from "recharts";
import * as XLSX from "xlsx";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import "./css/Reportes.css";
import { api } from "../src/api";
import { membretePDF, pieDePaginaPDF, hojaConMembrete } from "../src/exportar";
import { formatearFecha, hoyISO } from "../src/formato";

// Una por tipificación: con tres se repetían y dos motivos distintos salían
// del mismo color.
const COLORS = [
  "#2457A6", "#0E7C86", "#C58A1A", "#8E44AD", "#C0392B",
  "#16A085", "#D35400", "#2C3E50", "#7F8C8D",
];

const primerDiaDelMes = () => `${hoyISO().slice(0, 7)}-01`;

// Se cuenta en UTC a partir del día local ya resuelto por hoyISO: restar sobre
// una fecha local y volver a serializar corre el día en husos al este.
const restarDias = (n) => {
  const d = new Date(`${hoyISO()}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - n);
  return d.toISOString().slice(0, 10);
};

/**
 * Atajos de período. El consejo no razona en fechas sueltas sino en cortes
 * ("lo del día", "la quincena"), así que se ofrecen hechos y el rango libre
 * queda para lo que no encaje en ninguno.
 */
const PRESETS = {
  diario: { etiqueta: "Diario", rango: () => [hoyISO(), hoyISO()] },
  semanal: { etiqueta: "Semanal", rango: () => [restarDias(6), hoyISO()] },
  quincenal: { etiqueta: "Quincenal", rango: () => [restarDias(14), hoyISO()] },
  mensual: { etiqueta: "Mensual", rango: () => [primerDiaDelMes(), hoyISO()] },
  trimestral: {
    etiqueta: "Trimestral",
    rango: () => {
      const ahora = new Date();
      const mesActual = ahora.getMonth();
      const anioActual = ahora.getFullYear();
      const trimestreActual = Math.floor(mesActual / 3);
      const primerMesTrim = trimestreActual * 3;
      const desde = `${anioActual}-${String(primerMesTrim + 1).padStart(2, "0")}-01`;
      const ultimoMesTrim = primerMesTrim + 2;
      const ultimoDia = new Date(anioActual, ultimoMesTrim + 1, 0).getDate();
      const hasta = `${anioActual}-${String(ultimoMesTrim + 1).padStart(2, "0")}-${String(ultimoDia).padStart(2, "0")}`;
      return [desde, hasta];
    },
  },
  anual: {
    etiqueta: "Anual",
    rango: () => {
      const anio = new Date().getFullYear();
      return [`${anio}-01-01`, `${anio}-12-31`];
    },
  },
};

const VACIO = {
  periodo: { desde: "", hasta: "", dias: 0 },
  filtros: { tipificacion: null, sector: null, tipificaciones: [], sectores: [] },
  expedientes: { total: 0, total_cerrados: 0, por_tipificacion: [], por_estatus: [], por_prioridad: [], por_sector: [] },
  resolucion: { expedientes_cerrados: 0, dias_promedio: null },
  casos: { total: 0, por_estatus: [] },
  solicitudes: { total: 0, por_estatus: [] },
};

// Pestañas del módulo de reportes
const TABS = {
  general: "General",
  edad: "Por Edad",
  comparativo: "Comparativo",
  trimestral: "Trimestral por Parroquia",
};

export default function Reportes() {
  const [tabActiva, setTabActiva] = useState("general");
  const [desde, setDesde] = useState(primerDiaDelMes);
  const [hasta, setHasta] = useState(hoyISO);
  const [preset, setPreset] = useState("mensual");
  const [tipificacion, setTipificacion] = useState("");
  const [sector, setSector] = useState("");
  const [datos, setDatos] = useState(VACIO);
  const [cargando, setCargando] = useState(true);

  // Datos para indicadores especializados
  const [datosEdad, setDatosEdad] = useState(null);
  const [cargandoEdad, setCargandoEdad] = useState(false);
  const [datosComparativo, setDatosComparativo] = useState(null);
  const [cargandoComparativo, setCargandoComparativo] = useState(false);
  const [datosTrimestral, setDatosTrimestral] = useState(null);
  const [cargandoTrimestral, setCargandoTrimestral] = useState(false);
  const [anioTrimestral, setAnioTrimestral] = useState(new Date().getFullYear());

  // Configuración del comparativo
  const [periodosComparativo, setPeriodosComparativo] = useState([
    { desde: `${new Date().getFullYear() - 2}-01-01`, hasta: `${new Date().getFullYear() - 2}-12-31`, etiqueta: `${new Date().getFullYear() - 2}` },
    { desde: `${new Date().getFullYear() - 1}-01-01`, hasta: `${new Date().getFullYear() - 1}-12-31`, etiqueta: `${new Date().getFullYear() - 1}` },
    { desde: `${new Date().getFullYear()}-01-01`, hasta: `${new Date().getFullYear()}-12-31`, etiqueta: `${new Date().getFullYear()}` },
  ]);

  const cargar = useCallback(async () => {
    try {
      setCargando(true);
      setDatos({ ...VACIO, ...(await api.getReportes({ desde, hasta, tipificacion, sector })) });
    } catch (error) {
      console.error("Error cargando reportes:", error);
    } finally {
      setCargando(false);
    }
  }, [desde, hasta, tipificacion, sector]);

  const cargarEdad = useCallback(async () => {
    try {
      setCargandoEdad(true);
      const params = { desde, hasta };
      if (tipificacion) params.tipificacion = tipificacion;
      if (sector) params.sector = sector;
      const data = await api.getReportesPorEdad(params);
      setDatosEdad(data);
    } catch (error) {
      console.error("Error cargando reporte por edad:", error);
    } finally {
      setCargandoEdad(false);
    }
  }, [desde, hasta, tipificacion, sector]);

  const cargarComparativo = useCallback(async () => {
    try {
      setCargandoComparativo(true);
      const params = {
        periodos: JSON.stringify(periodosComparativo),
      };
      if (tipificacion) params.tipificacion = tipificacion;
      if (sector) params.sector = sector;
      const data = await api.getReportesComparativo(params);
      setDatosComparativo(data);
    } catch (error) {
      console.error("Error cargando comparativo:", error);
    } finally {
      setCargandoComparativo(false);
    }
  }, [periodosComparativo, tipificacion, sector]);

  const cargarTrimestral = useCallback(async () => {
    try {
      setCargandoTrimestral(true);
      const params = { anio: anioTrimestral };
      if (tipificacion) params.tipificacion = tipificacion;
      const data = await api.getReportesTrimestralSector(params);
      setDatosTrimestral(data);
    } catch (error) {
      console.error("Error cargando reporte trimestral:", error);
    } finally {
      setCargandoTrimestral(false);
    }
  }, [anioTrimestral, tipificacion]);

  useEffect(() => {
    cargar();
  }, [cargar]);

  useEffect(() => {
    if (tabActiva === "edad") cargarEdad();
  }, [tabActiva, cargarEdad]);

  useEffect(() => {
    if (tabActiva === "comparativo") cargarComparativo();
  }, [tabActiva, cargarComparativo]);

  useEffect(() => {
    if (tabActiva === "trimestral") cargarTrimestral();
  }, [tabActiva, cargarTrimestral]);

  const aplicarPreset = (clave) => {
    setPreset(clave);
    if (PRESETS[clave]) {
      const [d, h] = PRESETS[clave].rango();
      setDesde(d);
      setHasta(h);
    }
  };

  // Mover una fecha a mano deja de ser un atajo: el selector lo refleja.
  const fijarFecha = (setter) => (valor) => {
    setter(valor);
    setPreset("personalizado");
  };

  const { expedientes, resolucion, periodo, casos, solicitudes, filtros } = datos;

  const alcance = [
    tipificacion ? `Vulneración: ${tipificacion}` : null,
    sector ? `Parroquia: ${sector}` : null,
  ].filter(Boolean).join(" · ") || "Todas las vulneraciones y parroquias";

  const vulneraciones = (expedientes.por_tipificacion || []).map((i) => ({
    motivo: i.tipificacion,
    valor: i.total,
  }));

  const promedio = resolucion.dias_promedio;
  const textoPromedio = promedio === null ? "Sin datos" : `${promedio} d`;

  const sectores = (expedientes.por_sector || []).map((s) => ({
    sector: s.sector,
    total: s.total,
  }));

  // Datos para gráfico por rangos de edad
  const rangosEdad = datosEdad?.rangos || [];

  const exportarExcel = () => {
    const libro = XLSX.utils.book_new();

    XLSX.utils.book_append_sheet(libro, hojaConMembrete([{
      "Desde": periodo.desde,
      "Hasta": periodo.hasta,
      "Alcance": alcance,
      "Expedientes del período": expedientes.total,
      "Cerrados en el período": expedientes.total_cerrados,
      "Tiempo promedio de resolución": textoPromedio,
      "Expedientes en la media": resolucion.expedientes_cerrados,
    }], "REPORTE DE GESTIÓN"), "Resumen");

    XLSX.utils.book_append_sheet(libro, hojaConMembrete(vulneraciones, "VULNERACIONES POR MOTIVO"), "Vulneraciones");
    XLSX.utils.book_append_sheet(libro, hojaConMembrete(
      sectores.map((s) => ({ Parroquia: s.sector, Casos: s.total })), "EXPEDIENTES POR PARROQUIA",
    ), "Parroquias");

    XLSX.writeFile(libro, `reportes-${periodo.desde}_${periodo.hasta}.xlsx`);
  };

  const exportarPDF = () => {
    const doc = new jsPDF();

    const inicioY = membretePDF(
      doc,
      "REPORTE DE GESTIÓN",
      `Período: ${formatearFecha(periodo.desde)} a ${formatearFecha(periodo.hasta)} · ${alcance}`,
    );

    autoTable(doc, {
      startY: inicioY,
      head: [["Indicador", "Valor"]],
      body: [
        ["Expedientes del período", String(expedientes.total)],
        ["Cerrados en el período", String(expedientes.total_cerrados)],
        ["Tiempo promedio de resolución", textoPromedio],
        ["Expedientes considerados en la media", String(resolucion.expedientes_cerrados)],
      ],
      headStyles: { fillColor: [184, 212, 232] },
    });

    autoTable(doc, {
      startY: doc.lastAutoTable.finalY + 10,
      head: [["Motivo", "Casos"]],
      body: vulneraciones.map((v) => [v.motivo, String(v.valor)]),
      headStyles: { fillColor: [184, 212, 232] },
    });

    autoTable(doc, {
      startY: doc.lastAutoTable.finalY + 10,
      head: [["Parroquia", "Casos"]],
      body: sectores.map((s) => [s.sector, String(s.total)]),
      headStyles: { fillColor: [14, 124, 134] },
      styles: { fontSize: 9 },
    });

    pieDePaginaPDF(doc);
    doc.save(`reportes-${periodo.desde}_${periodo.hasta}.pdf`);
  };

  // Render de pestaña activa
  const renderContenido = () => {
    if (tabActiva === "general") {
      return (
        <>
          <div className="rejillaTarjetas">
            <div className="tarjetaResumen">
              <span>Expedientes del período</span>
              <strong>{expedientes.total}</strong>
            </div>

            <div className="tarjetaResumen">
              <span>Cerrados en el período</span>
              <strong>{expedientes.total_cerrados}</strong>
            </div>

            <div className="tarjetaResumen">
              <span>Tiempo promedio de resolución</span>
              <strong>{textoPromedio}</strong>
              <small>{resolucion.expedientes_cerrados} expediente(s) en la media</small>
            </div>

            <div className="tarjetaResumen">
              <span>Casos asignados</span>
              <strong>{casos.total}</strong>
            </div>

            <div className="tarjetaResumen">
              <span>Solicitudes de archivo</span>
              <strong>{solicitudes.total}</strong>
            </div>
          </div>

          <div className="reporte-grid">
            <section className="panel reporte-panel">
              <div className="panel-head">
                <h3>Gráfico de vulneraciones</h3>
                <span>Distribución por motivo</span>
              </div>

              <div className="grafico-box">
                {vulneraciones.length === 0 ? (
                  <p className="reporte-vacio">Sin expedientes tipificados en este período.</p>
                ) : (
                  <ResponsiveContainer width="100%" height={320}>
                    <PieChart>
                      <Pie data={vulneraciones} dataKey="valor" nameKey="motivo"
                           cx="50%" cy="45%" outerRadius={75} innerRadius={42} paddingAngle={3}>
                        {vulneraciones.map((entry, index) => (
                          <Cell key={entry.motivo} fill={COLORS[index % COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip />
                      <Legend wrapperStyle={{ fontSize: "11px", paddingTop: "8px" }} />
                    </PieChart>
                  </ResponsiveContainer>
                )}
              </div>
            </section>

            <section className="panel reporte-panel">
              <div className="panel-head">
                <h3>Comportamiento territorial</h3>
                <span>Expedientes por parroquia</span>
              </div>

              <div className="grafico-box">
                {sectores.length === 0 ? (
                  <p className="reporte-vacio">Sin expedientes en este período.</p>
                ) : (
                  <ResponsiveContainer width="100%" height={320}>
                    <BarChart data={sectores} margin={{ top: 10, right: 15, left: -10, bottom: 35 }}>
                      <CartesianGrid strokeDasharray="3 3" />
                      <XAxis dataKey="sector" tick={{ fontSize: 11 }} interval={0} angle={-25} textAnchor="end" height={45} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Bar dataKey="total" name="Expedientes" fill="#2457A6" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </div>
            </section>
          </div>
        </>
      );
    }

    if (tabActiva === "edad") {
      return (
        <>
          <div className="rejillaTarjetas">
            <div className="tarjetaResumen">
              <span>Total de casos en el período</span>
              <strong>{datosEdad?.total || 0}</strong>
            </div>
            {rangosEdad.map((rango, i) => (
              <div key={rango.rango} className="tarjetaResumen">
                <span>{rango.rango}</span>
                <strong>{rango.total}</strong>
                <small>{datosEdad?.total ? `${Math.round((rango.total / datosEdad.total) * 100)}%` : "0%"}</small>
              </div>
            ))}
          </div>

          <div className="reporte-grid">
            <section className="panel reporte-panel" style={{ gridColumn: "1 / -1" }}>
              <div className="panel-head">
                <h3>Casos por rango de edad del NNA</h3>
                <span>Distribución etaria</span>
              </div>

              <div className="grafico-box">
                {cargandoEdad ? (
                  <p className="reporte-vacio">Cargando...</p>
                ) : rangosEdad.length === 0 ? (
                  <p className="reporte-vacio">Sin datos en este período.</p>
                ) : (
                  <ResponsiveContainer width="100%" height={380}>
                    <BarChart data={rangosEdad} margin={{ top: 20, right: 30, left: 0, bottom: 20 }}>
                      <CartesianGrid strokeDasharray="3 3" />
                      <XAxis dataKey="rango" tick={{ fontSize: 12 }} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                      <Tooltip />
                      <Bar dataKey="total" name="Casos" fill="#0E7C86" radius={[6, 6, 0, 0]}>
                        {rangosEdad.map((entry, index) => (
                          <Cell key={entry.rango} fill={COLORS[index % COLORS.length]} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </div>
            </section>
          </div>
        </>
      );
    }

    if (tabActiva === "comparativo") {
      const comparacion = datosComparativo?.comparacion || [];
      const variaciones = datosComparativo?.variaciones || {};

      return (
        <>
          <div style={{ marginBottom: "20px" }}>
            <h4>Períodos a comparar</h4>
            <div style={{ display: "flex", gap: "12px", flexWrap: "wrap", marginTop: "10px" }}>
              {periodosComparativo.map((p, i) => (
                <div key={i} style={{ 
                  padding: "10px", 
                  border: "1px solid #d8dee8", 
                  borderRadius: "8px",
                  background: "#f7f9fc",
                  minWidth: "200px",
                }}>
                  <label style={{ fontSize: "12px", display: "block", marginBottom: "4px" }}>
                    Período {i + 1}
                  </label>
                  <input
                    type="text"
                    value={p.etiqueta}
                    onChange={(e) => {
                      const nuevos = [...periodosComparativo];
                      nuevos[i] = { ...nuevos[i], etiqueta: e.target.value };
                      setPeriodosComparativo(nuevos);
                    }}
                    style={{ width: "100%", marginBottom: "6px" }}
                    placeholder="Etiqueta (ej: 2025)"
                  />
                  <input
                    type="date"
                    value={p.desde}
                    onChange={(e) => {
                      const nuevos = [...periodosComparativo];
                      nuevos[i] = { ...nuevos[i], desde: e.target.value };
                      setPeriodosComparativo(nuevos);
                    }}
                    style={{ width: "100%", marginBottom: "4px" }}
                  />
                  <input
                    type="date"
                    value={p.hasta}
                    onChange={(e) => {
                      const nuevos = [...periodosComparativo];
                      nuevos[i] = { ...nuevos[i], hasta: e.target.value };
                      setPeriodosComparativo(nuevos);
                    }}
                    style={{ width: "100%" }}
                  />
                  {periodosComparativo.length > 2 && (
                    <button
                      onClick={() => {
                        setPeriodosComparativo(periodosComparativo.filter((_, idx) => idx !== i));
                      }}
                      style={{ 
                        marginTop: "6px", 
                        background: "none", 
                        border: "none", 
                        color: "#c0392b", 
                        cursor: "pointer",
                        fontSize: "12px",
                      }}
                    >
                      ✕ Quitar
                    </button>
                  )}
                </div>
              ))}
              {periodosComparativo.length < 5 && (
                <button
                  className="btn-secondary"
                  onClick={() => {
                    const anio = new Date().getFullYear();
                    setPeriodosComparativo([...periodosComparativo, {
                      desde: `${anio}-01-01`,
                      hasta: `${anio}-12-31`,
                      etiqueta: `${anio}`,
                    }]);
                  }}
                  style={{ alignSelf: "center" }}
                >
                  + Agregar período
                </button>
              )}
            </div>
          </div>

          <div className="rejillaTarjetas">
            {comparacion.map((c, i) => (
              <div key={i} className="tarjetaResumen">
                <span>{c.etiqueta}</span>
                <strong>{c.total_expedientes}</strong>
                <small>{c.total_cerrados} cerrado(s)</small>
              </div>
            ))}
            {variaciones.total_expedientes !== null && variaciones.total_expedientes !== undefined && (
              <div className="tarjetaResumen">
                <span>Variación total</span>
                <strong style={{ color: variaciones.total_expedientes > 0 ? "#c0392b" : "#16A085" }}>
                  {variaciones.total_expedientes > 0 ? "+" : ""}{variaciones.total_expedientes}%
                </strong>
                <small>Primer vs último período</small>
              </div>
            )}
          </div>

          <div className="reporte-grid">
            <section className="panel reporte-panel" style={{ gridColumn: "1 / -1" }}>
              <div className="panel-head">
                <h3>Evolución comparativa</h3>
                <span>Total de expedientes por período</span>
              </div>

              <div className="grafico-box">
                {cargandoComparativo ? (
                  <p className="reporte-vacio">Cargando...</p>
                ) : comparacion.length === 0 ? (
                  <p className="reporte-vacio">Configure los períodos a comparar.</p>
                ) : (
                  <ResponsiveContainer width="100%" height={380}>
                    <BarChart data={comparacion} margin={{ top: 20, right: 30, left: 0, bottom: 20 }}>
                      <CartesianGrid strokeDasharray="3 3" />
                      <XAxis dataKey="etiqueta" tick={{ fontSize: 12 }} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                      <Tooltip />
                      <Legend />
                      <Bar dataKey="total_expedientes" name="Total expedientes" fill="#2457A6" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="total_cerrados" name="Cerrados" fill="#16A085" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </div>
            </section>

            {/* Tabla comparativa por tipificación */}
            {comparacion.length > 0 && (
              <section className="panel reporte-panel" style={{ gridColumn: "1 / -1" }}>
                <div className="panel-head">
                  <h3>Tabla comparativa por vulneración</h3>
                  <span>Casos por tipificación en cada período</span>
                </div>

                <div style={{ overflowX: "auto" }}>
                  <table className="tabla-simple" style={{ width: "100%" }}>
                    <thead>
                      <tr>
                        <th style={{ textAlign: "left" }}>Vulneración</th>
                        {comparacion.map((c) => (
                          <th key={c.etiqueta}>{c.etiqueta}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {(() => {
                        const todasTipificaciones = new Set();
                        comparacion.forEach((c) => {
                          (c.por_tipificacion || []).forEach((t) => todasTipificaciones.add(t.tipificacion));
                        });
                        return Array.from(todasTipificaciones).map((tip) => (
                          <tr key={tip}>
                            <td>{tip}</td>
                            {comparacion.map((c) => {
                              const encontrado = (c.por_tipificacion || []).find((t) => t.tipificacion === tip);
                              return <td key={c.etiqueta}>{encontrado?.total || 0}</td>;
                            })}
                          </tr>
                        ));
                      })()}
                    </tbody>
                  </table>
                </div>
              </section>
            )}
          </div>
        </>
      );
    }

    if (tabActiva === "trimestral") {
      const sectoresTrimestrales = datosTrimestral?.sectores || [];
      const totalesTrimestre = datosTrimestral?.totales_por_trimestre || {};

      return (
        <>
          <div style={{ marginBottom: "20px", display: "flex", gap: "12px", alignItems: "center" }}>
            <label>
              Año:
              <select
                value={anioTrimestral}
                onChange={(e) => setAnioTrimestral(Number(e.target.value))}
                style={{ marginLeft: "8px", padding: "6px" }}
              >
                {Array.from({ length: 10 }, (_, i) => new Date().getFullYear() - i).map((a) => (
                  <option key={a} value={a}>{a}</option>
                ))}
              </select>
            </label>
          </div>

          <div className="rejillaTarjetas">
            {Object.entries(totalesTrimestre).map(([trim, total]) => (
              <div key={trim} className="tarjetaResumen">
                <span>{trim}</span>
                <strong>{total}</strong>
                <small>casos totales</small>
              </div>
            ))}
          </div>

          <div className="reporte-grid">
            <section className="panel reporte-panel" style={{ gridColumn: "1 / -1" }}>
              <div className="panel-head">
                <h3>Análisis trimestral por parroquia</h3>
                <span>Casos por parroquia en cada trimestre de {anioTrimestral}</span>
              </div>

              <div className="grafico-box">
                {cargandoTrimestral ? (
                  <p className="reporte-vacio">Cargando...</p>
                ) : sectoresTrimestrales.length === 0 ? (
                  <p className="reporte-vacio">Sin datos para este año.</p>
                ) : (
                  <ResponsiveContainer width="100%" height={450}>
                    <BarChart 
                      data={sectoresTrimestrales} 
                      margin={{ top: 20, right: 30, left: 0, bottom: 60 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" />
                      <XAxis dataKey="sector" tick={{ fontSize: 11 }} interval={0} angle={-25} textAnchor="end" height={60} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                      <Tooltip />
                      <Legend />
                      <Bar dataKey="Q1 (Ene-Mar)" name="Q1 (Ene-Mar)" fill="#2457A6" />
                      <Bar dataKey="Q2 (Abr-Jun)" name="Q2 (Abr-Jun)" fill="#0E7C86" />
                      <Bar dataKey="Q3 (Jul-Sep)" name="Q3 (Jul-Sep)" fill="#C58A1A" />
                      <Bar dataKey="Q4 (Oct-Dic)" name="Q4 (Oct-Dic)" fill="#8E44AD" />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </div>
            </section>

            {/* Tabla detallada */}
            {sectoresTrimestrales.length > 0 && (
              <section className="panel reporte-panel" style={{ gridColumn: "1 / -1" }}>
                <div className="panel-head">
                  <h3>Detalle por parroquia</h3>
                  <span>Casos por parroquia y trimestre</span>
                </div>

                <div style={{ overflowX: "auto" }}>
                  <table className="tabla-simple" style={{ width: "100%" }}>
                    <thead>
                      <tr>
                        <th style={{ textAlign: "left" }}>Parroquia</th>
                        <th>Q1 (Ene-Mar)</th>
                        <th>Q2 (Abr-Jun)</th>
                        <th>Q3 (Jul-Sep)</th>
                        <th>Q4 (Oct-Dic)</th>
                        <th><strong>Total</strong></th>
                      </tr>
                    </thead>
                    <tbody>
                      {sectoresTrimestrales
                        .slice()
                        .sort((a, b) => b.total - a.total)
                        .map((s) => (
                          <tr key={s.sector}>
                            <td style={{ textAlign: "left" }}>{s.sector}</td>
                            <td>{s["Q1 (Ene-Mar)"] || 0}</td>
                            <td>{s["Q2 (Abr-Jun)"] || 0}</td>
                            <td>{s["Q3 (Jul-Sep)"] || 0}</td>
                            <td>{s["Q4 (Oct-Dic)"] || 0}</td>
                            <td><strong>{s.total || 0}</strong></td>
                          </tr>
                        ))}
                      <tr style={{ background: "#f0f0f0", fontWeight: "bold" }}>
                        <td style={{ textAlign: "left" }}>Total</td>
                        <td>{totalesTrimestre["Q1 (Ene-Mar)"] || 0}</td>
                        <td>{totalesTrimestre["Q2 (Abr-Jun)"] || 0}</td>
                        <td>{totalesTrimestre["Q3 (Jul-Sep)"] || 0}</td>
                        <td>{totalesTrimestre["Q4 (Oct-Dic)"] || 0}</td>
                        <td>{Object.values(totalesTrimestre).reduce((a, b) => a + b, 0)}</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </section>
            )}
          </div>
        </>
      );
    }

    return null;
  };

  return (
    <div className="modulo reportes-modulo">
      <div className="cabeceraModulo">
        <div>
          <span className="reporte-etiqueta">Inteligencia territorial</span>
          <h2>Reportes y Estadísticas</h2>
          <p>Indicadores calculados sobre el período y el alcance seleccionados.</p>
          <p className="reporte-alcance">{alcance}</p>
        </div>

        <div className="accionesReportes">
          <button className="botonSecundario" onClick={exportarExcel}>Exportar Excel</button>
          <button className="botonPrincipal chico" onClick={exportarPDF}>Exportar PDF</button>
        </div>
      </div>

      {/* Pestañas */}
      <div style={{ 
        display: "flex", 
        gap: "0", 
        borderBottom: "2px solid #e0e0e0", 
        marginBottom: "20px",
      }}>
        {Object.entries(TABS).map(([key, label]) => (
          <button
            key={key}
            onClick={() => setTabActiva(key)}
            style={{
              padding: "12px 24px",
              border: "none",
              borderBottom: tabActiva === key ? "3px solid #2457A6" : "3px solid transparent",
              background: "none",
              cursor: "pointer",
              fontWeight: tabActiva === key ? "bold" : "normal",
              color: tabActiva === key ? "#2457A6" : "#666",
              fontSize: "14px",
            }}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Filtros de período (solo para General y Por Edad) */}
      {(tabActiva === "general" || tabActiva === "edad") && (
        <div className="datatable-toolbar reporte-periodo">
          <label>
            Período
            <select className="datatable-select" value={preset}
                    onChange={(e) => aplicarPreset(e.target.value)}>
              {Object.entries(PRESETS).map(([clave, p]) => (
                <option key={clave} value={clave}>{p.etiqueta}</option>
              ))}
              <option value="personalizado">Personalizado</option>
            </select>
          </label>

          <label>
            Desde
            <input type="date" className="datatable-input" value={desde} max={hasta}
                   onChange={(e) => fijarFecha(setDesde)(e.target.value)} />
          </label>
          <label>
            Hasta
            <input type="date" className="datatable-input" value={hasta} min={desde} max={hoyISO()}
                   onChange={(e) => fijarFecha(setHasta)(e.target.value)} />
          </label>

          <label>
            Vulneración
            <select className="datatable-select" value={tipificacion}
                    onChange={(e) => setTipificacion(e.target.value)}>
              <option value="">Todas</option>
              {(filtros.tipificaciones || []).map((t) => (
                <option key={t} value={t}>{t}</option>
              ))}
            </select>
          </label>

          <label>
            Parroquia
            <select className="datatable-select" value={sector}
                    onChange={(e) => setSector(e.target.value)}>
              <option value="">Todas</option>
              {(filtros.sectores || []).map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          </label>

          <span className="datatable-info">
            {periodo?.dias || 0} día(s){cargando ? " · cargando…" : ""}
          </span>
        </div>
      )}

      {/* Filtros para comparativo */}
      {tabActiva === "comparativo" && (
        <div className="datatable-toolbar reporte-periodo">
          <label>
            Vulneración
            <select className="datatable-select" value={tipificacion}
                    onChange={(e) => setTipificacion(e.target.value)}>
              <option value="">Todas</option>
              {(datos?.filtros?.tipificaciones || []).map((t) => (
                <option key={t} value={t}>{t}</option>
              ))}
            </select>
          </label>

          <label>
            Parroquia
            <select className="datatable-select" value={sector}
                    onChange={(e) => setSector(e.target.value)}>
              <option value="">Todas</option>
              {(datos?.filtros?.sectores || []).map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          </label>
        </div>
      )}

      {renderContenido()}
    </div>
  );
}
