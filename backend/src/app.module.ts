import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { SupabaseModule } from './supabase/supabase.module.js';
import { AuthController } from './auth/auth.controller.js';
import { CategoriasController, ProductosController } from './productos/productos.controller.js';
import { ComprasController } from './compras/compras.controller.js';
import { InventarioController } from './inventario/inventario.controller.js';
import { PedidosController } from './pedidos/pedidos.controller.js';
import { CajaController } from './caja/caja.controller.js';
import { PersonalController } from './personal/personal.controller.js';
import { DocumentosController } from './documentos/documentos.controller.js';
import { ReportesController } from './reportes/reportes.controller.js';
import { ConfiguracionController } from './configuracion/configuracion.controller.js';

@Module({
  imports: [ConfigModule.forRoot({ isGlobal: true }), SupabaseModule],
  controllers: [
    AppController,
    AuthController,
    ProductosController,
    CategoriasController,
    ComprasController,
    InventarioController,
    PedidosController,
    CajaController,
    PersonalController,
    DocumentosController,
    ReportesController,
    ConfiguracionController,
  ],
  providers: [AppService],
})
export class AppModule {}
