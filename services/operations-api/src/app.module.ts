import { Module } from '@nestjs/common';
import { AuthModule } from './auth/auth.module';
import { HealthModule } from './health/health.module';
import { MeModule } from './me/me.module';
import { MyWorkModule } from './my-work/my-work.module';
import { RestaurantsModule } from './restaurants/restaurants.module';

@Module({
  imports: [AuthModule, MeModule, MyWorkModule, RestaurantsModule, HealthModule],
})
export class AppModule {}
