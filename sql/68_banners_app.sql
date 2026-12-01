-- ============================================================
-- 68 — BANNERS DE LA APP VIDA COMPRAS
-- El carrusel del inicio y la "promo del día" (la ventana que sale al abrir
-- la app). Se administran en el panel: Precios → Banners de la app.
-- Sin esta tabla la app igual muestra tarjetas armadas con las promociones
-- vigentes (ver backend/src/domain/bannersApp.mjs).
--   · Accion: qué pasa al tocar el banner (OFERTAS, PRODUCTO, CATEGORIA,
--     CLUB, TIENDAS, URL o NINGUNA); Destino: el id o el enlace.
--   · EsPromoDelDia: el banner se muestra también como ventana al abrir.
-- ============================================================

IF OBJECT_ID('VIDA_APP_BANNERS','U') IS NULL
CREATE TABLE VIDA_APP_BANNERS (
  idBanner       BIGINT IDENTITY(1,1) NOT NULL CONSTRAINT PK_APP_BANNERS PRIMARY KEY,
  idBranch       BIGINT         NOT NULL,
  idCuenta       BIGINT         NOT NULL,
  Titulo         NVARCHAR(80)   NOT NULL,
  Subtitulo      NVARCHAR(160)  NULL,
  ImagenURL      VARCHAR(300)   NULL,
  ColorFondo     VARCHAR(9)     NULL,
  Accion         VARCHAR(12)    NOT NULL CONSTRAINT DF_APP_BANNERS_ACCION DEFAULT 'OFERTAS'
                 CONSTRAINT CK_APP_BANNERS_ACCION CHECK (Accion IN ('OFERTAS','PRODUCTO','CATEGORIA','CLUB','TIENDAS','URL','NINGUNA')),
  Destino        VARCHAR(300)   NULL,
  Orden          INT            NOT NULL CONSTRAINT DF_APP_BANNERS_ORDEN DEFAULT 0,
  EsPromoDelDia  BIT            NOT NULL CONSTRAINT DF_APP_BANNERS_DIA DEFAULT 0,
  FechaInicio    DATE           NULL,
  FechaFin       DATE           NULL,
  Status         VARCHAR(10)    NOT NULL CONSTRAINT DF_APP_BANNERS_STATUS DEFAULT 'ACTIVO'
                 CONSTRAINT CK_APP_BANNERS_STATUS CHECK (Status IN ('ACTIVO','INACTIVO')),
  FechaAlta      DATETIME       NOT NULL CONSTRAINT DF_APP_BANNERS_FECHA DEFAULT GETUTCDATE(),
  UsuAlta        VARCHAR(20)    NULL,
  FechaMod       DATETIME       NULL,
  UsuMod         VARCHAR(20)    NULL
);
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name='IX_APP_BANNERS_CUENTA' AND object_id=OBJECT_ID('VIDA_APP_BANNERS'))
  CREATE NONCLUSTERED INDEX IX_APP_BANNERS_CUENTA ON VIDA_APP_BANNERS (idBranch, idCuenta, Status, Orden);
GO
