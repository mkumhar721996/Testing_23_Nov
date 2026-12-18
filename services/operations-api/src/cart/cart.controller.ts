import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  Inject,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
} from '@nestjs/common';
import { CartService } from './cart.service';
import type { CartView } from './cart.types';

// Public like the restaurants endpoints (sign-in is another story): the unguessable cart id is the capability.
// `no-store` keeps prices and availability fresh on every request.
const NO_STORE = 'no-store';

const isInt = (value: unknown): value is number => Number.isInteger(value);

function badRequest(message: string): never {
  throw new BadRequestException(message);
}

@Controller('carts')
export class CartController {
  constructor(@Inject(CartService) private readonly service: CartService) {}

  @Header('Cache-Control', NO_STORE)
  @Post()
  async create(): Promise<{ id: string }> {
    return { id: await this.service.create() };
  }

  @Header('Cache-Control', NO_STORE)
  @Get(':id')
  view(@Param('id', ParseUUIDPipe) id: string): Promise<CartView> {
    return this.service.view(id);
  }

  @Header('Cache-Control', NO_STORE)
  @Post(':id/items')
  @HttpCode(200)
  addItem(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { menuItemId?: unknown; quantity?: unknown },
  ): Promise<CartView> {
    if (typeof body?.menuItemId !== 'string') badRequest('menuItemId must be a string');
    if (!isInt(body.quantity)) badRequest('quantity must be an integer');
    return this.service.addItem(id, body.menuItemId, body.quantity);
  }

  @Header('Cache-Control', NO_STORE)
  @Patch(':id/items/:menuItemId')
  setQuantity(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('menuItemId', ParseUUIDPipe) menuItemId: string,
    @Body() body: { quantity?: unknown },
  ): Promise<CartView> {
    if (!isInt(body?.quantity)) badRequest('quantity must be an integer');
    return this.service.setQuantity(id, menuItemId, body.quantity);
  }

  @Header('Cache-Control', NO_STORE)
  @Delete(':id/items/:menuItemId')
  removeItem(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('menuItemId', ParseUUIDPipe) menuItemId: string,
  ): Promise<CartView> {
    return this.service.removeItem(id, menuItemId);
  }

  @Header('Cache-Control', NO_STORE)
  @Put(':id/note')
  setNote(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { note?: unknown },
  ): Promise<CartView> {
    if (typeof body?.note !== 'string') badRequest('note must be a string');
    return this.service.setNote(id, body.note);
  }

  @Header('Cache-Control', NO_STORE)
  @Post(':id/checkout')
  @HttpCode(200)
  checkout(@Param('id', ParseUUIDPipe) id: string): Promise<{ ready: true }> {
    return this.service.checkout(id);
  }
}
