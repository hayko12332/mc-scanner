import { describe, expect, it } from 'vitest';
import { COMPANY_COPY, type Co } from './companies.copy.js';

const co = (operation: string): Co => ({
  c: { mc: 1207736, dot: 3578209, name: 'COASTLINE DISPOSAL LLC', dba: '', city: 'CENTERVILLE', state: 'MA', kinds: 'C', operation,
    powerUnits: 2, drivers: 2, cargo: ['Garbage/Refuse'], addedOn: '2021-01-01', mcs150On: '2025-01-01' },
  nm: 'Coastline Disposal LLC', where: 'Centerville, MA', broker: false, both: false, age: 5,
} as unknown as Co);

describe('company page wording', () => {
  it('lists cargo as the census says it, not as an authorization', () => {
    for (const lang of ['en', 'es', 'ru'] as const) {
      const t = COMPANY_COPY[lang].about(co('A'));
      expect(t).not.toMatch(/authorized to haul|autorizado para transportar|разрешено возить/i);
    }
  });

  it('says an intrastate carrier has no interstate operating authority', () => {
    expect(COMPANY_COPY.en.about(co('C'))).toContain('not interstate operating authority');
    expect(COMPANY_COPY.es.about(co('C'))).toContain('no es autoridad operativa interestatal');
    expect(COMPANY_COPY.ru.about(co('C'))).toContain('не лицензия на межштатные перевозки');
    expect(COMPANY_COPY.en.about(co('A'))).not.toContain('interstate operating authority');
  });
});
