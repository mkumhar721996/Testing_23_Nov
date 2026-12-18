import { Module } from '@nestjs/common';
import { DatabaseModule } from '../db/database.module';
import { CART_REPOSITORY } from './cart.repository';
import { CartController } from './cart.controller';
import { CartService } from './cart.service';
import { PgCartRepository } from './pg-cart.repository';

@Module({
  imports: [DatabaseModule],
  controllers: [CartController],
  providers: [CartService, { provide: CART_REPOSITORY, useClass: PgCartRepository }],
})
export class CartModule {}
