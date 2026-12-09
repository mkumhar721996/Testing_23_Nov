import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { DatabaseModule } from '../db/database.module';
import { CART_CATALOG } from './cart-catalog';
import { CartController } from './cart.controller';
import { CART_REPOSITORY } from './cart.repository';
import { CartService } from './cart.service';
import { PgCartCatalog } from './pg-cart-catalog';
import { PgCartRepository } from './pg-cart.repository';

@Module({
  imports: [AuthModule, DatabaseModule],
  controllers: [CartController],
  providers: [
    CartService,
    { provide: CART_REPOSITORY, useClass: PgCartRepository },
    { provide: CART_CATALOG, useClass: PgCartCatalog },
  ],
})
export class CartModule {}
