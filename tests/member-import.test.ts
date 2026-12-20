import { describe, expect, it } from 'vitest';
import {
  autoMapColumns,
  buildCsvTemplate,
  buildImportErrorsCsv,
  buildXlsxTemplateBuffer,
  evaluateImportRows,
  parseSpreadsheetBuffer,
} from '@/lib/members/import-parser';

describe('member import parser and validator', () => {
  it('auto-maps common spreadsheet column aliases', () => {
    const mapping = autoMapColumns({
      headers: ['Name', 'Mobile', 'Email ID', 'DOB', 'Sex', 'Address', 'Joining Date'],
    });

    expect(mapping).toEqual({
      fullName: 'Name',
      phone: 'Mobile',
      email: 'Email ID',
      dateOfBirth: 'DOB',
      gender: 'Sex',
      address: 'Address',
      joiningDate: 'Joining Date',
    });
  });

  it('parses CSV buffers, skips empty rows, validates invalid rows, and flags duplicates', async () => {
    const csv = [
      'Name,Mobile,Email ID,DOB,Sex,Address,Joining Date',
      'Aarav Sharma,9876543210,aarav@example.com,1995-03-10,Male,Bengaluru,2026-01-01',
      ',,,,,,',
      'B,123,bad-email,31/02/2000,Alien,,',
      'Duplicate Phone,98765 43210,other@example.com,,,Delhi,',
      'Existing Email,9876500001,existing@gym.in,,,Mumbai,',
    ].join('\n');

    const buffer = new TextEncoder().encode(csv).buffer;
    const parsed = await parseSpreadsheetBuffer({
      buffer,
      filename: 'members.csv',
    });
    const mapping = autoMapColumns({ headers: parsed.headers });

    const preview = evaluateImportRows({
      filename: 'members.csv',
      headers: parsed.headers,
      parsedRows: parsed.rows,
      mapping,
      existingMembers: [
        { phone_normalized: '+919999999999', email: 'existing@gym.in' },
      ],
    });

    expect(preview.totalRows).toBe(4);
    expect(preview.validRows).toBe(1);
    expect(preview.invalidRows).toBe(1);
    expect(preview.duplicateRows).toBe(2);

    const invalidRow = preview.rows.find((r) => r.status === 'invalid');
    expect(invalidRow?.reasons.length).toBeGreaterThanOrEqual(4);
  });

  it('parses generated XLSX and CSV templates cleanly', async () => {
    const csv = buildCsvTemplate();
    expect(csv).toContain('Rohan Sharma');

    const xlsxBuf = await buildXlsxTemplateBuffer();
    const parsed = await parseSpreadsheetBuffer({
      buffer: xlsxBuf,
      filename: 'template.xlsx',
    });

    expect(parsed.headers).toContain('Name');
    expect(parsed.rows).toHaveLength(1);

    const errCsv = buildImportErrorsCsv({
      errors: [
        {
          row_number: 3,
          error_reason: 'Invalid phone number',
          original_data: { Name: 'Bad Row', Mobile: '12' },
        },
      ],
    });
    expect(errCsv).toContain('Invalid phone number');
  });
});
