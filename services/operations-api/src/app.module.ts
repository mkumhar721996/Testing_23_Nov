import { Module } from '@nestjs/common';
import { AuthModule } from './auth/auth.module';
import { HealthModule } from './health/health.module';
import { MyWorkModule } from './my-work/my-work.module';
import { ReportsModule } from './reports/reports.module';
import { RestaurantsModule } from './restaurants/restaurants.module';

@Module({
  imports: [AuthModule, MyWorkModule, ReportsModule, RestaurantsModule, HealthModule],
})
export class AppModule {}
