import { Injectable } from '@nestjs/common';

@Injectable()
export class AppService {
  estado() {
    return { estado: 'ok', sistema: 'Bodega Rivera API' };
  }
}
