'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ArrowUpDownIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  SearchIcon,
  UploadIcon,
  UsersIcon,
} from 'lucide-react';
import type { MemberRow } from '@/models/database';
import { AddMemberDialog } from '@/components/members/AddMemberDialog';
import { MemberStatusBadge } from '@/components/members/MemberStatusBadge';
import { Button } from '@/components/shared/ui/button';
import { Input } from '@/components/shared/ui/input';
import { Card, CardContent } from '@/components/shared/ui/card';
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

interface MembersDirectoryClientProps {
  initialMembers: MemberRow[];
  initialTotal: number;
  canCreate: boolean;
}

type SortField = 'created_at' | 'joining_date' | 'full_name' | 'status';

/**
 * Searchable, filterable, sortable, and paginated directory of members for the active gym.
 */
export function MembersDirectoryClient({
  initialMembers,
  initialTotal,
  canCreate,
}: MembersDirectoryClientProps) {
  const [members, setMembers] = useState<MemberRow[]>(initialMembers);
  const [total, setTotal] = useState<number>(initialTotal);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [sortBy, setSortBy] = useState<SortField>('created_at');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');
  const [page, setPage] = useState(1);
  const [isLoading, setIsLoading] = useState(false);

  const pageSize = 20;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  const fetchMembers = useCallback(
    async ({ targetPage }: { targetPage: number }) => {
      setIsLoading(true);
      try {
        const params = new URLSearchParams({
          page: String(targetPage),
          pageSize: String(pageSize),
          sortBy,
          sortOrder,
        });

        if (search.trim()) {
          params.set('search', search.trim());
        }
        if (statusFilter !== 'all') {
          params.set('status', statusFilter);
        }
        if (dateFrom) {
          params.set('dateFrom', dateFrom);
        }
        if (dateTo) {
          params.set('dateTo', dateTo);
        }

        const response = await fetch(`/api/members?${params.toString()}`);
        if (!response.ok) {
          return;
        }

        const data = (await response.json()) as {
          members: MemberRow[];
          pagination: { total: number };
        };
        setMembers(data.members);
        setTotal(data.pagination.total);
      } finally {
        setIsLoading(false);
      }
    },
    [dateFrom, dateTo, search, sortBy, sortOrder, statusFilter],
  );

  useEffect(() => {
    const timer = setTimeout(() => {
      void fetchMembers({ targetPage: page });
    }, 200);
    return () => clearTimeout(timer);
  }, [fetchMembers, page]);

  function toggleSort(field: SortField) {
    if (sortBy === field) {
      setSortOrder((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(field);
      setSortOrder('asc');
    }
    setPage(1);
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="text-sm text-gray-600 dark:text-gray-400">
          {total} {total === 1 ? 'member' : 'members'} in this gym
        </div>

        {canCreate ? (
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" asChild>
              <Link href="/members/import">
                <UploadIcon className="w-4 h-4 mr-1.5" />
                Import Members
              </Link>
            </Button>
            <AddMemberDialog
              onCreated={() => {
                setPage(1);
                void fetchMembers({ targetPage: 1 });
              }}
            />
          </div>
        ) : null}
      </div>

      <Card className="border-slate-200 dark:border-slate-800 overflow-hidden">
        <CardContent className="pt-6 space-y-4">
          <div className="grid gap-3 grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 min-w-0">
            <div className="relative sm:col-span-2 min-w-0">
              <SearchIcon className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
              <Input
                value={search}
                onChange={(event) => {
                  setSearch(event.target.value);
                  setPage(1);
                }}
                placeholder="Search by name, phone, email, or code..."
                className="pl-9"
              />
            </div>

            <div className="min-w-0">
              <Select
                value={statusFilter}
                onValueChange={(value) => {
                  setStatusFilter(value);
                  setPage(1);
                }}
              >
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="Filter status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All statuses</SelectItem>
                  <SelectItem value="active">Active</SelectItem>
                  <SelectItem value="trial">Trial</SelectItem>
                  <SelectItem value="expired">Expired</SelectItem>
                  <SelectItem value="inactive">Inactive</SelectItem>
                  <SelectItem value="suspended">Suspended</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 min-w-0">
              <Input
                type="date"
                aria-label="Joined from"
                value={dateFrom}
                onChange={(event) => {
                  setDateFrom(event.target.value);
                  setPage(1);
                }}
              />
              <Input
                type="date"
                aria-label="Joined to"
                value={dateTo}
                onChange={(event) => {
                  setDateTo(event.target.value);
                  setPage(1);
                }}
              />
            </div>
          </div>

          {members.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-center text-gray-500 dark:text-gray-400">
              <UsersIcon className="w-10 h-10 mb-3 opacity-50" />
              <p className="font-medium text-gray-900 dark:text-gray-100">
                No members found
              </p>
              <p className="text-sm mt-1">
                {search || statusFilter !== 'all' || dateFrom || dateTo
                  ? 'Try adjusting your search or filter criteria.'
                  : 'Add your first gym member or bulk-import from Excel/CSV.'}
              </p>
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Code</TableHead>
                  <TableHead>
                    <button
                      type="button"
                      onClick={() => toggleSort('full_name')}
                      className="inline-flex items-center gap-1 hover:text-foreground"
                    >
                      Name
                      <ArrowUpDownIcon className="w-3.5 h-3.5" />
                    </button>
                  </TableHead>
                  <TableHead>Phone</TableHead>
                  <TableHead>Email</TableHead>
                  <TableHead>
                    <button
                      type="button"
                      onClick={() => toggleSort('joining_date')}
                      className="inline-flex items-center gap-1 hover:text-foreground"
                    >
                      Joined
                      <ArrowUpDownIcon className="w-3.5 h-3.5" />
                    </button>
                  </TableHead>
                  <TableHead>
                    <button
                      type="button"
                      onClick={() => toggleSort('status')}
                      className="inline-flex items-center gap-1 hover:text-foreground"
                    >
                      Status
                      <ArrowUpDownIcon className="w-3.5 h-3.5" />
                    </button>
                  </TableHead>
                  <TableHead className="text-right">Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {members.map((member) => (
                  <TableRow key={member.id}>
                    <TableCell className="font-mono text-xs">
                      {member.member_code}
                    </TableCell>
                    <TableCell className="font-medium">
                      <Link
                        href={`/members/${member.id}`}
                        className="hover:underline text-primary-600 dark:text-primary-400"
                      >
                        {member.full_name}
                      </Link>
                    </TableCell>
                    <TableCell>{member.phone}</TableCell>
                    <TableCell className="text-gray-600 dark:text-gray-400">
                      {member.email ?? '—'}
                    </TableCell>
                    <TableCell>{member.joining_date}</TableCell>
                    <TableCell>
                      <MemberStatusBadge status={member.status} />
                    </TableCell>
                    <TableCell className="text-right">
                      <Button variant="ghost" size="sm" asChild>
                        <Link href={`/members/${member.id}`}>View</Link>
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}

          <div className="flex items-center justify-between pt-2 border-t border-gray-100 dark:border-gray-800 text-sm">
            <span className="text-gray-500 dark:text-gray-400">
              Page {page} of {totalPages}
              {isLoading ? ' · Updating...' : ''}
            </span>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={page <= 1 || isLoading}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                <ChevronLeftIcon className="w-4 h-4 mr-1" />
                Previous
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={page >= totalPages || isLoading}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              >
                Next
                <ChevronRightIcon className="w-4 h-4 ml-1" />
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
