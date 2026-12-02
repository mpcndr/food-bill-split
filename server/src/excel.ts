import ExcelJS from 'exceljs';
import { SHEET_NAME, STYLES, type CellValue, type Grid, type SheetSpec } from '@bill/shared';

const argb = (hex: string) => `FF${hex.toUpperCase()}`;

/** Write the template-shaped sheet to an .xlsx buffer (formulas + cached values + template colours). */
export async function sheetToXlsx(spec: SheetSpec, title: string): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Food Bill Split';
  wb.title = title;
  const ws = wb.addWorksheet(spec.name, {
    views: [{ state: 'frozen', ySplit: spec.frozenRows, xSplit: 0 }],
    properties: { defaultRowHeight: 18 },
  });

  ws.columns = spec.colWidths.map((px) => ({ width: Math.max(4, Math.round((px / 7) * 10) / 10) }));

  spec.rows.forEach((row, r) => {
    const xRow = ws.getRow(r + 1);
    const h = spec.rowHeights[r];
    if (h) xRow.height = Math.round(h * 0.75);
    row.forEach((cell, c) => {
      if (!cell) return;
      const x = xRow.getCell(c + 1);
      if (cell.f) {
        const result = cell.v === null || cell.v === '' ? undefined : cell.v;
        x.value = { formula: cell.f, result } as ExcelJS.CellFormulaValue;
      } else if (cell.v !== null && cell.v !== undefined) {
        x.value = cell.v;
      }
      const s = cell.s ? STYLES[cell.s] : undefined;
      if (!s) return;
      if (s.fill) x.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: argb(s.fill) } };
      x.font = {
        name: 'Arial',
        size: s.size ?? 10,
        bold: !!s.bold,
        ...(s.color ? { color: { argb: argb(s.color) } } : {}),
      };
      if (s.numFmt) x.numFmt = s.numFmt;
      x.alignment = {
        vertical: 'middle',
        horizontal: s.align ?? 'left',
        wrapText: !!s.wrap,
      };
      x.border = {
        top: { style: 'thin', color: { argb: 'FFD9D9D9' } },
        bottom: { style: 'thin', color: { argb: 'FFD9D9D9' } },
        left: { style: 'thin', color: { argb: 'FFD9D9D9' } },
        right: { style: 'thin', color: { argb: 'FFD9D9D9' } },
      };
    });
    xRow.commit();
  });

  for (const m of spec.merges) {
    ws.mergeCells(m.r1 + 1, m.c1 + 1, m.r2 + 1, m.c2 + 1);
  }

  const out = await wb.xlsx.writeBuffer();
  return Buffer.from(out as ArrayBuffer);
}

function cellToValue(v: ExcelJS.CellValue): CellValue {
  if (v === null || v === undefined) return null;
  if (typeof v === 'number' || typeof v === 'string') return v;
  if (typeof v === 'boolean') return v ? 'TRUE' : 'FALSE';
  if (v instanceof Date) {
    const d = String(v.getUTCDate()).padStart(2, '0');
    const m = String(v.getUTCMonth() + 1).padStart(2, '0');
    return `${d}/${m}/${String(v.getUTCFullYear()).slice(-2)}`;
  }
  if (typeof v === 'object') {
    if ('richText' in v && Array.isArray(v.richText)) return v.richText.map((t) => t.text).join('');
    if ('formula' in v || 'sharedFormula' in v) {
      const res = (v as { result?: unknown }).result;
      if (res === undefined || res === null) return null;
      if (typeof res === 'object' && res !== null && 'error' in res) return null;
      return cellToValue(res as ExcelJS.CellValue);
    }
    if ('text' in v) return String((v as { text: unknown }).text ?? '');
    if ('error' in v) return null;
  }
  return null;
}

/** Read the template sheet (or the first sheet) of an .xlsx file into a plain grid. */
export async function xlsxToGrid(buffer: Buffer): Promise<{ grid: Grid; sheetName: string }> {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buffer as unknown as ArrayBuffer);
  const ws = wb.getWorksheet(SHEET_NAME) ?? wb.worksheets[0];
  if (!ws) throw new Error('ไฟล์ไม่มีชีต');
  const grid: Grid = [];
  const width = ws.columnCount;
  for (let r = 1; r <= ws.rowCount; r++) {
    const row = ws.getRow(r);
    const out: CellValue[] = [];
    for (let c = 1; c <= width; c++) {
      const cell = row.getCell(c);
      // merged slave cells repeat the master's value in exceljs — keep only the master
      if (cell.isMerged && cell.master && cell.master.address !== cell.address) {
        out.push(null);
        continue;
      }
      out.push(cellToValue(cell.value));
    }
    grid.push(out);
  }
  return { grid, sheetName: ws.name };
}
