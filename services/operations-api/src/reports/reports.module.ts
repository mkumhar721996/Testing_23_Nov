import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { DatabaseModule } from '../db/database.module';
import { PgReportsRepository } from './pg-reports.repository';
import { REPORTS_REPOSITORY } from './reports.repository';
import { ReportsController } from './reports.controller';
import { ReportsService } from './reports.service';

@Module({
  imports: [AuthModule, DatabaseModule],
  controllers: [ReportsController],
  providers: [ReportsService, { provide: REPORTS_REPOSITORY, useClass: PgReportsRepository }],
})
export class ReportsModule {}
