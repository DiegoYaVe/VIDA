// Disparador del aviso flotante (components/AvisoFlotante.jsx). Va aparte y
// sin dependencias para que cualquier módulo lo use sin imports circulares.
// Puede haber varios avisos montados (uno en la raíz y otro dentro de una
// ventana Modal, que tapa a la raíz): el último montado es el que se ve.
const oyentes = [];
export function escucharAvisos(fn) {
  oyentes.push(fn);
  return () => { const i = oyentes.lastIndexOf(fn); if (i >= 0) oyentes.splice(i, 1); };
}
export function mostrarAviso(texto) { oyentes[oyentes.length - 1]?.(texto); }
