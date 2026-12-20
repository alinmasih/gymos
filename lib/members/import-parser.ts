import ExcelJS from 'exceljs';
import Papa from 'papaparse';
import { z } from 'zod';
import {
  normalizeEmail,
  normalizeGender,
  normalizePhone,
  parseFlexibleDate,
} from '@/lib/members/normalize';
import { sanitizeCsvRow } from '@/lib/security/csv';
import type {
  ColumnMapping,
  ImportFieldKey,
  ImportPreviewRow,
  ImportPreviewSummary,
} from '@/models/member';

export const MAX_IMPORT_FILE_BYTES = 5 * 1024 * 1024;
export const MAX_IMPORT_ROWS = 5000;

const COLUMN_ALIASES: Record<ImportFieldKey, readonly string[]> = {
  fullName: ['name', 'full name', 'fullname', 'member name', 'full_name'],
  phone: [
    'phone',
    'phone number',
    'mobile',
    'mobile number',
    'contact',
    'contact number',
    'phone_number',
  ],
  email: ['email', 'email id', 'email address', 'e-mail', 'email_id'],
  dateOfBirth: [
    'dob',
    'date of birth',
    'birthdate',
    'birth date',
    'date_of_birth',
  ],
  gender: ['gender', 'sex'],
  address: ['address', 'street address', 'location'],
  joiningDate: [
    'joining date',
    'join date',
    'joined',
    'registration date',
    'joining_date',
  ],
};

function normalizeHeader({ value }: { value: string }): string {
  return value.trim().toLowerCase().replace(/[_-]+/g, ' ').replace(/\s+/g, ' ');
}

/**
 * Automatically maps uploaded spreadsheet headers to GymOS member fields.
 */
export function autoMapColumns({
  headers,
}: {
  headers: string[];
}): ColumnMapping {
  const mapping: ColumnMapping = {};
  const usedHeaders = new Set<string>();

  for (const fieldKey of Object.keys(COLUMN_ALIASES) as ImportFieldKey[]) {
    const aliases = COLUMN_ALIASES[fieldKey];
    const matched = headers.find((header) => {
      if (usedHeaders.has(header)) {
        return false;
      }
      const normalized = normalizeHeader({ value: header });
      return aliases.includes(normalized);
    });

    if (matched) {
      mapping[fieldKey] = matched;
      usedHeaders.add(matched);
    }
  }

  return mapping;
}

function extractExcelCellValue({
  cellValue,
}: {
  cellValue: ExcelJS.CellValue;
}): string | Date | number {
  if (cellValue === null || cellValue === undefined) {
    return '';
  }

  if (
    typeof cellValue === 'string' ||
    typeof cellValue === 'number' ||
    cellValue instanceof Date
  ) {
    return cellValue;
  }

  if (typeof cellValue === 'boolean') {
    return cellValue ? 'true' : 'false';
  }

  if (typeof cellValue === 'object') {
    if ('text' in cellValue && typeof cellValue.text === 'string') {
      return cellValue.text;
    }
    if ('result' in cellValue && cellValue.result !== undefined) {
      return extractExcelCellValue({
        cellValue: cellValue.result as ExcelJS.CellValue,
      });
    }
    if ('richText' in cellValue && Array.isArray(cellValue.richText)) {
      return cellValue.richText.map((part) => part.text).join('');
    }
  }

  return String(cellValue);
}

export type SpreadsheetParseResult = {
  headers: string[];
  rows: Array<{
    rowNumber: number;
    values: Record<string, string | Date | number>;
  }>;
};

/**
 * Parses an uploaded .csv or .xlsx buffer into normalized header names and indexed rows.
 */
