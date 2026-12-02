// src/components/CatalogoVacio.jsx
// Lo que se ve cuando el catálogo de VIDA está vacío (tarea 29). Antes solo
// decía «Sin productos en el catálogo» y el equipo no sabía qué hacer. Ahora
// explica de dónde salen los productos de VIDA y, a VIDA, la lleva directo a
// donde se cargan. A una tienda le dice que VIDA lo está preparando.
import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { BookOpen, FileSpreadsheet, Truck, SearchX } from 'lucide-react';
import api from '../services/api.js';
import { useAuthStore } from '../store/authStore.js';

const ROLES_RED = ['SUPER_ADMIN', 'ADMIN_PAIS', 'ADMIN_ESTADO'];

// filtrando: hay una búsqueda o un filtro puesto (entonces solo «no coincide»)
// pedirVida: es el catálogo de «Pedir a VIDA» (además del producto, hace falta
// que un proveedor lo tenga con precio de lista)
export default function CatalogoVacio({ filtrando = false, pedirVida = false, esVida: esVidaProp }) {
  const { usuario } = useAuthStore();
  const navigate = useNavigate();
  const [opera, setOpera] = useState(false);
  useEffect(() => {
    if (esVidaProp != null) return;
    api.get('/matriz').then(r => setOpera(!!r.data?.operaMatriz)).catch(() => {});
  }, [esVidaProp]);
  const esVida = esVidaProp ?? (ROLES_RED.includes(usuario?.TipoUsuario) || opera);

  if (filtrando) {
    return (
      <div className="text-center py-12 text-gray-400">
        <SearchX size={40} className="mx-auto mb-2 opacity-30" />
        <p className="font-medium">Ningún producto coincide con la búsqueda</p>
      </div>
    );
  }
  return (
    <div className="max-w-xl mx-auto text-center py-10 px-4">
      <BookOpen size={44} className="mx-auto mb-3 text-vida-blue opacity-30" />
      <p className="font-bold text-gray-700">El catálogo de VIDA todavía no tiene productos</p>
      {esVida ? (
        <>
          <p className="text-sm text-gray-500 mt-2">
            Aquí salen los productos <b>del catálogo de VIDA</b> (no los propios de cada tienda).
            {pedirVida && ' Para que una tienda los pueda pedir, además deben tenerlos un proveedor activo con su precio de lista.'}
            {' '}Se cargan de dos formas:
          </p>
          <div className="grid sm:grid-cols-2 gap-3 mt-4 text-left">
            <button onClick={() => navigate('/proveedores')}
              className="rounded-2xl border border-gray-200 bg-white p-4 hover:border-vida-green hover:shadow-sm">
              <p className="font-bold text-sm text-gray-800 flex items-center gap-2"><Truck size={16} className="text-vida-green" /> Lista de precios del proveedor</p>
              <p className="text-xs text-gray-500 mt-1">Proveedores → ícono de Excel. Al aprobar sus productos nuevos se crean en el catálogo de VIDA, ya con su precio.</p>
            </button>
            <button onClick={() => navigate('/inventarios')}
              className="rounded-2xl border border-gray-200 bg-white p-4 hover:border-vida-blue hover:shadow-sm">
              <p className="font-bold text-sm text-gray-800 flex items-center gap-2"><FileSpreadsheet size={16} className="text-vida-blue" /> Carga por layout</p>
              <p className="text-xs text-gray-500 mt-1">Inventarios → Carga por layout, marcando «Los productos nuevos van al catálogo de VIDA».</p>
            </button>
          </div>
        </>
      ) : (
        <p className="text-sm text-gray-500 mt-2">VIDA está preparando su catálogo. Mientras, puedes vender y cargar <b>tus propios productos</b> en Inventarios.</p>
      )}
    </div>
  );
}
