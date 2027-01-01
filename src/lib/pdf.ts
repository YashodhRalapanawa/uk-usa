/**
 * A small PDF writer for one-page summaries, so people can save a result
 * without their figures leaving the browser or the site needing a PDF library.
 * It uses the Helvetica fonts built into every PDF reader.
 */

export type PdfBlock =
  /** The answer in a dark panel, with what the person entered beside it. */
  | { type: 'summary'; label: string; amount: string; note?: string; entered: [string, string][] }
  | { type: 'heading'; text: string }
  | { type: 'text'; text: string }
  | ({ type: 'table' } & PdfTable)
  /** Two short tables next to each other, each with its own heading. */
  | { type: 'tablePair'; tables: [PdfTable & { heading: string }, PdfTable & { heading: string }] }
  /** A boxed warning. The key sentence is bold and comes first. */
  | { type: 'note'; title: string; key?: string; text?: string; strong?: boolean };

/** The first column is left aligned and the rest are right aligned. */
export interface PdfTable {
  header?: string[];
  rows: string[][];
  /** A row that adds up the ones above it. */
  totalRow?: number;
  /** The row that matters most. */
  highlightRow?: number;
}

export interface PdfDocument {
  brand: string;
  title: string;
  /** Short lines at the top right, such as the tax year and date. */
  details: string[];
  blocks: PdfBlock[];
  /** Small print at the bottom of every page. */
  footer: string;
  link: string;
}

type Font = 'regular' | 'bold';

const PAGE = { width: 595, height: 842, margin: 48 };
const CONTENT_WIDTH = PAGE.width - PAGE.margin * 2;
const RIGHT = PAGE.width - PAGE.margin;
/** Nothing but the footer goes below this. */
const CONTENT_BOTTOM = 84;

// The site's colours, as red, green and blue from 0 to 1.
const toColour = (hex: string) =>
  [0, 2, 4].map((i) => (parseInt(hex.slice(i, i + 2), 16) / 255).toFixed(3)).join(' ');
const NAVY = toColour('12324a');
const TAPE = toColour('ffcb05');
const TAPE_LIGHT = toColour('fff1bd');
const MARK = toColour('c4281c');
const INK = toColour('12212e');
const MUTED = toColour('4a5b69');
const PANEL = toColour('edf2f6');
const LINE = toColour('ccd7df');
const WHITE = toColour('ffffff');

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

interface TextStyle {
  size: number;
  font?: Font;
  colour?: string;
  align?: 'left' | 'right';
}

