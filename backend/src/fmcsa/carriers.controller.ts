import { Controller, Get, Param, ParseIntPipe } from '@nestjs/common';
import type { Insurance } from './fmcsa.types.js';
import { InsuranceService } from './insurance.service.js';

// New MC leads and the MC range scanner are for signed-in users: they live in the CRM controller (GET /api/crm/leads/*).

@Controller('carriers')
export class CarriersController {
  constructor(private readonly insurance: InsuranceService) {}

  @Get(':mc/insurance')
  insuranceFor(@Param('mc', ParseIntPipe) mc: number): Promise<Insurance> {
    return this.insurance.forMc(mc);
  }
}
