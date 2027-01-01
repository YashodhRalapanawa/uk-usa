/**
 * A small PDF writer for one-page summaries, so people can save a result
 * without their figures leaving the browser or the site needing a PDF library.
 * It uses the Helvetica fonts built into every PDF reader.
 */

export type PdfBlock =
  | { type: 'heading'; text: string }
  | { type: 'text'; text: string; bold?: boolean }
  | { type: 'figure'; label: string; amount: string }
  /** First column is left aligned and the rest are right aligned. */
  | { type: 'table'; header?: string[]; rows: string[][]; boldRows?: number[] };

export interface PdfDocument {
  title: string;
  subtitle: string;
  blocks: PdfBlock[];
  footer: string;
}

type Font = 'regular' | 'bold';

const PAGE = { width: 595, height: 842, margin: 48 };
const CONTENT_WIDTH = PAGE.width - PAGE.margin * 2;

// Widths of characters 32 to 126, in thousandths of the font size, from Adobe's
// published metrics for Helvetica and Helvetica-Bold.
const WIDTHS: Record<Font, number[]> = {
  regular: [
    278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556,
    556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556, 1015, 667, 667, 722, 722, 667,
    611, 778, 722, 278, 500, 667, 556, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667,
    667, 611, 278, 278, 278, 469, 556, 333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500,
    222, 833, 556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584,
  ],
  bold: [
    278, 333, 474, 556, 556, 889, 722, 238, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556,
    556, 556, 556, 556, 556, 556, 556, 333, 333, 584, 584, 584, 611, 975, 722, 722, 722, 722, 667,
    611, 778, 722, 278, 556, 722, 611, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667,
    667, 611, 333, 278, 333, 584, 556, 333, 556, 611, 556, 611, 556, 333, 611, 611, 278, 278, 556,
    278, 889, 611, 611, 611, 611, 389, 556, 333, 611, 556, 778, 556, 556, 500, 389, 280, 389, 584,
  ],
};
const POUND_WIDTH = 556;

export function textWidth(text: string, size: number, font: Font = 'regular'): number {
  let units = 0;
  for (const character of text) {
    const width =
      character === '£' ? POUND_WIDTH : WIDTHS[font][character.charCodeAt(0) - 32];
    if (width === undefined) throw new RangeError(`Cannot write "${character}" in a PDF`);
    units += width;
  }
  return (units * size) / 1000;
}

export function wrapText(text: string, size: number, font: Font, maxWidth: number): string[] {
  const lines: string[] = [];
  let line = '';
  for (const word of text.split(/\s+/)) {
    const longer = line ? `${line} ${word}` : word;
    if (line && textWidth(longer, size, font) > maxWidth) {
      lines.push(line);
      line = word;
    } else {
      line = longer;
    }
  }
  if (line) lines.push(line);
  return lines;
}

const escapeText = (text: string) => text.replace(/[\\()]/g, '\\$&');

/** Turns a document into the bytes of a PDF file. */
export function createPdf({ title, subtitle, blocks, footer }: PdfDocument): Uint8Array<ArrayBuffer> {
  const pages: string[][] = [[]];
  let y = PAGE.height - PAGE.margin;

  const draw = (operation: string) => pages.at(-1)!.push(operation);
  /** Starts a new page if there is less room than this. */
  const makeRoom = (height: number) => {
    if (y - height >= PAGE.margin) return;
    pages.push([]);
    y = PAGE.height - PAGE.margin;
  };
  const moveDown = (height: number) => {
    makeRoom(height);
    y -= height;
  };
  const write = (text: string, x: number, size: number, font: Font) => {
    const name = font === 'bold' ? 'F2' : 'F1';
    draw(`BT /${name} ${size} Tf ${x.toFixed(2)} ${y.toFixed(2)} Td (${escapeText(text)}) Tj ET`);
  };
  const paragraph = (text: string, size: number, font: Font) => {
    const lines = wrapText(text, size, font, CONTENT_WIDTH);
    // Short paragraphs stay on one page.
    if (lines.length <= 6) makeRoom(lines.length * size * 1.4);
    for (const line of lines) {
      moveDown(size * 1.4);
      write(line, PAGE.margin, size, font);
    }
  };
  const row = (cells: string[], font: Font) => {
    moveDown(18);
    // The label takes whatever space the number columns leave.
    const columnWidth = cells.length > 2 ? 108 : 160;
    cells.forEach((cell, index) => {
      if (index === 0) return write(cell, PAGE.margin, 10.5, font);
      const right = PAGE.width - PAGE.margin - (cells.length - 1 - index) * columnWidth;
      write(cell, right - textWidth(cell, 10.5, font), 10.5, font);
    });
  };

  paragraph(title, 20, 'bold');
  y -= 2;
  paragraph(subtitle, 10.5, 'regular');

  for (const block of blocks) {
    if (block.type === 'heading') {
      y -= 12;
      // Room for what follows too, so a heading is never left alone.
      makeRoom(60);
      paragraph(block.text, 13, 'bold');
      y -= 2;
    } else if (block.type === 'text') {
      y -= 3;
      paragraph(block.text, 10.5, block.bold ? 'bold' : 'regular');
    } else if (block.type === 'figure') {
      y -= 14;
      paragraph(block.label, 11, 'regular');
      paragraph(block.amount, 26, 'bold');
    } else {
      if (block.header) row(block.header, 'bold');
      block.rows.forEach((cells, index) =>
        row(cells, block.boldRows?.includes(index) ? 'bold' : 'regular'),
      );
      y -= 4;
    }
  }

  y -= 16;
  paragraph(footer, 9, 'regular');

  // Objects 1 to 5 are fixed, then there are two for each page.
  const pageId = (index: number) => 6 + index * 2;
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R /Lang (en-GB) /ViewerPreferences << /DisplayDocTitle true >> >>',
    `<< /Type /Pages /Kids [${pages.map((_, i) => `${pageId(i)} 0 R`).join(' ')}] /Count ${pages.length} >>`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>',
    `<< /Title (${escapeText(title)}) >>`,
  ];
  pages.forEach((operations, index) => {
    const content = operations.join('\n');
    objects.push(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE.width} ${PAGE.height}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${pageId(index) + 1} 0 R >>`,
      `<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
    );
  });

  let file = '%PDF-1.4\n';
  const offsets = objects.map((object, index) => {
    const offset = file.length;
    file += `${index + 1} 0 obj\n${object}\nendobj\n`;
    return offset;
  });
  const xref = file.length;
  file += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  file += offsets.map((offset) => `${String(offset).padStart(10, '0')} 00000 n \n`).join('');
  file += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R /Info 5 0 R >>\nstartxref\n${xref}\n%%EOF\n`;

  // Every character used is below 256, and £ has the same code in the PDF's
  // text encoding, so one character is one byte and the offsets above hold.
  return Uint8Array.from(file, (character) => character.charCodeAt(0));
}