/** Turns a document into the bytes of a PDF file. */
export function createPdf(pdf: PdfDocument): Uint8Array<ArrayBuffer> {
  const { brand, title, details, blocks, footer, link } = pdf;
  const pages: string[][] = [[]];
  /** The bottom of what has been drawn so far, measured up from the page's end. */
  let y = PAGE.height - PAGE.margin;

  const draw = (operation: string, page = pages.at(-1)!) => page.push(operation);
  const number = (value: number) => value.toFixed(2);
  const box = (x: number, bottom: number, width: number, height: number, colour: string, page?: string[]) =>
    draw(`${colour} rg ${[x, bottom, width, height].map(number).join(' ')} re f`, page);
  const write = (
    text: string,
    x: number,
    baseline: number,
    { size, font = 'regular', colour = INK, align = 'left' }: TextStyle,
    page?: string[],
  ) => {
    const left = align === 'right' ? x - textWidth(text, size, font) : x;
    const name = font === 'bold' ? 'F2' : 'F1';
    draw(
      `BT ${colour} rg /${name} ${number(size)} Tf ${number(left)} ${number(baseline)} Td (${escapeText(text)}) Tj ET`,
      page,
    );
  };
  /** Writes wrapped lines downwards from a top edge and returns where they end. */
  const lineHeight = (size: number) => size * 1.45;
  const writeLines = (lines: string[], x: number, top: number, style: TextStyle) => {
    lines.forEach((line, index) =>
      write(line, x, top - style.size - index * lineHeight(style.size), style),
    );
    return top - lines.length * lineHeight(style.size);
  };

  /** Starts a new page if there is less room than this. */
  const makeRoom = (height: number) => {
    if (y - height >= CONTENT_BOTTOM) return;
    pages.push([]);
    y = PAGE.height - PAGE.margin;
  };

  const drawHeader = () => {
    // The tape measure from the site's icon.
    const size = 28;
    const bottom = y - size;
    box(PAGE.margin, bottom, size, size, NAVY);
    box(PAGE.margin + 3.5, bottom + 9.5, 21, 9, TAPE);
    box(PAGE.margin + 20, bottom + 9.5, 4.5, 9, MARK);
    [4, 7.5, 11].forEach((x, index) => {
      const height = index === 1 ? 3.5 : 5;
      box(PAGE.margin + 3.5 + x, bottom + 18.5 - height, 1.2, height, NAVY);
    });
    write(brand, PAGE.margin + size + 10, bottom + 7.5, { size: 19, font: 'bold', colour: NAVY });
    details.forEach((line, index) =>
      write(line, RIGHT, y - 10 - index * 14, {
        size: 9.5,
        font: index === 0 ? 'bold' : 'regular',
        colour: index === 0 ? NAVY : MUTED,
        align: 'right',
      }),
    );
    y = bottom - 14;
    box(PAGE.margin, y, CONTENT_WIDTH, 1.5, NAVY);
    y = writeLines(wrapText(title, 21, 'bold', CONTENT_WIDTH), PAGE.margin, y - 20, {
      size: 21,
      font: 'bold',
      colour: NAVY,
    });
    y -= 6;
  };

  const drawSummary = ({ label, amount, note, entered }: Extract<PdfBlock, { type: 'summary' }>) => {
    const padding = 16;
    const split = 212;
    const answerWidth = split - padding * 2;
    const labelLines = wrapText(label, 10.5, 'bold', answerWidth);
    const noteLines = note ? wrapText(note, 9.5, 'regular', answerWidth) : [];
    // Very large amounts shrink to fit the panel.
    const amountSize = Math.min(30, (30 * answerWidth) / textWidth(amount, 30, 'bold'));
    const answerHeight =
      labelLines.length * lineHeight(10.5) +
      amountSize * 1.25 +
      (noteLines.length ? 8 + noteLines.length * lineHeight(9.5) : 0);
    const rowHeight = 18;
    const height = Math.max(answerHeight, 17 + entered.length * rowHeight) + padding * 2;

    makeRoom(height);
    const top = y;
    const bottom = top - height;
    box(PAGE.margin, bottom, split, height, NAVY);
    box(PAGE.margin + split, bottom, CONTENT_WIDTH - split, height, PANEL);

    const left = PAGE.margin + padding;
    let next = writeLines(labelLines, left, top - padding, { size: 10.5, font: 'bold', colour: WHITE });
    next -= amountSize * 1.05;
    write(amount, left, next, { size: amountSize, font: 'bold', colour: TAPE });
    next -= amountSize * 0.2 + 8;
    writeLines(noteLines, left, next, { size: 9.5, colour: WHITE });

    const column = PAGE.margin + split + padding;
    write('What you entered', column, top - padding - 10.5, { size: 10.5, font: 'bold', colour: NAVY });
    entered.forEach(([name, value], index) => {
      const baseline = top - padding - 32 - index * rowHeight;
      write(name, column, baseline, { size: 9.5, colour: MUTED });
      write(value, RIGHT - padding, baseline, { size: 9.5, font: 'bold', align: 'right' });
    });
    y = bottom - 8;
  };

  const headingHeight = 40;
  const drawHeading = (text: string, x = PAGE.margin) => {
    write(text, x, y - 28, { size: 12.5, font: 'bold', colour: NAVY });
  };

  const rowHeight = 20;
  const drawRow = (table: PdfTable, index: number, x: number, width: number) => {
    const isHeader = index < 0;
    const isTotal = index === table.totalRow;
    const isHighlight = index === table.highlightRow;
    const cells = isHeader ? table.header! : table.rows[index]!;
    const bottom = y - rowHeight;
    if (isHighlight) box(x, bottom, width, rowHeight, TAPE_LIGHT);
    if (isTotal) box(x, y - 0.5, width, 1, NAVY);
    box(x, bottom, width, isHeader ? 1 : 0.5, isHeader ? NAVY : LINE);
    // The label takes whatever space the number columns leave.
    const columnWidth = cells.length > 2 ? 108 : 160;
    const style: TextStyle = {
      size: isHeader ? 9 : 10,
      font: isHeader || isTotal || isHighlight ? 'bold' : 'regular',
      colour: isHeader ? MUTED : INK,
    };
    cells.forEach((cell, column) => {
      if (column === 0) return write(cell, x + 8, bottom + 6.5, style);
      const right = x + width - 8 - (cells.length - 1 - column) * columnWidth;
      write(cell, right, bottom + 6.5, { ...style, align: 'right' });
    });
    y = bottom;
  };
  const rowIndexes = ({ header, rows }: PdfTable) => [...(header ? [-1] : []), ...rows.keys()];

  const drawTable = (table: PdfTable) => {
    for (const index of rowIndexes(table)) {
      makeRoom(rowHeight);
      drawRow(table, index, PAGE.margin, CONTENT_WIDTH);
    }
    y -= 4;
  };

  const drawTablePair = (tables: Extract<PdfBlock, { type: 'tablePair' }>['tables']) => {
    const gap = 24;
    const width = (CONTENT_WIDTH - gap) / 2;
    makeRoom(headingHeight + Math.max(...tables.map((table) => rowIndexes(table).length)) * rowHeight);
    const top = y;
    const ends = tables.map((table, side) => {
      const x = PAGE.margin + side * (width + gap);
      y = top;
      drawHeading(table.heading, x);
      y -= headingHeight;
      for (const index of rowIndexes(table)) drawRow(table, index, x, width);
      return y;
    });
    y = Math.min(...ends) - 4;
  };

  const drawNote = ({ title, key, text, strong }: Extract<PdfBlock, { type: 'note' }>) => {
    const padding = 11;
    const x = PAGE.margin + 18;
    const width = RIGHT - padding - x;
    const keyLines = key ? wrapText(key, 9.5, 'bold', width) : [];
    const textLines = text ? wrapText(text, 9.5, 'regular', width) : [];
    const height =
      padding * 2 + lineHeight(11) + 1 + (keyLines.length + textLines.length) * lineHeight(9.5);
    y -= 10;
    makeRoom(height);
    box(PAGE.margin, y - height, CONTENT_WIDTH, height, PANEL);
    box(PAGE.margin, y - height, 5, height, strong ? MARK : TAPE);
    let next = writeLines([title], x, y - padding, { size: 11, font: 'bold', colour: NAVY });
    next = writeLines(keyLines, x, next - 3, { size: 9.5, font: 'bold' });
    writeLines(textLines, x, next, { size: 9.5 });
    y -= height;
  };

  const drawText = (text: string) => {
    for (const line of wrapText(text, 9.5, 'regular', CONTENT_WIDTH)) {
      makeRoom(lineHeight(9.5));
      y = writeLines([line], PAGE.margin, y, { size: 9.5, colour: MUTED });
    }
  };

  drawHeader();
  blocks.forEach((block, index) => {
    if (block.type === 'summary') drawSummary(block);
    else if (block.type === 'heading') {
      // Room for what follows too, so a heading is never left alone.
      const next = blocks[index + 1];
      const nextHeight =
        next?.type === 'text'
          ? wrapText(next.text, 9.5, 'regular', CONTENT_WIDTH).length * lineHeight(9.5)
          : rowHeight * 2;
      makeRoom(headingHeight - 4 + nextHeight);
      drawHeading(block.text);
      y -= headingHeight - 4;
    } else if (block.type === 'text') drawText(block.text);
    else if (block.type === 'table') drawTable(block);
    else if (block.type === 'tablePair') drawTablePair(block.tables);
    else drawNote(block);
  });

  // The footer goes on last, once the number of pages is known.
  const linkText = link.replace(/^https?:\/\//, '');
  const linkWidth = textWidth(linkText, 8.5, 'bold');
  const linkBaseline = 54;
  pages.forEach((page, index) => {
    box(PAGE.margin, 68, CONTENT_WIDTH, 0.75, LINE, page);
    wrapText(footer, 8, 'regular', CONTENT_WIDTH - 130).forEach((line, lineIndex) =>
      write(line, PAGE.margin, linkBaseline - lineIndex * 11, { size: 8, colour: MUTED }, page),
    );
    write(linkText, RIGHT, linkBaseline, { size: 8.5, font: 'bold', colour: NAVY, align: 'right' }, page);
    write(`Page ${index + 1} of ${pages.length}`, RIGHT, linkBaseline - 11, { size: 8, colour: MUTED, align: 'right' }, page);
  });
  const linkArea = [RIGHT - linkWidth, linkBaseline - 3, RIGHT, linkBaseline + 9].map(number).join(' ');
  const linkAnnotation = `<< /Type /Annot /Subtype /Link /Rect [${linkArea}] /Border [0 0 0] /A << /S /URI /URI (${escapeText(link)}) >> >>`;

  // Objects 1 to 5 are fixed, then there are two for each page.
  const pageId = (index: number) => 6 + index * 2;
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R /Lang (en-GB) /ViewerPreferences << /DisplayDocTitle true >> >>',
    `<< /Type /Pages /Kids [${pages.map((_, i) => `${pageId(i)} 0 R`).join(' ')}] /Count ${pages.length} >>`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>',
    `<< /Title (${escapeText(title)}) /Author (${escapeText(brand)}) >>`,
  ];
  pages.forEach((operations, index) => {
    const content = operations.join('\n');
    objects.push(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE.width} ${PAGE.height}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Annots [${linkAnnotation}] /Contents ${pageId(index) + 1} 0 R >>`,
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
