/**
 * Utilidades para validación y formato de campos
 */

/**
 * Bloquea números en campos de texto (nombres, apellidos, etc.)
 * Úsalo en onChange: onChange={(e) => bloquearNumeros(e, (valor) => setValor(valor))}
 */
export const bloquearNumeros = (e, onChange) => {
  const valor = e.target.value.replace(/[0-9]/g, '');
  onChange(valor);
};

/**
 * Bloquea letras en campos numéricos (teléfono, documento, etc.)
 * Úsalo en onChange: onChange={(e) => bloquearLetras(e, (valor) => setValor(valor))}
 */
export const bloquearLetras = (e, onChange) => {
  const valor = e.target.value.replace(/[a-zA-Z]/g, '');
  onChange(valor);
};

/**
 * Convierte texto a mayúsculas automáticamente
 * Úsalo en onChange: onChange={(e) => convertirMayusculas(e, (valor) => setValor(valor))}
 */
export const convertirMayusculas = (e, onChange) => {
  const valor = e.target.value.toUpperCase();
  onChange(valor);
};

/**
 * Combina conversión a mayúsculas + bloqueo de números
 * Para campos de texto como nombres, apellidos, direcciones, etc.
 */
export const textoSoloLetras = (e, onChange) => {
  const valor = e.target.value.replace(/[0-9]/g, '').toUpperCase();
  onChange(valor);
};

/**
 * Valida formato de email
 */
export const validarEmail = (email) => {
  if (!email) return true; // Permitir vacío si no es obligatorio
  const regex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return regex.test(email);
};

/**
 * Calcula la fecha mínima para campos de fecha de nacimiento (menores de 18 años)
 * Retorna la fecha de hace 18 años en formato YYYY-MM-DD
 * Para usar como atributo 'min' en el input de fecha
 */
export const fechaMaximaNacimiento = () => {
  const hoy = new Date();
  const hace18Anios = new Date(hoy.getFullYear() - 18, hoy.getMonth(), hoy.getDate());
  return hace18Anios.toISOString().split('T')[0];
};
