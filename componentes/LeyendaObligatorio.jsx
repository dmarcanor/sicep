/**
 * Leyenda que indica que los campos con asterisco rojo son obligatorios.
 * Se usa debajo del título en los formularios.
 */
export default function LeyendaObligatorio() {
  return (
    <p style={{ 
      fontSize: "12px", 
      color: "#666", 
      margin: "4px 0 8px 0",
      fontStyle: "italic"
    }}>
      <span style={{ color: "#E05656", fontWeight: "bold" }}>*</span> Los campos marcados con asterisco son obligatorios
    </p>
  );
}
