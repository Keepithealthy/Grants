import { expect, it } from 'vitest';
import { webAddress } from './link';

it('takes an address the way people paste or type it', () => {
  expect(webAddress('https://example.test/nabor?id=1')).toBe('https://example.test/nabor?id=1');
  expect(webAddress('HTTP://example.test')).toBe('HTTP://example.test');
  expect(webAddress('www.example.test/nabór 2027')).toBeNull();
  expect(webAddress('www.example.test/nabor')).toBe('https://www.example.test/nabor');
  expect(webAddress('example.test:8080/nabor')).toBe('https://example.test:8080/nabor');
});

it('refuses what does not lead to a page', () => {
  for (const text of ['nabór', 'jutro', 'javascript:alert(1)', 'ftp://example.test/plik', 'https://', 'osoba@example.test']) {
    expect(webAddress(text), text).toBeNull();
  }
});
