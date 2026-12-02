-- ============================================================
-- 67 — CONCILIACIÓN BANCARIA DE LOS PAGOS ELECTRÓNICOS DE LA CAJA
-- Biopago, Pago Móvil, transferencia y Zelle se cobran fuera del sistema y la
-- cajera anota la referencia. Para comprobar que el dinero sí llegó, la tienda
-- sube el listado de operaciones de su banco y el sistema lo cruza con las
-- ventas (ver backend/src/domain/conciliacionBanco.mjs).
--   · VIDA_BANCO_CARGAS: cada archivo subido.
--   · VIDA_BANCO_MOVIMIENTOS: los ingresos de ese archivo. Si se vuelve a
--     subir un periodo que se solapa, los movimientos repetidos se omiten.
--   · VIDA_COMISIONES_FORMA_PAGO: % que cobra el banco por cada forma de
--     pago en cada tienda, para ver lo que llega neto.
-- ============================================================

IF OBJECT_ID('VIDA_BANCO_CARGAS','U') IS NULL
CREATE TABLE VIDA_BANCO_CARGAS (
  idCarga        BIGINT IDENTITY(1,1) NOT NULL CONSTRAINT PK_BANCO_CARGAS PRIMARY KEY,
  idBranch       BIGINT        NOT NULL,
  idCuenta       BIGINT        NOT NULL,
  idPuntoVenta   BIGINT        NOT NULL,
  Moneda         CHAR(3)       NOT NULL CONSTRAINT CK_BANCO_CARGAS_MONEDA CHECK (Moneda IN ('VES','USD')),
  ArchivoNombre  NVARCHAR(200) NULL,
  Movimientos    INT           NOT NULL,   -- nuevos guardados
  Repetidos      INT           NOT NULL CONSTRAINT DF_BANCO_CARGAS_REP DEFAULT 0,
  FechaDesde     DATE          NULL,
  FechaHasta     DATE          NULL,
  FechaAlta      DATETIME      NOT NULL CONSTRAINT DF_BANCO_CARGAS_FECHA DEFAULT GETUTCDATE(),
  UsuAlta        VARCHAR(20)   NULL
);
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name='IX_BANCO_CARGAS_PV' AND object_id=OBJECT_ID('VIDA_BANCO_CARGAS'))
  CREATE NONCLUSTERED INDEX IX_BANCO_CARGAS_PV ON VIDA_BANCO_CARGAS (idBranch, idCuenta, idPuntoVenta, FechaAlta);
GO

IF OBJECT_ID('VIDA_BANCO_MOVIMIENTOS','U') IS NULL
CREATE TABLE VIDA_BANCO_MOVIMIENTOS (
  idMovimiento   BIGINT IDENTITY(1,1) NOT NULL CONSTRAINT PK_BANCO_MOVIMIENTOS PRIMARY KEY,
  idCarga        BIGINT        NOT NULL CONSTRAINT FK_BANCO_MOV_CARGA REFERENCES VIDA_BANCO_CARGAS(idCarga) ON DELETE CASCADE,
  idBranch       BIGINT        NOT NULL,
  idCuenta       BIGINT        NOT NULL,
  idPuntoVenta   BIGINT        NOT NULL,
  Moneda         CHAR(3)       NOT NULL,
  Fecha          DATE          NOT NULL,
  Referencia     VARCHAR(40)   NOT NULL,
  RefNorm        VARCHAR(40)   NOT NULL,   -- solo dígitos (o letras y números)
  Monto          DECIMAL(18,2) NOT NULL CONSTRAINT CK_BANCO_MOV_MONTO CHECK (Monto > 0),
  Descripcion    NVARCHAR(200) NULL
);
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name='IX_BANCO_MOV_PV_FECHA' AND object_id=OBJECT_ID('VIDA_BANCO_MOVIMIENTOS'))
  CREATE NONCLUSTERED INDEX IX_BANCO_MOV_PV_FECHA ON VIDA_BANCO_MOVIMIENTOS (idBranch, idCuenta, idPuntoVenta, Moneda, Fecha)
    INCLUDE (RefNorm, Monto);
GO

IF OBJECT_ID('VIDA_COMISIONES_FORMA_PAGO','U') IS NULL
CREATE TABLE VIDA_COMISIONES_FORMA_PAGO (
  idBranch       BIGINT        NOT NULL,
  idCuenta       BIGINT        NOT NULL,
  idPuntoVenta   BIGINT        NOT NULL,
  Forma          VARCHAR(20)   NOT NULL,   -- PAGO_MOVIL, TRANSFERENCIA, BIOPAGO, ZELLE
  Pct            DECIMAL(6,3)  NOT NULL CONSTRAINT CK_COMISION_FORMA_PCT CHECK (Pct >= 0 AND Pct <= 20),
  FechaMod       DATETIME      NOT NULL CONSTRAINT DF_COMISION_FORMA_FECHA DEFAULT GETUTCDATE(),
  UsuMod         VARCHAR(20)   NULL,
  CONSTRAINT PK_COMISIONES_FORMA_PAGO PRIMARY KEY (idBranch, idCuenta, idPuntoVenta, Forma)
);
GO