export async function parseSpreadsheetBuffer({
  buffer,
  filename,
}: {
  buffer: ArrayBuffer;
  filename: string;
}): Promise<SpreadsheetParseResult> {
  if (buffer.byteLength === 0) {
    throw new Error('The uploaded file is empty.');
  }

  if (buffer.byteLength > MAX_IMPORT_FILE_BYTES) {
    throw new Error('File size exceeds the 5 MB limit.');
  }

  const lowerName = filename.toLowerCase();

  if (lowerName.endsWith('.csv')) {
    const text = new TextDecoder('utf-8').decode(buffer);
    const parsed = Papa.parse<string[]>(text, {
      header: false,
      skipEmptyLines: false,
    });

    if (parsed.errors.length > 0 && parsed.data.length === 0) {
      throw new Error(parsed.errors[0]?.message ?? 'Unable to parse CSV file.');
    }

    const matrix = parsed.data;
    if (matrix.length === 0) {
      throw new Error('The CSV file contains no header row.');
    }

    const headers = (matrix[0] ?? [])
      .map((cell) => String(cell ?? '').trim())
      .filter((header) => header.length > 0);

    if (headers.length === 0) {
      throw new Error('No column headers were found in row 1.');
    }

    const rows: SpreadsheetParseResult['rows'] = [];
    for (let index = 1; index < matrix.length; index++) {
      const rawRow = matrix[index] ?? [];
      const values: Record<string, string | Date | number> = {};
      headers.forEach((header, colIdx) => {
        values[header] = String(rawRow[colIdx] ?? '').trim();
      });
      rows.push({ rowNumber: index + 1, values });
    }

    if (rows.length > MAX_IMPORT_ROWS) {
      throw new Error(`Maximum ${MAX_IMPORT_ROWS} rows per import exceeded.`);
    }

    return { headers, rows };
  }

  if (lowerName.endsWith('.xlsx')) {
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(buffer);
    const worksheet = workbook.worksheets[0];

    if (!worksheet) {
      throw new Error('The Excel workbook has no worksheets.');
    }

    const headerRow = worksheet.getRow(1);
    const headerColumns: Array<{ colNumber: number; name: string }> = [];
    headerRow.eachCell({ includeEmpty: false }, (cell, colNumber) => {
      const name = String(
        extractExcelCellValue({ cellValue: cell.value }),
      ).trim();
      if (name) {
        headerColumns.push({ colNumber, name });
      }
    });

    if (headerColumns.length === 0) {
      throw new Error('No column headers were found in row 1.');
    }

    const headers = headerColumns.map((col) => col.name);
    const rows: SpreadsheetParseResult['rows'] = [];

    for (let rowIndex = 2; rowIndex <= worksheet.rowCount; rowIndex++) {
      const sheetRow = worksheet.getRow(rowIndex);
      const values: Record<string, string | Date | number> = {};
      for (const col of headerColumns) {
        const cellVal = sheetRow.getCell(col.colNumber).value;
        values[col.name] = extractExcelCellValue({ cellValue: cellVal });
      }
      rows.push({ rowNumber: rowIndex, values });
    }

    if (rows.length > MAX_IMPORT_ROWS) {
      throw new Error(`Maximum ${MAX_IMPORT_ROWS} rows per import exceeded.`);
    }

    return { headers, rows };
  }

  throw new Error('Unsupported file format. Please upload a .xlsx or .csv file.');
}

function toDisplayString({
  value,
}: {
  value: string | Date | number | undefined;
}): string {
  if (value === undefined || value === null) {
    return '';
  }

  if (value instanceof Date) {
    return value.toISOString().slice(0, 10);
  }

  return String(value).trim();
}

/**
 * Validates mapped spreadsheet rows and identifies gym-scoped and intra-file duplicates.
 */
