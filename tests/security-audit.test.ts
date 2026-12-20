import fs from 'fs';
import path from 'path';
import { describe, expect, it } from 'vitest';
import { sanitizeCsvCell, sanitizeCsvRow } from '@/lib/security/csv';

const ROOT_DIR = path.resolve(__dirname, '..');

const FORBIDDEN_CLIENT_SECRETS = [
  'SUPABASE_SERVICE_ROLE_KEY',
  'RAZORPAY_KEY_SECRET',
  'RAZORPAY_WEBHOOK_SECRET',
  'UPSTASH_REDIS_REST_TOKEN',
  'getServerEnv',
];

function walkFiles({ dir }: { dir: string }): string[] {
  if (!fs.existsSync(dir)) {
    return [];
  }

  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkFiles({ dir: fullPath }));
    } else if (/\.(ts|tsx|js|jsx)$/.test(entry.name)) {
      results.push(fullPath);
    }
  }
  return results;
}

describe('security audit and CSV hardening', () => {
  it('neutralizes formula-injection prefixes in exported CSV cells', () => {
    expect(sanitizeCsvCell({ value: '=CMD|"/C calc"!A0' })).toBe(
      "'=CMD|\"/C calc\"!A0",
    );
    expect(sanitizeCsvCell({ value: '+SUM(1,2)' })).toBe("'+SUM(1,2)");
    expect(sanitizeCsvCell({ value: '-1+1' })).toBe("'-1+1");
    expect(sanitizeCsvCell({ value: '@SUM(A1)' })).toBe("'@SUM(A1)");
    expect(sanitizeCsvCell({ value: 'Alice Johnson' })).toBe('Alice Johnson');
    expect(sanitizeCsvCell({ value: null })).toBe('');

    const sanitized = sanitizeCsvRow({
      row: {
        name: '=HYPERLINK("http://evil.test")',
        amount: 2500,
      },
    });
    expect(sanitized.name).toBe("'=HYPERLINK(\"http://evil.test\")");
    expect(sanitized.amount).toBe(2500);
  });

  it('never references server secrets inside client components or browser modules', () => {
    const candidateFiles = [
      ...walkFiles({ dir: path.join(ROOT_DIR, 'components') }),
      ...walkFiles({ dir: path.join(ROOT_DIR, 'app') }).filter((file) => {
        const content = fs.readFileSync(file, 'utf8');
        return content.startsWith("'use client'") || content.startsWith('"use client"');
      }),
    ];

    expect(candidateFiles.length).toBeGreaterThan(0);

    for (const file of candidateFiles) {
      const content = fs.readFileSync(file, 'utf8');
      for (const secretName of FORBIDDEN_CLIENT_SECRETS) {
        expect(content, `${path.relative(ROOT_DIR, file)} leaked ${secretName}`).not.toContain(
          secretName,
        );
      }
    }
  });

  it('protects every authenticated workspace route in Next.js middleware', () => {
    const middlewareContent = fs.readFileSync(
      path.join(ROOT_DIR, 'middleware.ts'),
      'utf8',
    );
    const requiredPrefixes = [
      '/dashboard',
      '/onboarding',
      '/settings',
      '/members',
      '/trials',
      '/memberships',
      '/plans',
      '/payments',
      '/receipts',
      '/reports',
      '/staff',
      '/integrations',
    ];

    for (const prefix of requiredPrefixes) {
      expect(middlewareContent).toContain(`'${prefix}'`);
    }
  });
});
