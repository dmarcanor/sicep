import { useState } from "react";

/**
 * Input de contraseña con botón de ojo para mostrar/ocultar.
 * Reemplaza el input type="password" tradicional.
 */
export default function PasswordInput({ 
  value, 
  onChange, 
  className = "", 
  placeholder = "",
  name = "",
  ...props 
}) {
  const [visible, setVisible] = useState(false);

  return (
    <div style={{ position: "relative", display: "flex", alignItems: "center" }}>
      <input
        type={visible ? "text" : "password"}
        value={value}
        onChange={onChange}
        className={className}
        placeholder={placeholder}
        name={name}
        style={{ width: "100%", paddingRight: "40px" }}
        {...props}
      />
      <button
        type="button"
        onClick={() => setVisible(!visible)}
        style={{
          position: "absolute",
          right: "8px",
          background: "none",
          border: "none",
          cursor: "pointer",
          fontSize: "18px",
          padding: "4px",
          color: "#666",
        }}
        title={visible ? "Ocultar contraseña" : "Mostrar contraseña"}
      >
        {visible ? "🙈" : "👁️"}
      </button>
    </div>
  );
}
