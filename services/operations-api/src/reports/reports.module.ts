import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { DatabaseModule } from '../db/database.module';
import { PgTrendRepository } from './pg-trend.repository';
import { ReportsController } from './reports.controller';
import { CLOCK, ReportsService } from './reports.service';
import { TREND_REPOSITORY } from './trend.repository';

@Module({
  imports: [AuthModule, DatabaseModule],
  controllers: [ReportsController],
  providers: [
    ReportsService,
    { provide: TREND_REPOSITORY, useClass: PgTrendRepository },
    { provide: CLOCK, useValue: { now: () => new Date() } },
  ],
})
export class ReportsModule {}
