import { Module } from '@nestjs/common';
import { DatabaseModule } from '../db/database.module';
import { PgRestaurantsRepository } from './pg-restaurants.repository';
import { RESTAURANT_REPOSITORY } from './restaurants.repository';
import { RestaurantsController } from './restaurants.controller';
import { RestaurantsService } from './restaurants.service';

@Module({
  imports: [DatabaseModule],
  controllers: [RestaurantsController],
  providers: [
    RestaurantsService,
    { provide: RESTAURANT_REPOSITORY, useClass: PgRestaurantsRepository },
  ],
})
export class RestaurantsModule {}
