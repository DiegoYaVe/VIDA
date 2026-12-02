-- ============================================================
-- 70 — APP VIDA COMPRAS: CATEGORÍAS CON FOTO, ANUNCIOS, PROVEEDORES EN LA APP,
--      REVISTAS DE PROVEEDORES Y CONSENTIMIENTO DE DATOS (1 dic 2026)
-- Tareas 31, 38, 39, 40, 43 y 51 (pedidos de Lila y del equipo).
-- ============================================================

-- ── Tarea 40: cada categoría con su foto y su color (pantalla Categorías) ──
IF COL_LENGTH('VIDA_INVENTARIO_CATEGORIAS','ImagenCategoria') IS NULL
  ALTER TABLE VIDA_INVENTARIO_CATEGORIAS ADD ImagenCategoria VARCHAR(300) NULL, ColorCategoria VARCHAR(9) NULL;
GO

-- ── Tarea 31: dónde sale cada anuncio de la app ──
--   CARRUSEL: el carrusel del inicio (lo de siempre)
--   APERTURA: a pantalla completa al abrir la app, después del logo (sin precio)
--   FLASH:    a pantalla completa, de vez en cuando, mientras se navega
--   ALIADO:   en la sección «Aliados» (gremiales y patrocinantes)
IF COL_LENGTH('VIDA_APP_BANNERS','Ubicacion') IS NULL
  ALTER TABLE VIDA_APP_BANNERS ADD Ubicacion VARCHAR(10) NOT NULL
    CONSTRAINT DF_APP_BANNERS_UBICACION DEFAULT 'CARRUSEL'
    CONSTRAINT CK_APP_BANNERS_UBICACION CHECK (Ubicacion IN ('CARRUSEL','APERTURA','FLASH','ALIADO'));
GO

-- ── Tareas 39 y 43: el proveedor en la app ──
--   PublicarApp: VIDA decide si sale en la app (por defecto no)
--   Destacado:   «Proveedor clave»
--   Alcance:     LOCAL (consumo local de su estado) o NACIONAL («Lo nuestro»)
IF COL_LENGTH('VIDA_PROVEEDORES','LogoURL') IS NULL
  ALTER TABLE VIDA_PROVEEDORES ADD
    LogoURL      VARCHAR(300) NULL,
    PublicarApp  BIT          NOT NULL CONSTRAINT DF_PROV_PUBLICAR_APP DEFAULT 0,
    Destacado    BIT          NOT NULL CONSTRAINT DF_PROV_DESTACADO DEFAULT 0,
    Alcance      VARCHAR(10)  NULL CONSTRAINT CK_PROV_ALCANCE CHECK (Alcance IS NULL OR Alcance IN ('LOCAL','NACIONAL')),
    idEstado     BIGINT       NULL,
    DescripcionApp NVARCHAR(300) NULL;
GO

-- ── Tarea 51: revista o flyer de cada proveedor (páginas que se pasan) ──
IF OBJECT_ID('VIDA_PROVEEDORES_REVISTAS','U') IS NULL
CREATE TABLE VIDA_PROVEEDORES_REVISTAS (
  idRevista    BIGINT IDENTITY(1,1) NOT NULL CONSTRAINT PK_PROV_REVISTAS PRIMARY KEY,
  idBranch     BIGINT        NOT NULL,
  idCuenta     BIGINT        NOT NULL,
  idProveedor  BIGINT        NOT NULL,
  Titulo       NVARCHAR(120) NOT NULL,
  Tipo         VARCHAR(8)    NOT NULL CONSTRAINT CK_PROV_REVISTA_TIPO CHECK (Tipo IN ('REVISTA','FLYER')),
  FechaInicio  DATE          NULL,
  FechaFin     DATE          NULL,
  Status       VARCHAR(10)   NOT NULL CONSTRAINT DF_PROV_REVISTA_STATUS DEFAULT 'ACTIVO'
                 CONSTRAINT CK_PROV_REVISTA_STATUS CHECK (Status IN ('ACTIVO','INACTIVO')),
  FechaAlta    DATETIME      NOT NULL CONSTRAINT DF_PROV_REVISTA_FECHA DEFAULT GETUTCDATE(),
  UsuAlta      VARCHAR(20)   NULL
);
GO
IF OBJECT_ID('VIDA_PROVEEDORES_REVISTA_PAGINAS','U') IS NULL
CREATE TABLE VIDA_PROVEEDORES_REVISTA_PAGINAS (
  idPagina   BIGINT IDENTITY(1,1) NOT NULL CONSTRAINT PK_PROV_REVISTA_PAGINAS PRIMARY KEY,
  idRevista  BIGINT        NOT NULL,
  Orden      INT           NOT NULL,
  ImagenURL  VARCHAR(300)  NOT NULL
);
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name='IX_PROV_REVISTA_PAGINAS' AND object_id=OBJECT_ID('VIDA_PROVEEDORES_REVISTA_PAGINAS'))
  CREATE NONCLUSTERED INDEX IX_PROV_REVISTA_PAGINAS ON VIDA_PROVEEDORES_REVISTA_PAGINAS (idRevista, Orden);
GO

-- ── Tarea 38: consentimiento de datos del cliente de la app ──
IF COL_LENGTH('VIDA_APP_CLIENTES','ConsentimientoFecha') IS NULL
  ALTER TABLE VIDA_APP_CLIENTES ADD ConsentimientoFecha DATETIME NULL, ConsentimientoVersion VARCHAR(10) NULL;
GO
