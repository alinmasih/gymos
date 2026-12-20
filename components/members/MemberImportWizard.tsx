'use client';

import { useState, useTransition } from 'react';
import Link from 'next/link';
import {
  AlertCircleIcon,
  ArrowLeftIcon,
  CheckCircle2Icon,
  DownloadIcon,
  FileSpreadsheetIcon,
  Loader2Icon,
  RefreshCwIcon,
  UploadIcon,
} from 'lucide-react';
import type { MemberImportJobRow } from '@/models/database';
import type {
  ColumnMapping,
  ImportFieldKey,
  ImportPreviewSummary,
} from '@/models/member';
import { Badge } from '@/components/shared/ui/badge';
import { Button } from '@/components/shared/ui/button';
import { Checkbox } from '@/components/shared/ui/checkbox';
import { Input } from '@/components/shared/ui/input';
import { Alert, AlertDescription } from '@/components/shared/ui/alert';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/shared/ui/card';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/shared/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/shared/ui/table';

interface MemberImportWizardProps {
  initialJobs: MemberImportJobRow[];
}

const GYM_FIELDS: Array<{ key: ImportFieldKey; label: string; required?: boolean }> = [
  { key: 'fullName', label: 'Full name', required: true },
  { key: 'phone', label: 'Phone number', required: true },
  { key: 'email', label: 'Email' },
  { key: 'dateOfBirth', label: 'Date of birth' },
  { key: 'gender', label: 'Gender' },
  { key: 'address', label: 'Address' },
  { key: 'joiningDate', label: 'Joining date' },
];

const UNMAPPED_VALUE = '__unmapped__';

/**
 * Step-by-step Excel/CSV member import wizard with column mapping, duplicate review, and error downloads.
 */
