import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Delete,
  Get,
  Header,
  Inject,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  UseGuards,
} from '@nestjs/common';
import { AuthGuard } from '../auth/auth.guard';
import { CurrentCustomerId } from '../auth/current-customer.decorator';
import { CartService } from './cart.service';
import {
  InvalidQuantityError,
  ItemNotFoundError,
  ItemUnavailableError,
  RestaurantConflictError,
  type CartView,
} from './cart.types';

const NO_STORE = 'no-store';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Domain errors become the HTTP answers the web app relies on.
async function mapErrors(work: Promise<CartView>): Promise<CartView> {
  try {
    return await work;
  } catch (error) {
    if (error instanceof RestaurantConflictError) {
      throw new ConflictException({
        code: 'CART_RESTAURANT_CONFLICT',
        currentRestaurant: error.currentRestaurant,
        requestedRestaurant: error.requestedRestaurant,
      });
    }
    if (error instanceof ItemUnavailableError) {
      throw new ConflictException({ code: 'ITEM_UNAVAILABLE' });
    }
    if (error instanceof InvalidQuantityError) throw new BadRequestException('invalid quantity');
    if (error instanceof ItemNotFoundError) throw new NotFoundException();
    throw error;
  }
}

// The customer comes only from the verified token, never from path, query or body.
@Controller('cart')
@UseGuards(AuthGuard)
export class CartController {
  constructor(@Inject(CartService) private readonly cart: CartService) {}

  @Get()
  @Header('Cache-Control', NO_STORE)
  get(@CurrentCustomerId() customerId: string): Promise<CartView> {
    return this.cart.getCart(customerId);
  }

  @Post('items')
  @Header('Cache-Control', NO_STORE)
  add(
    @CurrentCustomerId() customerId: string,
    @Body() body: { itemId?: unknown; replaceCart?: unknown } | undefined,
  ): Promise<CartView> {
    const itemId = body?.itemId;
    const replaceCart = body?.replaceCart;
    if (typeof itemId !== 'string' || !UUID.test(itemId)) {
      throw new BadRequestException('itemId must be a UUID');
    }
    if (replaceCart !== undefined && typeof replaceCart !== 'boolean') {
      throw new BadRequestException('replaceCart must be a boolean');
    }
    return mapErrors(this.cart.addItem(customerId, itemId, { replaceCart }));
  }

  @Put('items/:itemId')
  @Header('Cache-Control', NO_STORE)
  setQuantity(
    @CurrentCustomerId() customerId: string,
    @Param('itemId', ParseUUIDPipe) itemId: string,
    @Body() body: { quantity?: unknown } | undefined,
  ): Promise<CartView> {
    if (typeof body?.quantity !== 'number') throw new BadRequestException('quantity must be a number');
    return mapErrors(this.cart.setQuantity(customerId, itemId, body.quantity));
  }

  @Delete('items/:itemId')
  @Header('Cache-Control', NO_STORE)
  remove(
    @CurrentCustomerId() customerId: string,
    @Param('itemId', ParseUUIDPipe) itemId: string,
  ): Promise<CartView> {
    return mapErrors(this.cart.removeItem(customerId, itemId));
  }
}
