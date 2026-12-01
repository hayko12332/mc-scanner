import { describe, expect, it } from 'vitest';
import { HELP, HELP_PATHS, helpPage } from './help.js';
import { SITE_PATHS } from './router.js';

describe('Help center', () => {
  it('renders the index and every article, routed and in the site frame', () => {
    expect(helpPage('/help')).toContain('HaulPanel help');
    for (const slug of Object.keys(HELP)) {
      const html = helpPage(`/help/${slug}`)!;
      expect(html).toContain('<ol class="help-steps">');
      expect(html).toContain('"@type":"HowTo"');
      expect(SITE_PATHS.has(`/help/${slug}`)).toBe(true);
    }
    expect(HELP_PATHS).toContain('/help/broker-credit-checks');
    expect(helpPage('/help/nope')).toBeNull();
  });
});
