import ExcelJS from 'exceljs';
import PDFDocument from 'pdfkit';
import {
  escapeSafeCsvCell,
  sanitizeSpreadsheetCell,
} from '../lib/domain/security-hardening.ts';

export const CYBER_WAR_REPORT_TYPES = [
  'full_competition',
  'individual_player',
  'challenge_analysis',
  'submission_verification',
  'security_integrity',
  'staff_activity',
  'skill_rating',
] as const;

export type CyberWarReportType = (typeof CYBER_WAR_REPORT_TYPES)[number];
export type ExportFormat = 'csv' | 'xlsx' | 'pdf' | 'json';

export interface StructuredReportPayload {
  reportType: CyberWarReportType;
  title: string;
  competitionName: string;
  eventCode: string;
  generatedAt: string;
  columns: string[];
  rows: Array<Record<string, string | number | boolean | null>>;
  summaryMetrics: Record<string, string | number | boolean | null>;
}

export function serializeReportToCsv(report: StructuredReportPayload): string {
  const safeTitle = sanitizeSpreadsheetCell(report.title).replace(/[\r\n]+/g, ' ');
  const safeComp = sanitizeSpreadsheetCell(`${report.competitionName} (${report.eventCode})`).replace(/[\r\n]+/g, ' ');
  const metaHeader = [
    `# Title: ${safeTitle}`,
    `# Competition: ${safeComp}`,
    `# Generated At: ${report.generatedAt}`,
    `# Report Type: ${report.reportType}`,
  ].join('\n');

  const headerLine = report.columns.map(escapeSafeCsvCell).join(',');
  const bodyLines = report.rows.map((row) =>
    report.columns.map((col) => escapeSafeCsvCell(row[col])).join(','),
  );

  return `${metaHeader}\n${headerLine}\n${bodyLines.join('\n')}\n`;
}

export async function serializeReportToXlsxBuffer(
  report: StructuredReportPayload,
): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'KALI3977 CYBER WAR Platform';
  workbook.created = new Date();

  const summarySheet = workbook.addWorksheet('Summary');
  summarySheet.columns = [
    { header: 'Metric', key: 'metric', width: 32 },
    { header: 'Value', key: 'value', width: 48 },
  ];
  summarySheet.addRow({ metric: 'Report Title', value: sanitizeSpreadsheetCell(report.title) });
  summarySheet.addRow({
    metric: 'Competition',
    value: sanitizeSpreadsheetCell(`${report.competitionName} (${report.eventCode})`),
  });
  summarySheet.addRow({ metric: 'Report Type', value: sanitizeSpreadsheetCell(report.reportType) });
  summarySheet.addRow({ metric: 'Generated At', value: sanitizeSpreadsheetCell(report.generatedAt) });
  for (const [k, v] of Object.entries(report.summaryMetrics)) {
    summarySheet.addRow({
      metric: sanitizeSpreadsheetCell(k),
      value: v === null || v === undefined ? '' : sanitizeSpreadsheetCell(v),
    });
  }
  summarySheet.getRow(1).font = { bold: true };

  const dataSheet = workbook.addWorksheet('Data');
  dataSheet.columns = report.columns.map((col) => ({
    header: sanitizeSpreadsheetCell(col),
    key: col,
    width: Math.max(16, Math.min(42, col.length + 6)),
  }));
  for (const row of report.rows) {
    const safeRow: Record<string, string | number | boolean> = {};
    for (const col of report.columns) {
      const val = row[col];
      safeRow[col] =
        typeof val === 'number' || typeof val === 'boolean'
          ? val
          : sanitizeSpreadsheetCell(val);
    }
    dataSheet.addRow(safeRow);
  }
  dataSheet.getRow(1).font = { bold: true };

  const arrayBuffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(arrayBuffer);
}

export async function serializeReportToPdfBuffer(
  report: StructuredReportPayload,
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ margin: 40, size: 'A4', layout: 'landscape' });
    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    doc.fontSize(16).fillColor('#0F172A').text(`KALI3977 — ${report.title}`);
    doc.moveDown(0.3);
    doc
      .fontSize(10)
      .fillColor('#475569')
      .text(`Competition: ${report.competitionName} (${report.eventCode}) | Type: ${report.reportType} | Generated: ${report.generatedAt}`);
    doc.moveDown(0.7);

    doc.fontSize(12).fillColor('#0F172A').text('Executive Summary');
    doc.moveDown(0.3);
    for (const [k, v] of Object.entries(report.summaryMetrics)) {
      doc.fontSize(9).fillColor('#1E293B').text(`• ${k}: ${v === null || v === undefined ? 'N/A' : String(v)}`);
    }
    doc.moveDown(0.8);

    doc.fontSize(12).fillColor('#0F172A').text(`Records (${report.rows.length})`);
    doc.moveDown(0.3);

    const maxCols = report.columns.slice(0, 7);
    doc.fontSize(8).fillColor('#0F172A').text(maxCols.join('  |  '));
    doc.moveTo(40, doc.y + 2).lineTo(790, doc.y + 2).strokeColor('#CBD5E1').stroke();
    doc.moveDown(0.35);

    const maxRows = report.rows.slice(0, 120);
    for (const row of maxRows) {
      const line = maxCols
        .map((c) => {
          const val = row[c] === null || row[c] === undefined ? '-' : String(row[c]);
          return val.slice(0, 26);
        })
        .join('  |  ');
      doc.fontSize(8).fillColor('#334155').text(line);
      if (doc.y > 530) {
        doc.addPage();
      }
    }

    if (report.rows.length > maxRows.length) {
      doc.moveDown(0.5);
      doc
        .fontSize(8)
        .fillColor('#64748B')
        .text(`Showing first ${maxRows.length} rows of ${report.rows.length}. Download CSV/XLSX/JSON for complete raw dataset.`);
    }

    doc.end();
  });
}
