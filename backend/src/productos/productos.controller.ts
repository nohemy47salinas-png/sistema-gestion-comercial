import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { AuthGuard, type RequestConUsuario } from '../auth/auth.guard.js';
import { SupabaseService } from '../supabase/supabase.service.js';

interface ProductoDto {
  codigo?: string;
  nombre: string;
  categoria_id?: number;
  unidad?: string;
  precio_individual: number;
  precio_mayor: number;
  cantidad_minima_mayor?: number;
  stock_minimo?: number;
  activo?: boolean;
}

/** Proceso 1: Gestionar productos y precios. */
@Controller('productos')
@UseGuards(AuthGuard)
export class ProductosController {
  constructor(private readonly supabase: SupabaseService) {}

  @Get()
  async listar(@Req() req: RequestConUsuario) {
    const { data, error } = await this.supabase
      .forUser(req.token)
      .from('productos')
      .select('*, existencias(cantidad)')
      .order('nombre');
    if (error) throw new BadRequestException(error.message);
    return data;
  }

  @Post()
  async crear(@Req() req: RequestConUsuario, @Body() body: ProductoDto) {
    const { data, error } = await this.supabase
      .forUser(req.token)
      .from('productos')
      .insert(body)
      .select()
      .single();
    if (error) throw new BadRequestException(error.message);
    return data;
  }

  @Patch(':id')
  async actualizar(
    @Req() req: RequestConUsuario,
    @Param('id', ParseIntPipe) id: number,
    @Body() body: Partial<ProductoDto>,
  ) {
    const { data, error } = await this.supabase
      .forUser(req.token)
      .from('productos')
      .update(body)
      .eq('id', id)
      .select()
      .single();
    if (error) throw new BadRequestException(error.message);
    return data;
  }
}
