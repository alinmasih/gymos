export type MemberStatus =
  | 'active'
  | 'trial'
  | 'expired'
  | 'inactive'
  | 'suspended';

export type MemberGender = 'male' | 'female' | 'other' | 'prefer_not_to_say';

export type ImportFieldKey =
  | 'fullName'
  | 'phone'
  | 'email'
  | 'dateOfBirth'
  | 'gender'
  | 'address'
  | 'joiningDate';

export type ColumnMapping = Partial<Record<ImportFieldKey, string>>;

export type ParsedImportCandidate = {
  fullName: string;
  phone: string;
  phoneNormalized: string;
  email: string | null;
  dateOfBirth: string | null;
  gender: MemberGender | null;
  address: string | null;
  joiningDate: string;
};

export type ImportPreviewRowStatus = 'valid' | 'invalid' | 'duplicate';

export type ImportPreviewRow = {
  rowNumber: number;
  status: ImportPreviewRowStatus;
  reasons: string[];
  duplicateReason?: string;
  raw: Record<string, string>;
  normalized?: ParsedImportCandidate;
};

export type ImportPreviewSummary = {
  filename: string;
  headers: string[];
  mapping: ColumnMapping;
  totalRows: number;
  validRows: number;
  invalidRows: number;
  duplicateRows: number;
  willImportRows: number;
  rows: ImportPreviewRow[];
};
