import { useEffect, useMemo, useState } from "react";
import StatCard from "../componentes/StatCard";
import DataTable from "react-data-table-component";
import * as XLSX from "xlsx";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import "./css/PanelPrincipal.css";
import { api } from "../src/api";
import { membretePDF, pieDePaginaPDF, hojaConMembrete } from "../src/exportar";
import { formatearFecha } from "../src/formato";
import { estilosTabla } from "../src/tablaEstilos";
import { alertaLapso, useInstitucion } from "../src/institucion";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from "recharts";
import AsignacionCasos from "./AsignacionCasos";


const calcularDias = (fechaStr) => alertaLapso(fechaStr)?.dias ?? 0;

const EMOJI = { verde: "🟢", amarillo: "🟡", rojo: "🔴" };

const BadgeDias = ({ fecha }) => {
  const alerta = alertaLapso(fecha);
  if (!alerta) return <span className="badge">—</span>;

  const clase = alerta.nivel === "rojo" ? "badge rojo parpadeo" : `badge ${alerta.nivel}`;
  return <span className={clase}>{EMOJI[alerta.nivel]} {alerta.dias} días</span>;
};

export default function PanelPrincipal() {
  // Sin esto la columna seguiría con los umbrales que hubiera al montar.
  useInstitucion();

  const [tipoActivo, setTipoActivo] = useState("registrados");
  const [busqueda, setBusqueda] = useState("");
  const [fichaAbierta, setFichaAbierta] = useState(null);
  const [expedientes, setExpedientes] = useState([]);
  const [cargando, setCargando] = useState(true);

  useEffect(() => {
    cargarDatos();
  }, []);

  const cargarDatos = async () => {
    try {
      setCargando(true);
      const data = await api.getExpedientes();
      setExpedientes(data.data || []);
    } catch (error) {
      console.error('Error cargando expedientes:', error);
    } finally {
      setCargando(false);
    }
  };

  const datosBase = useMemo(() => {
    const mapeo = {
      registrados: expedientes.filter(e => e.estatus === 'Registrado'),
      revision: expedientes.filter(e => e.estatus === 'En revisión'),
      aprobados: expedientes.filter(e => e.estatus === 'Aprobado'),
      observados: expedientes.filter(e => e.estatus === 'Observado'),
    };

    if (tipoActivo === "todos") {
      return expedientes;
    }

    return mapeo[tipoActivo] || [];
  }, [tipoActivo, expedientes]);

  
  const datosConDias = useMemo(() => {
    return datosBase.map((item) => ({
      ...item,
      dias: calcularDias(item.fecha),
    }));
  }, [datosBase]);

  const datosFiltrados = useMemo(() => {
    return datosConDias.filter((item) =>
      [
        item.codigo,
        item.nna_nombre,
        item.representante_nombre,
        item.sector,
        item.estatus,
        item.prioridad,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase()
        .includes(busqueda.toLowerCase())
    );
  }, [busqueda, datosConDias]);

  const filasExportables = () =>
    datosFiltrados.map((d) => ({
      Codigo: d.codigo,
      NNA: d.nna_nombre || "",
      Representante: d.representante_nombre || "",
      Estado: d.estatus,
      Fecha: formatearFecha(d.fecha),
      Sector: d.sector,
      Dias: d.dias,
    }));

  const exportarExcel = () => {
    const ws = hojaConMembrete(filasExportables(), "PANEL PRINCIPAL");
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Registros");
    XLSX.writeFile(wb, `${tipoActivo}-URD.xlsx`);
  };

  const exportarPDF = () => {
    const doc = new jsPDF();
    const inicioY = membretePDF(doc, `REPORTE URD · ${tipoActivo.toUpperCase()}`);

    autoTable(doc, {
      startY: inicioY,
      head: [["Código", "Nombre", "Representante", "Estado", "Fecha", "Sector", "Días"]],
      body: filasExportables().map((d) => [
        d.Codigo,
        d.NNA,
        d.Representante,
        d.Estado,
        d.Fecha,
        d.Sector,
        d.Dias,
      ]),
    });

    pieDePaginaPDF(doc);

    doc.save(`${tipoActivo}-URD.pdf`);
  };

  const columnas = [
    { name: "Código", selector: (r) => r.codigo, sortable: true },
    { name: "Nombre", selector: (r) => r.nna_nombre || "", sortable: true },
    { name: "Representante", selector: (r) => r.representante_nombre || "" },
    { name: "Estado", selector: (r) => r.estatus, sortable: true },
    { name: "Fecha", selector: (r) => formatearFecha(r.fecha), sortable: true },

    
    {
      name: "Días",
      selector: (r) => r.dias,
      sortable: true,
      cell: (row) => <BadgeDias fecha={row.fecha} />,
    },
    {
      name: "Ver",
      cell: (row) => (
        <button
          onClick={(e) => {
            e.stopPropagation();
            setFichaAbierta(row);
          }}
          style={{
            background: "none",
            border: "none",
            cursor: "pointer",
            fontSize: "18px",
            padding: "4px 8px",
          }}
          title="Ver detalle del expediente"
        >
          👁️
        </button>
      ),
      width: "60px",
    },
  ];

  const conteo = useMemo(
    () => ({
      totalGeneral: expedientes.length,
      registrados: expedientes.filter(e => e.estatus === 'Registrado').length,
      revision: expedientes.filter(e => e.estatus === 'En revisión').length,
      aprobados: expedientes.filter(e => e.estatus === 'Aprobado').length,
      observados: expedientes.filter(e => e.estatus === 'Observado').length,
      filtrados: datosFiltrados.length,
    }),
    [expedientes, datosFiltrados]
  );

  // Datos para gráfica por parroquia y tipo de caso
  const datosGraficaParroquia = useMemo(() => {
    // Obtener todas las parroquias únicas
    const parroquias = [...new Set(datosFiltrados.map(e => e.sector || 'Sin parroquia'))];
    
    // Obtener todas las tipificaciones únicas
    const tipificaciones = [...new Set(datosFiltrados.map(e => e.tipificacion || 'Sin tipificar'))];
    
    // Agrupar datos por parroquia
    const datosAgrupados = parroquias.map(parroquia => {
      const expedientesParroquia = datosFiltrados.filter(e => (e.sector || 'Sin parroquia') === parroquia);
      
      const dato = { parroquia };
      
      // Contar casos por tipificación en esta parroquia
      tipificaciones.forEach(tip => {
        const casos = expedientesParroquia.filter(e => (e.tipificacion || 'Sin tipificar') === tip);
        dato[tip] = casos.length;
      });
      
      return dato;
    });
    
    return { datos: datosAgrupados, tipificaciones };
  }, [datosFiltrados]);

  const COLORES_TIPIFICACION = [
    '#2457A6', '#0E7C86', '#1F8A4C', '#C58A1A', '#8E44AD',
    '#C0392B', '#16A085', '#D35400', '#2C3E50', '#7F8C8D',
  ];

  return (
    <div className="panel-principal">

      
      <section className="stats-grid">

        <div onClick={() => setTipoActivo("todos")}>
          <StatCard titulo="Total General" valor={conteo.totalGeneral} tono="purple" />
        </div>

        <div onClick={() => setTipoActivo("registrados")}>
          <StatCard titulo="Registrados" valor={conteo.registrados} tono="blue" />
        </div>

        <div onClick={() => setTipoActivo("revision")}>
          <StatCard titulo="En Revisión" valor={conteo.revision} tono="teal" />
        </div>

        <div onClick={() => setTipoActivo("aprobados")}>
          <StatCard titulo="Aprobados" valor={conteo.aprobados} tono="green" />
        </div>

        <div onClick={() => setTipoActivo("observados")}>
          <StatCard titulo="Observados" valor={conteo.observados} tono="amber" />
        </div>

      </section>

      {/* Gráfica de casos por parroquia y tipo */}
      {datosGraficaParroquia.datos.length > 0 && (
        <div style={{
          background: '#fff',
          border: '1px solid #e0e0e0',
          borderRadius: '12px',
          padding: '20px',
          marginBottom: '20px',
          boxShadow: '0 2px 8px rgba(0,0,0,0.05)',
        }}>
          <h3 style={{ margin: '0 0 15px 0', color: '#18304E', fontSize: '16px' }}>
            Casos por Parroquia y Tipo de Caso
          </h3>
          <ResponsiveContainer width="100%" height={400}>
            <BarChart data={datosGraficaParroquia.datos}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis 
                dataKey="parroquia" 
                angle={-45}
                textAnchor="end"
                height={100}
                style={{ fontSize: '12px' }}
              />
              <YAxis allowDecimals={false} />
              <Tooltip 
                contentStyle={{ 
                  backgroundColor: '#fff',
                  border: '1px solid #ccc',
                  borderRadius: '8px'
                }}
              />
              <Legend wrapperStyle={{ paddingTop: '20px' }} />
              {datosGraficaParroquia.tipificaciones.map((tipificacion, index) => (
                <Bar
                  key={tipificacion}
                  dataKey={tipificacion}
                  stackId="a"
                  fill={COLORES_TIPIFICACION[index % COLORES_TIPIFICACION.length]}
                  name={tipificacion}
                />
              ))}
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}

      
      <div className="datatable-toolbar">

        <div className="toolbar-left">
          <span className="datatable-info">
            Mostrando <b>{conteo.filtrados}</b> registros
          </span>
        </div>

        <div className="toolbar-center">
          <input
            className="datatable-input"
            placeholder="Buscar expediente, representante, sector o código..."
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
          />
        </div>

        <div className="toolbar-right">
          <button className="btn-export" onClick={exportarExcel}>📊 Excel</button>
          <button className="btn-export" onClick={exportarPDF}>🧾 PDF</button>
        </div>

      </div>

      
      <DataTable
        customStyles={estilosTabla}
        columns={columnas}
        data={datosFiltrados}
        pagination
        responsive
        highlightOnHover
        pointerOnHover
        paginationPerPage={10}
        paginationRowsPerPageOptions={[10, 20, 50, 100]}
        onRowClicked={(row) => setFichaAbierta(row)}
      />

      
      {fichaAbierta && (
        <div className="modal-overlay" onClick={() => setFichaAbierta(null)}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <h3>📁 Ficha de Expediente</h3>

            <p><b>Código:</b> {fichaAbierta.codigo}</p>
            <p><b>Nombre:</b> {fichaAbierta.nna_nombre}</p>
            <p><b>Representante:</b> {fichaAbierta.representante_nombre}</p>
            <p><b>Estado:</b> {fichaAbierta.estatus}</p>
            <p><b>Fecha:</b> {formatearFecha(fichaAbierta.fecha)}</p>
            <p><b>Sector:</b> {fichaAbierta.sector}</p>
            <p><b>Días:</b> {fichaAbierta.dias}</p>
          </div>
        </div>
      )}

    </div>
  );
}