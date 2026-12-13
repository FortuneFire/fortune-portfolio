import { normalizeProjectSlug } from './project-slug';

describe('normalizeProjectSlug', () => {
  it('converts whitespace and separators to a single lowercase hyphen', () => {
    expect(normalizeProjectSlug('  Sun_Global.Advisory / Website!!  '))
      .toBe('sun-global-advisory-website');
  });

  it('removes leading, trailing, and repeated hyphens', () => {
    expect(normalizeProjectSlug('--My---Project--')).toBe('my-project');
  });

  it('normalizes accented letters', () => {
    expect(normalizeProjectSlug('Café Résumé')).toBe('cafe-resume');
  });

  it('removes unsupported characters without creating extra separators', () => {
    expect(normalizeProjectSlug('foo🚀bar')).toBe('foobar');
  });
});
