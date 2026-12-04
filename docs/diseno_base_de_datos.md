# Diseño de la base de datos — Bodega Rivera

Base de datos: **PostgreSQL en Supabase**. Cada almacén del DFD se convierte en una o más tablas.

## 1. De los almacenes del DFD a tablas

| Almacén del DFD | Tablas | Qué guarda |
|---|---|---|
| D1 Productos | `productos`, `categorias`, `historial_precios` | Catálogo, precio individual y por mayor, precios anteriores |
| D2 Compras | `compras`, `compra_detalle` | Facturas del proveedor y qué productos trajo cada una |
| D3 Proveedores e impuestos | `proveedores`, `impuestos` | Proveedores e impulsadores de marca, tasa del ISV |
| D4 Inventario | `existencias`, `movimientos_inventario` | Cantidad actual por producto y cada entrada o salida |
| D5 Ventas y pedidos | `clientes`, `pedidos`, `pedido_detalle` | Clientes (nombre, teléfono, RTN), pedidos y sus productos |
| D6 Caja | `cobros`, `cierres_caja` | Pagos (con número de factura) y cierre diario |
| D7 Documentos administrativos | `documentos` | Datos del documento; el archivo va en Supabase Storage |
| D8 Personal | `personal`, `pagos_planilla` | Empleados, su rol, salario y los pagos de planilla |
| Proceso 7 Reportes | vistas `reporte_*` | Ventas, compras, ganancia mensual y existencias bajas (solo lectura) |

## 2. Diagrama entidad-relación

```mermaid
erDiagram
    PERSONAL ||--o{ PEDIDOS : "atiende"
    PERSONAL ||--o{ COBROS : "cobra"
    PERSONAL ||--o{ CIERRES_CAJA : "cierra / revisa"
    PERSONAL ||--o{ COMPRAS : "registra"
    PERSONAL ||--o{ DOCUMENTOS : "sube"
    PERSONAL ||--o{ PAGOS_PLANILLA : "recibe"
    CLIENTES ||--o{ PEDIDOS : "hace"

    CATEGORIAS ||--o{ PRODUCTOS : "agrupa"
    PRODUCTOS ||--o{ HISTORIAL_PRECIOS : "tuvo"
    PRODUCTOS ||--|| EXISTENCIAS : "tiene"
    PRODUCTOS ||--o{ MOVIMIENTOS_INVENTARIO : "se mueve"

    PROVEEDORES ||--o{ COMPRAS : "factura"
    IMPUESTOS ||--o{ COMPRAS : "aplica"
    COMPRAS ||--|{ COMPRA_DETALLE : "contiene"
    PRODUCTOS ||--o{ COMPRA_DETALLE : "se compra"
    COMPRAS ||--o{ MOVIMIENTOS_INVENTARIO : "genera entrada"

    PEDIDOS ||--|{ PEDIDO_DETALLE : "contiene"
    PRODUCTOS ||--o{ PEDIDO_DETALLE : "se vende"
    PEDIDOS ||--o| COBROS : "se cobra una vez"
    PEDIDOS ||--o{ MOVIMIENTOS_INVENTARIO : "genera salida"
    CIERRES_CAJA ||--o{ COBROS : "agrupa"

    PRODUCTOS {
        bigint id PK
        text codigo
        text nombre
        numeric precio_individual
        numeric precio_mayor
        int cantidad_minima_mayor
        int stock_minimo
    }
    PEDIDOS {
        bigint id PK
        bigint numero
        text estado "pendiente / cobrado / cancelado"
        numeric total
        uuid atendido_por FK
    }
    COBROS {
        bigint id PK
        bigint pedido_id FK
        bigint numero_factura
        numeric monto_recibido
        text forma_pago "efectivo / transferencia / tarjeta"
        numeric cambio
    }
    CIERRES_CAJA {
        bigint id PK
        date fecha
        numeric total
        text estado "pendiente_revision / revisado / con_observaciones"
    }
    PERSONAL {
        uuid id PK
        text nombre
        text rol "administradora / cajera / atencion_cliente"
        numeric salario
        bool activo
    }
    CLIENTES {
        bigint id PK
        text nombre
        text telefono
        text rtn
    }
    PAGOS_PLANILLA {
        bigint id PK
        uuid personal_id FK
        text periodo
        numeric monto
        date fecha_pago
    }
```

Cómo leerlo: `||--o{` significa "uno a muchos". Por ejemplo, un proveedor tiene muchas compras. `||--o|` significa "uno a cero o uno": un pedido se cobra una sola vez.

## 3. Reglas del negocio que la base de datos cumple sola

1. **Precio según cantidad.** Si el cliente lleva la cantidad mínima o más, se usa el precio por mayor. Si no, el individual.
2. **Historial de precios.** Al cambiar un precio, el anterior se guarda en `historial_precios`.
3. **Compra suma inventario.** Cada producto de una compra crea una entrada en el inventario.
4. **El inventario baja solo al cobrar.** Un pedido pendiente no descuenta nada. Al registrar el cobro, se descuentan los productos.
5. **Un pedido se cobra una sola vez**, y el monto recibido no puede ser menor al total.
6. **Pago sin efectivo pide referencia** (transferencia o tarjeta).
7. **Factura duplicada bloqueada.** No se puede registrar dos veces la misma factura del mismo proveedor.
8. **Ganancia mensual = ventas cobradas − compras − planilla pagada** (vista `reporte_ganancia_mensual`).
9. **Cierre de caja.** La cajera llama a `cerrar_caja()` y se suman sus cobros del día por forma de pago. Queda "pendiente de revisión" hasta que la administradora lo revise.

## 4. Roles y permisos

| Acción | Administradora | Cajera | Atención al cliente |
|---|:-:|:-:|:-:|
| Productos y precios | Crear y editar | Ver | Ver |
| Compras, proveedores, impuestos | Todo | — | — |
| Inventario | Todo (incluye conteo físico) | Ver | Ver |
| Pedidos | Todo | Ver | Crear y ver |
| Cobros y cierre de caja | Todo y revisar cierres | Cobrar, cerrar su caja | — |
| Clientes | Todo | Ver y crear | Ver y crear |
| Personal, planilla y documentos | Todo | Solo sus datos | Solo sus datos |
| Reportes | Sí | — | — |

Los permisos se aplican dentro de la base de datos (Row Level Security de Supabase). Aunque alguien intente saltarse la pantalla, la base de datos lo bloquea. Los usuarios inician sesión con Supabase Auth (correo y contraseña), que cubre el caso 6.6 de credenciales.

## 5. Decisiones confirmadas por Nohemy

- Es para un negocio real.
- Se registran clientes con teléfono y RTN (el cliente es opcional: consumidor final).
- Ganancia = ventas − compras − pago de planilla.
- Backend en NestJS y frontend en Next.js.

## 6. Prueba

La migración `001_esquema_inicial.sql` se probó en PostgreSQL 16 con un caso completo: compra con ISV, pedido con precio por mayor, cobro con cambio, descuento de inventario, cierre de caja, pago de planilla en la ganancia, registro de clientes, bloqueo de un segundo cobro y bloqueo de permisos por rol.
