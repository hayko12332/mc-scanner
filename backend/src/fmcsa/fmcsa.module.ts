import { Module } from '@nestjs/common';
import { CarriersController } from './carriers.controller.js';
import { CarriersService } from './carriers.service.js';
import { InsuranceService } from './insurance.service.js';
import { LookupController } from './lookup.controller.js';
import { LookupService } from './lookup.service.js';
import { SocrataClient } from './socrata.client.js';
import { SourceProbeService } from './source-probe.service.js';
import { TrailerService } from './trailers.js';
import { CompaniesSyncService } from '../site/companies.sync.js';
import { IndexNowService } from '../site/indexnow.service.js';

@Module({
  controllers: [CarriersController, LookupController],
  providers: [SocrataClient, TrailerService, CarriersService, InsuranceService, LookupService, SourceProbeService, CompaniesSyncService, IndexNowService],
  // The dispatch board checks brokers and carriers with the same lookup, and serves New MC leads and the scanner to signed-in users.
  exports: [LookupService, CarriersService, TrailerService],
})
export class FmcsaModule {}
