-- ============================================================
-- 69 — REGISTRO WEB: OPCIÓN «ASESOR COMERCIAL» (tarea 53, 1 dic 2026)
-- En el formulario de comercializadoravida.com se agrega «Ser asesor
-- comercial»: quien quiere atender el punto de venta de una tienda VIDA.
-- La tabla solo aceptaba las 4 opciones anteriores (sql/64).
-- ============================================================
IF EXISTS (SELECT 1 FROM sys.check_constraints WHERE name='CK_PROSP_INTERES' AND parent_object_id=OBJECT_ID('VIDA_PROSPECTOS_WEB'))
  ALTER TABLE VIDA_PROSPECTOS_WEB DROP CONSTRAINT CK_PROSP_INTERES;
GO
ALTER TABLE VIDA_PROSPECTOS_WEB ADD CONSTRAINT CK_PROSP_INTERES
  CHECK (Interes IS NULL OR Interes IN ('tienda','asesor','proveedor','inversion','info'));
GO
