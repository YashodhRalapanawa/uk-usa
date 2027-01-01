import { describe, expect, it } from 'vitest';
import { createPdf, textWidth, wrapText, type PdfBlock } from '../src/lib/pdf';

const make = (blocks: PdfBlock[], footer = 'Estimate only') =>
  Buffer.from(
    createPdf({
      brand: 'TaxTin',
      title: 'Your estimate',
      details: ['Tax year 2026/27', 'Made today'],
      blocks,
      footer,
      link: 'https://example.test',
    }),
  ).toString('latin1');
/** Everything written on each page: the text, where it starts and its size. */
const readPages = (file: string) =>
  [...file.matchAll(/stream\n([\s\S]*?)\nendstream/g)].map(([, content]) =>
    [...content!.matchAll(/\/F(\d) ([\d.]+) Tf ([\d.-]+) ([\d.-]+) Td \((.*)\) Tj/g)].map((m) => ({
      font: m[1] === '2' ? ('bold' as const) : ('regular' as const),
      size: Number(m[2]),
      x: Number(m[3]),
      y: Number(m[4]),
      text: m[5]!.replace(/\\(.)/g, '$1'),
    })),
  );

describe('createPdf', () => {
  it('points to every object correctly', () => {
    const file = make([{ type: 'heading', text: 'You may still owe £2,091.80' }]);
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

  it('puts the footer and page number on every page', () => {
    const rows = Array.from({ length: 80 }, (_, i) => [`Row ${i}`, '£1.00']);
    const pages = readPages(make([{ type: 'table', rows }]));
    expect(pages.length).toBeGreaterThan(1);
    pages.forEach((page, index) => {
      const text = page.map((item) => item.text);
      expect(text).toContain('Estimate only');
      expect(text).toContain(`Page ${index + 1} of ${pages.length}`);
    });
    // No row is lost or repeated.
    const written = pages.flat().filter((item) => item.text.startsWith('Row '));
    expect(written.map((item) => item.text)).toEqual(rows.map(([label]) => label));
  });

  it('keeps everything inside the margins and clear of the footer', () => {
    const big = '£1,000,000,000.00';
    const long = 'HMRC usually asks for a payment on account as well as the bill itself. '.repeat(4);
    const table = { rows: [['Income from 230 days', big], ['You keep', big]], highlightRow: 1 };
    for (let notes = 0; notes < 8; notes++) {
      const pages = readPages(
        make([
          { type: 'summary', label: long, amount: big, note: long, entered: [['Where you live', 'England, Wales or Northern Ireland']] },
          { type: 'heading', text: 'What you keep' },
          { type: 'table', header: ['', 'Year', 'Month', 'Week'], rows: [['National Insurance', big, big, big]], totalRow: 0 },
          { type: 'tablePair', tables: [{ heading: 'How it adds up', ...table }, { heading: 'If you charged more', ...table }] },
          ...Array.from({ length: notes }, () => ({ type: 'note' as const, title: 'Your first bill', key: long, text: long, strong: true })),
          { type: 'text', text: long },
        ], 'Small print'),
      );
      for (const page of pages) {
        const footerTop = page.find((item) => item.text === 'Small print')!.y;
        for (const { text, x, y, size, font } of page) {
          expect(x).toBeGreaterThanOrEqual(48);
          expect(x + textWidth(text, size, font)).toBeLessThanOrEqual(547.02);
          expect(y).toBeLessThan(842 - 48);
          const isFooter = y <= footerTop;
          if (!isFooter) expect(y).toBeGreaterThan(80);
        }
      }
    }
  });

  it('keeps a boxed note on one page', () => {
    const text = 'word '.repeat(90).trim();
    for (let count = 15; count < 35; count++) {
      const rows = Array.from({ length: count }, (_, i) => [`Row ${i}`, '1']);
      const pages = readPages(make([{ type: 'table', rows }, { type: 'note', title: 'Note title', text }]));
      const withNote = pages.filter((page) => page.some((item) => /^(Note title|word)/.test(item.text)));
      expect(withNote).toHaveLength(1);
    }
  });

  it('never leaves a heading alone at the end of a page', () => {
    for (let count = 15; count < 35; count++) {
      const rows = Array.from({ length: count }, (_, i) => [`Row ${i}`, '1']);
      const pages = readPages(
        make([{ type: 'table', rows }, { type: 'heading', text: 'Title' }, { type: 'text', text: 'Body' }]),
      );
      const page = pages.find((items) => items.some((item) => item.text === 'Title'))!;
      expect(page.map((item) => item.text)).toContain('Body');
    }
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