export function MemberImportWizard({ initialJobs }: MemberImportWizardProps) {
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<ImportPreviewSummary | null>(null);
  const [mapping, setMapping] = useState<ColumnMapping>({});
  const [approvedDuplicateRows, setApprovedDuplicateRows] = useState<number[]>([]);
  const [completedJob, setCompletedJob] = useState<MemberImportJobRow | null>(null);
  const [jobs, setJobs] = useState<MemberImportJobRow[]>(initialJobs);
  const [idempotencyKey, setIdempotencyKey] = useState<string>('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  async function runPreview({
    file,
    customMapping,
  }: {
    file: File;
    customMapping?: ColumnMapping;
  }) {
    setErrorMessage(null);
    setCompletedJob(null);

    const formData = new FormData();
    formData.append('file', file);
    if (customMapping) {
      formData.append('mapping', JSON.stringify(customMapping));
    }

    const response = await fetch('/api/members/import/preview', {
      method: 'POST',
      body: formData,
    });

    const data = (await response.json()) as {
      preview?: ImportPreviewSummary;
      error?: string;
    };

    if (!response.ok || !data.preview) {
      setErrorMessage(data.error ?? 'Unable to preview uploaded file.');
      return;
    }

    setPreview(data.preview);
    setMapping(data.preview.mapping);
    setApprovedDuplicateRows([]);
    setIdempotencyKey(crypto.randomUUID());
  }

  function handleFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0] ?? null;
    setSelectedFile(file);
    setPreview(null);
    setCompletedJob(null);
    setErrorMessage(null);

    if (!file) {
      return;
    }

    startTransition(async () => {
      await runPreview({ file });
    });
  }

  function handleReapplyMapping() {
    if (!selectedFile) {
      return;
    }

    startTransition(async () => {
      await runPreview({ file: selectedFile, customMapping: mapping });
    });
  }

  function toggleDuplicateRow(rowNumber: number, checked: boolean) {
    setApprovedDuplicateRows((prev) => {
      if (checked) {
        return prev.includes(rowNumber) ? prev : [...prev, rowNumber];
      }
      return prev.filter((num) => num !== rowNumber);
    });
  }

  function handleConfirmImport() {
    if (!selectedFile || !preview) {
      return;
    }

    setErrorMessage(null);

    startTransition(async () => {
      const formData = new FormData();
      formData.append('file', selectedFile);
      formData.append('mapping', JSON.stringify(mapping));
      formData.append('idempotencyKey', idempotencyKey || crypto.randomUUID());
      formData.append(
        'importDuplicateRowNumbers',
        JSON.stringify(approvedDuplicateRows),
      );

      const response = await fetch('/api/members/import', {
        method: 'POST',
        body: formData,
      });

      const data = (await response.json()) as {
        job?: MemberImportJobRow;
        error?: string;
      };

      if (!response.ok || !data.job) {
        setErrorMessage(data.error ?? 'Import failed.');
        return;
      }

      setCompletedJob(data.job);
      setPreview(null);
      setJobs((prev) => [
        data.job!,
        ...prev.filter((existing) => existing.id !== data.job!.id),
      ]);
    });
  }

  const willImportCount = preview
    ? preview.validRows + approvedDuplicateRows.length
    : 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button variant="outline" size="sm" asChild>
          <Link href="/members">
            <ArrowLeftIcon className="w-4 h-4 mr-1.5" />
            Back to Members
          </Link>
        </Button>

        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" asChild>
            <a
              href="/api/members/import/template?format=csv"
              download="gymos-members-template.csv"
            >
              <DownloadIcon className="w-4 h-4 mr-1.5" />
              CSV Template
            </a>
          </Button>
          <Button variant="outline" size="sm" asChild>
            <a
              href="/api/members/import/template?format=xlsx"
              download="gymos-members-template.xlsx"
            >
              <FileSpreadsheetIcon className="w-4 h-4 mr-1.5" />
              Excel Template
            </a>
          </Button>
        </div>
      </div>

      {errorMessage ? (
        <Alert variant="destructive">
          <AlertCircleIcon className="h-4 w-4" />
          <AlertDescription>{errorMessage}</AlertDescription>
        </Alert>
      ) : null}

      {completedJob ? (
        <Card className="border-emerald-500/40">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-lg text-emerald-700 dark:text-emerald-300">
              <CheckCircle2Icon className="w-5 h-5" />
              Import Completed — {completedJob.original_filename}
            </CardTitle>
            <CardDescription>
              Importing members never creates paid memberships or payment records
              automatically.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-4 text-sm">
              <div className="p-3 rounded-lg border">
                <div className="text-gray-500 dark:text-gray-400">
                  Total rows
                </div>
                <div className="text-xl font-semibold">
                  {completedJob.total_rows}
                </div>
              </div>
              <div className="p-3 rounded-lg border">
                <div className="text-gray-500 dark:text-gray-400">Imported</div>
                <div className="text-xl font-semibold text-emerald-600 dark:text-emerald-400">
                  {completedJob.imported_rows}
                </div>
              </div>
              <div className="p-3 rounded-lg border">
                <div className="text-gray-500 dark:text-gray-400">
                  Skipped duplicates
                </div>
                <div className="text-xl font-semibold text-amber-600 dark:text-amber-400">
                  {completedJob.duplicate_rows}
                </div>
              </div>
              <div className="p-3 rounded-lg border">
                <div className="text-gray-500 dark:text-gray-400">Failed</div>
                <div className="text-xl font-semibold text-rose-600 dark:text-rose-400">
                  {completedJob.failed_rows}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <Button asChild>
                <Link href="/members">View Members</Link>
              </Button>
              {completedJob.failed_rows > 0 ? (
                <Button variant="outline" asChild>
                  <a
                    href={`/api/members/import/${completedJob.id}/errors`}
                    download={`errors-${completedJob.id}.csv`}
                  >
                    <DownloadIcon className="w-4 h-4 mr-1.5" />
                    Download Failed Rows CSV
                  </a>
                </Button>
              ) : null}
            </div>
          </CardContent>
        </Card>
      ) : null}

      <Card className="border-gray-200 dark:border-gray-800">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <UploadIcon className="w-5 h-5 text-primary-500" />
            Upload Excel or CSV File
          </CardTitle>
          <CardDescription>
            Supported formats: <code>.xlsx</code> and <code>.csv</code> (max 5
            MB, up to 5,000 rows).
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <Input
            type="file"
            accept=".csv,.xlsx"
            disabled={isPending}
            onChange={handleFileChange}
          />
          {isPending ? (
            <div className="flex items-center gap-2 text-sm text-gray-500">
              <Loader2Icon className="w-4 h-4 animate-spin" />
              Processing file...
            </div>
          ) : null}
        </CardContent>
      </Card>

      {preview ? (
        <>
          <Card className="border-gray-200 dark:border-gray-800">
            <CardHeader>
              <CardTitle>Column Mapping</CardTitle>
              <CardDescription>
                Verify how columns from <strong>{preview.filename}</strong> map
                to GymOS member fields.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {GYM_FIELDS.map((field) => (
                  <div key={field.key} className="space-y-1.5">
                    <label className="text-sm font-medium">
                      {field.label}
                      {field.required ? ' *' : ''}
                    </label>
                    <Select
                      value={mapping[field.key] ?? UNMAPPED_VALUE}
                      onValueChange={(val) => {
                        setMapping((prev) => ({
                          ...prev,
                          [field.key]:
                            val === UNMAPPED_VALUE ? undefined : val,
                        }));
                      }}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Not mapped" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value={UNMAPPED_VALUE}>
                          — Not mapped —
                        </SelectItem>
                        {preview.headers.map((header) => (
                          <SelectItem key={header} value={header}>
                            {header}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                ))}
              </div>

              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={isPending}
                onClick={handleReapplyMapping}
              >
                <RefreshCwIcon className="w-4 h-4 mr-1.5" />
                Apply Mapping &amp; Re-validate
              </Button>
            </CardContent>
          </Card>

          <Card className="border-gray-200 dark:border-gray-800">
            <CardHeader>
              <CardTitle>Import Preview &amp; Duplicate Review</CardTitle>
              <CardDescription>
                Review validation results and any possible gym-scoped duplicates
                before confirming.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-5">
              <div className="grid gap-3 sm:grid-cols-5 text-sm">
                <div className="p-3 rounded-lg border">
                  <div className="text-gray-500">Total rows</div>
                  <div className="text-xl font-semibold">{preview.totalRows}</div>
                </div>
                <div className="p-3 rounded-lg border">
                  <div className="text-gray-500">Valid rows</div>
                  <div className="text-xl font-semibold text-emerald-600 dark:text-emerald-400">
                    {preview.validRows}
                  </div>
                </div>
                <div className="p-3 rounded-lg border">
                  <div className="text-gray-500">Invalid rows</div>
                  <div className="text-xl font-semibold text-rose-600 dark:text-rose-400">
                    {preview.invalidRows}
                  </div>
                </div>
                <div className="p-3 rounded-lg border">
                  <div className="text-gray-500">Possible duplicates</div>
                  <div className="text-xl font-semibold text-amber-600 dark:text-amber-400">
                    {preview.duplicateRows}
                  </div>
                </div>
                <div className="p-3 rounded-lg border">
                  <div className="text-gray-500">Will import</div>
                  <div className="text-xl font-semibold text-primary-600 dark:text-primary-400">
                    {willImportCount}
                  </div>
                </div>
              </div>

              <div className="max-h-96 overflow-auto border rounded-lg">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Row</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Name</TableHead>
                      <TableHead>Phone</TableHead>
                      <TableHead>Email</TableHead>
                      <TableHead>Notes / Duplicate Review</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {preview.rows.slice(0, 100).map((row) => (
                      <TableRow key={row.rowNumber}>
                        <TableCell className="font-mono text-xs">
                          #{row.rowNumber}
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant={
                              row.status === 'invalid'
                                ? 'destructive'
                                : row.status === 'duplicate'
                                  ? 'secondary'
                                  : 'default'
                            }
                          >
                            {row.status}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          {row.normalized?.fullName ??
                            (mapping.fullName
                              ? row.raw[mapping.fullName]
                              : '—')}
                        </TableCell>
                        <TableCell>
                          {row.normalized?.phoneNormalized ??
                            (mapping.phone ? row.raw[mapping.phone] : '—')}
                        </TableCell>
                        <TableCell>
                          {row.normalized?.email ??
                            (mapping.email ? row.raw[mapping.email] : '—')}
                        </TableCell>
                        <TableCell className="text-xs">
                          {row.status === 'duplicate' ? (
                            <label className="flex items-center gap-2 cursor-pointer">
                              <Checkbox
                                checked={approvedDuplicateRows.includes(
                                  row.rowNumber,
                                )}
                                onCheckedChange={(checked) =>
                                  toggleDuplicateRow(
                                    row.rowNumber,
                                    checked === true,
                                  )
                                }
                              />
                              <span>
                                {row.duplicateReason} (check to import anyway)
                              </span>
                            </label>
                          ) : row.reasons.length > 0 ? (
                            <span className="text-rose-600 dark:text-rose-400">
                              {row.reasons.join('; ')}
                            </span>
                          ) : (
                            <span className="text-emerald-600 dark:text-emerald-400">
                              Ready to import
                            </span>
                          )}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>

              {preview.rows.length > 100 ? (
                <p className="text-xs text-gray-500">
                  Showing first 100 of {preview.rows.length} rows in preview.
                </p>
              ) : null}

              <Button
                type="button"
                disabled={isPending || preview.totalRows === 0}
                onClick={handleConfirmImport}
              >
                {isPending ? (
                  <>
                    <Loader2Icon className="mr-2 h-4 w-4 animate-spin" />
                    Importing members...
                  </>
                ) : (
                  `Confirm Import (${willImportCount} members)`
                )}
              </Button>
            </CardContent>
          </Card>
        </>
      ) : null}

      <Card className="border-gray-200 dark:border-gray-800">
        <CardHeader>
          <CardTitle>Import History</CardTitle>
          <CardDescription>
            Previous bulk member imports performed in this gym workspace.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {jobs.length === 0 ? (
            <p className="text-sm text-gray-500 dark:text-gray-400">
              No imports have been run yet.
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>File</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Total</TableHead>
                  <TableHead>Imported</TableHead>
                  <TableHead>Duplicates</TableHead>
                  <TableHead>Failed</TableHead>
                  <TableHead>Date</TableHead>
                  <TableHead className="text-right">Errors</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {jobs.map((job) => (
                  <TableRow key={job.id}>
                    <TableCell className="font-medium">
                      {job.original_filename}
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline">{job.status}</Badge>
                    </TableCell>
                    <TableCell>{job.total_rows}</TableCell>
                    <TableCell>{job.imported_rows}</TableCell>
                    <TableCell>{job.duplicate_rows}</TableCell>
                    <TableCell>{job.failed_rows}</TableCell>
                    <TableCell className="text-xs text-gray-500">
                      {new Date(job.created_at).toLocaleString()}
                    </TableCell>
                    <TableCell className="text-right">
                      {job.failed_rows > 0 ? (
                        <Button variant="ghost" size="sm" asChild>
                          <a
                            href={`/api/members/import/${job.id}/errors`}
                            download={`errors-${job.id}.csv`}
                          >
                            <DownloadIcon className="w-4 h-4 mr-1" />
                            CSV
                          </a>
                        </Button>
                      ) : (
                        '—'
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