export function evaluateImportRows({
  filename,
  headers,
  parsedRows,
  mapping,
  existingMembers,
}: {
  filename: string;
  headers: string[];
  parsedRows: SpreadsheetParseResult['rows'];
  mapping: ColumnMapping;
  existingMembers: Array<{ phone_normalized: string | null; email: string | null }>;
}): ImportPreviewSummary {
  const existingPhones = new Set<string>();
  const existingEmails = new Set<string>();

  for (const member of existingMembers) {
    if (member.phone_normalized) {
      existingPhones.add(member.phone_normalized);
    }
    if (member.email) {
      existingEmails.add(member.email.trim().toLowerCase());
    }
  }

  const seenPhones = new Set<string>();
  const seenEmails = new Set<string>();
  const emailSchema = z.string().email();
  const previewRows: ImportPreviewRow[] = [];

  for (const row of parsedRows) {
    const rawDisplay: Record<string, string> = {};
    let hasAnyValue = false;

    for (const header of headers) {
      const display = toDisplayString({ value: row.values[header] });
      rawDisplay[header] = display;
      if (display.length > 0) {
        hasAnyValue = true;
      }
    }

    // Skip completely empty rows
    if (!hasAnyValue) {
      continue;
    }

    const rawName = mapping.fullName
      ? toDisplayString({ value: row.values[mapping.fullName] })
      : '';
    const rawPhone = mapping.phone
      ? toDisplayString({ value: row.values[mapping.phone] })
      : '';
    const rawEmail = mapping.email
      ? toDisplayString({ value: row.values[mapping.email] })
      : '';
    const rawDob = mapping.dateOfBirth ? row.values[mapping.dateOfBirth] : '';
    const rawGender = mapping.gender
      ? toDisplayString({ value: row.values[mapping.gender] })
      : '';
    const rawAddress = mapping.address
      ? toDisplayString({ value: row.values[mapping.address] })
      : '';
    const rawJoining = mapping.joiningDate
      ? row.values[mapping.joiningDate]
      : '';

    const reasons: string[] = [];

    if (!rawName || rawName.length < 2) {
      reasons.push('Missing or invalid full name');
    }

    const phoneNormalized = normalizePhone({ phone: rawPhone });
    if (!phoneNormalized) {
      reasons.push('Invalid or missing phone number');
    }

    const emailNormalized = normalizeEmail({ email: rawEmail });
    if (emailNormalized && !emailSchema.safeParse(emailNormalized).success) {
      reasons.push('Invalid email address');
    }

    const parsedDob = parseFlexibleDate({ raw: rawDob });
    if (parsedDob === 'INVALID') {
      reasons.push('Invalid date of birth');
    }

    const parsedGender = normalizeGender({ raw: rawGender });
    if (parsedGender === 'INVALID') {
      reasons.push('Invalid gender value');
    }

    const parsedJoining = parseFlexibleDate({ raw: rawJoining });
    if (parsedJoining === 'INVALID') {
      reasons.push('Invalid joining date');
    }

    if (reasons.length > 0) {
      previewRows.push({
        rowNumber: row.rowNumber,
        status: 'invalid',
        reasons,
        raw: rawDisplay,
      });
      continue;
    }

    let duplicateReason: string | undefined;

    if (phoneNormalized && existingPhones.has(phoneNormalized)) {
      duplicateReason = 'Phone number already exists in this gym';
    } else if (emailNormalized && existingEmails.has(emailNormalized)) {
      duplicateReason = 'Email address already exists in this gym';
    } else if (phoneNormalized && seenPhones.has(phoneNormalized)) {
      duplicateReason = 'Duplicate phone number within uploaded file';
    } else if (emailNormalized && seenEmails.has(emailNormalized)) {
      duplicateReason = 'Duplicate email address within uploaded file';
    }

    if (phoneNormalized) {
      seenPhones.add(phoneNormalized);
    }
    if (emailNormalized) {
      seenEmails.add(emailNormalized);
    }

    const normalized = {
      fullName: rawName,
      phone: rawPhone,
      phoneNormalized: phoneNormalized as string,
      email: emailNormalized,
      dateOfBirth: parsedDob === 'INVALID' ? null : parsedDob,
      gender: parsedGender === 'INVALID' ? null : parsedGender,
      address: rawAddress || null,
      joiningDate:
        parsedJoining && parsedJoining !== 'INVALID'
          ? parsedJoining
          : new Date().toISOString().slice(0, 10),
    };

    if (duplicateReason) {
      previewRows.push({
        rowNumber: row.rowNumber,
        status: 'duplicate',
        reasons: [duplicateReason],
        duplicateReason,
        raw: rawDisplay,
        normalized,
      });
      continue;
    }

    previewRows.push({
      rowNumber: row.rowNumber,
      status: 'valid',
      reasons: [],
      raw: rawDisplay,
      normalized,
    });
  }

  const validRows = previewRows.filter((r) => r.status === 'valid').length;
  const invalidRows = previewRows.filter((r) => r.status === 'invalid').length;
  const duplicateRows = previewRows.filter(
    (r) => r.status === 'duplicate',
  ).length;

  return {
    filename,
    headers,
    mapping,
    totalRows: previewRows.length,
    validRows,
    invalidRows,
    duplicateRows,
    willImportRows: validRows,
    rows: previewRows,
  };
}

const TEMPLATE_HEADERS = [
  'Name',
  'Mobile',
  'Email ID',
  'DOB',
  'Sex',
  'Address',
  'Joining Date',
];

const TEMPLATE_SAMPLE_ROW = [
  'Rohan Sharma',
  '+919876543210',
  'rohan@example.com',
  '1996-08-15',
  'Male',
  'Indiranagar, Bengaluru',
  '2026-01-10',
];

/**
 * Generates a downloadable CSV import template.
 */
export function buildCsvTemplate(): string {
  return Papa.unparse([TEMPLATE_HEADERS, TEMPLATE_SAMPLE_ROW]);
}

/**
 * Generates a downloadable XLSX import template buffer.
 */
export async function buildXlsxTemplateBuffer(): Promise<ArrayBuffer> {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet('Members');
  sheet.addRow(TEMPLATE_HEADERS);
  sheet.addRow(TEMPLATE_SAMPLE_ROW);
  sheet.getRow(1).font = { bold: true };
  const buffer = await workbook.xlsx.writeBuffer();
  return buffer as ArrayBuffer;
}

/**
 * Generates a CSV containing failed import rows and their failure reasons.
 */
export function buildImportErrorsCsv({
  errors,
}: {
  errors: Array<{
    row_number: number;
    error_reason: string;
    original_data: unknown;
  }>;
}): string {
  const rows = errors.map((err) => {
    const rawObj =
      err.original_data &&
      typeof err.original_data === 'object' &&
      !Array.isArray(err.original_data)
        ? (err.original_data as Record<string, unknown>)
        : {};

    return sanitizeCsvRow({
      row: {
        row_number: err.row_number,
        error_reason: err.error_reason,
        ...rawObj,
      },
    });
  });

  return Papa.unparse(rows);
}
