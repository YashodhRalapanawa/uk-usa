import { describe, expect, it } from 'vitest';
import { createPdf, textWidth, wrapText, type PdfBlock } from '../src/lib/pdf';

const make = (blocks: PdfBlock[], title = 'TaxTin estimate') =>
  Buffer.from(createPdf({ title, subtitle: 'Made today', blocks, footer: 'Estimate only' })).toString(
    'latin1',
  );

describe('createPdf', () => {
  it('points to every object correctly', () => {
    const file = make([{ type: 'figure', label: 'You may still owe', amount: '£2,091.80' }]);
    expect(file.startsWith('%PDF-1.4\n')).toBe(true);
    expect(file.endsWith('%%EOF\n')).toBe(true);

    const xref = Number(file.match(/startxref\n(\d+)/)![1]);
    expect(file.slice(xref, xref + 4)).toBe('xref');
    const offsets = [...file.slice(xref).matchAll(/^(\d{10}) 00000 n /gm)].map((m) => Number(m[1]));
    expect(offsets).toHaveLength(7);
    offsets.forEach((offset, index) => {
      expect(file.slice(offset)).toMatch(new RegExp(`^${index + 1} 0 obj\\n`));
    });
  });

  it('gives the right length for the page content', () => {
    const file = make([{ type: 'text', text: 'Costs £5' }]);
    const [, length, content] = file.match(/\/Length (\d+) >>\nstream\n([\s\S]*?)\nendstream/)!;
    expect(content).toHaveLength(Number(length));
    expect(content).toContain('(Costs £5)');
  });

  it('escapes brackets and backslashes', () => {
    expect(make([{ type: 'text', text: 'a (b) \\ c' }])).toContain('(a \\(b\\) \\\\ c)');
  });

  it('never splits the footer over two pages', () => {
    const footer = 'word '.repeat(40).trim(); // wraps to more than one line
    for (let count = 30; count < 45; count++) {
      const rows = Array.from({ length: count }, (_, i) => [`Row ${i}`, '1']);
      const file = Buffer.from(
        createPdf({ title: 'T', subtitle: 'S', blocks: [{ type: 'table', rows }], footer }),
      ).toString('latin1');
      const pagesWithFooter = file.split('endstream').filter((page) => page.includes('(word word'));
      expect(pagesWithFooter).toHaveLength(1);
    }
  });

  it('adds pages when it runs out of room', () => {
    const rows = Array.from({ length: 100 }, (_, i) => [`Row ${i}`, '£1.00']);
    expect(make([{ type: 'table', rows }])).toContain('/Count 3');
  });

  it('refuses characters it cannot show', () => {
    expect(() => make([{ type: 'text', text: 'Cost €5' }])).toThrow(RangeError);
  });
});

describe('text layout', () => {
  it('measures text', () => {
    expect(textWidth('£100', 10)).toBeCloseTo(22.24);
  });

  it('wraps within the width without losing words', () => {
    const text = 'HMRC usually asks for a payment on account as well as the bill itself';
    const lines = wrapText(text, 10, 'regular', 120);
    expect(lines.length).toBeGreaterThan(1);
    expect(lines.join(' ')).toBe(text);
    for (const line of lines) expect(textWidth(line, 10)).toBeLessThanOrEqual(120);
  });
});
