'use client';

import { useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ArrowDownLeftIcon,
  ArrowUpRightIcon,
  ClockIcon,
  DownloadIcon,
  FileBarChart2Icon,
  PlusIcon,
  SearchIcon,
  SparklesIcon,
  UploadIcon,
} from 'lucide-react';
import type { AuditLogRow } from '@/models/database';
import type { GymAnalyticsSnapshot } from '@/lib/analytics/metrics';
import { Badge } from '@/components/shared/ui/badge';
import { Button } from '@/components/shared/ui/button';
import { Card } from '@/components/shared/ui/card';
import { Input } from '@/components/shared/ui/input';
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

type DashboardData = {
  windows: GymAnalyticsSnapshot['windows'];
  memberMetrics: GymAnalyticsSnapshot['memberMetrics'];
  revenueMetrics: GymAnalyticsSnapshot['revenueMetrics'] | null;
  membershipMetrics: GymAnalyticsSnapshot['membershipMetrics'];
  trialMetrics: GymAnalyticsSnapshot['trialMetrics'];
  recentActivity: AuditLogRow[];
};

interface DashboardClientProps {
  initialData: DashboardData;
  currency: string;
  timezone: string;
}

type RevenueRangePreset = 'today' | 'week' | 'month' | 'custom';
type ChartViewMode = 'bar' | 'line';
type TableTabMode = 'activity' | 'renewals';

const SEGMENT_COLORS = ['#D5FF24', '#DFFF83', '#94A3B8', '#475569'];

/**
 * Interactive GymOS operational dashboard matching the dark-first ui.jsonc bento architecture.
 */
export function DashboardClient({
  initialData,
  currency,
  timezone,
}: DashboardClientProps) {
  const router = useRouter();
  const [data, setData] = useState<DashboardData>(initialData);
  const [rangePreset, setRangePreset] = useState<RevenueRangePreset>('month');
  const [chartView, setChartView] = useState<ChartViewMode>('bar');
  const [tableTab, setTableTab] = useState<TableTabMode>('activity');
  const [tableSearch, setTableSearch] = useState('');
  const [customFrom, setCustomFrom] = useState(initialData.windows.monthStart);
  const [customTo, setCustomTo] = useState(initialData.windows.today);
  const [isPending, startTransition] = useTransition();

  function refreshRange(nextFrom: string, nextTo: string) {
    startTransition(async () => {
      const params = new URLSearchParams({
        dateFrom: nextFrom,
        dateTo: nextTo,
      });
      const res = await fetch(`/api/dashboard?${params.toString()}`);
      if (!res.ok) {
        return;
      }
      const nextData = (await res.json()) as DashboardData;
      setData(nextData);
    });
  }

  function handlePresetChange(preset: RevenueRangePreset) {
    setRangePreset(preset);
    if (preset === 'today') {
      refreshRange(data.windows.today, data.windows.today);
    } else if (preset === 'week') {
      refreshRange(data.windows.weekStart, data.windows.today);
    } else if (preset === 'month') {
      refreshRange(data.windows.monthStart, data.windows.today);
    }
  }

  const displayedRevenue = data.revenueMetrics
    ? rangePreset === 'today'
      ? data.revenueMetrics.todayRevenue
      : rangePreset === 'week'
        ? data.revenueMetrics.weekRevenue
        : rangePreset === 'month'
          ? data.revenueMetrics.monthRevenue
          : data.revenueMetrics.rangeRevenue
    : 0;

  // Build segmented distribution bar from plan popularity or member lifecycle statuses
  const totalPlansAssigned = data.membershipMetrics.planPopularity.reduce(
    (sum, item) => sum + item.count,
    0,
  );
  const distributionSegments =
    totalPlansAssigned > 0
      ? data.membershipMetrics.planPopularity.slice(0, 4).map((p, idx) => ({
          label: p.planName,
          percentage: Math.round((p.count / totalPlansAssigned) * 100),
          color: SEGMENT_COLORS[idx % SEGMENT_COLORS.length],
        }))
      : [
          {
            label: 'Active',
            percentage:
              data.memberMetrics.total > 0
                ? Math.round(
                    (data.memberMetrics.active / data.memberMetrics.total) *
                      100,
                  )
                : 0,
            color: SEGMENT_COLORS[0],
          },
          {
            label: 'Trials',
            percentage:
              data.memberMetrics.total > 0
                ? Math.round(
                    (data.memberMetrics.trial / data.memberMetrics.total) * 100,
                  )
                : 0,
            color: SEGMENT_COLORS[1],
          },
          {
            label: 'Expired',
            percentage:
              data.memberMetrics.total > 0
                ? Math.round(
                    (data.memberMetrics.expired / data.memberMetrics.total) *
                      100,
                  )
                : 0,
            color: SEGMENT_COLORS[2],
          },
          {
            label: 'Inactive',
            percentage:
              data.memberMetrics.total > 0
                ? Math.round(
                    (data.memberMetrics.inactive / data.memberMetrics.total) *
                      100,
                  )
                : 0,
            color: SEGMENT_COLORS[3],
          },
        ];

  const series = data.revenueMetrics?.dailySeries ?? [];
  const peakIndex = series.reduce(
    (bestIdx, item, idx, arr) =>
      item.collected >= (arr[bestIdx]?.collected ?? 0) ? idx : bestIdx,
    0,
  );

  const searchLower = tableSearch.trim().toLowerCase();
  const filteredActivity = data.recentActivity.filter((item) =>
    searchLower
      ? item.action.toLowerCase().includes(searchLower) ||
        item.entity_type.toLowerCase().includes(searchLower)
      : true,
  );
  const filteredRenewals = data.membershipMetrics.upcomingRenewals.filter((r) =>
    searchLower
      ? r.memberName.toLowerCase().includes(searchLower) ||
        r.planName.toLowerCase().includes(searchLower)
      : true,
  );

  return (
    <div className="space-y-3">
      {/* Top Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" asChild>
            <Link href="/members">
              <PlusIcon className="w-3.5 h-3.5 mr-1.5" />
              Add Member
            </Link>
          </Button>
          <Button size="sm" variant="outline" asChild>
            <Link href="/reports">
              <FileBarChart2Icon className="w-3.5 h-3.5 mr-1.5" />
              Generate Report
            </Link>
          </Button>
          <Button size="sm" variant="outline" asChild>
            <a href="/api/reports/export?type=members" download="gymos-members.csv">
              <DownloadIcon className="w-3.5 h-3.5 mr-1.5" />
              Export
            </a>
          </Button>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (tableSearch.trim()) {
              router.push(`/members?search=${encodeURIComponent(tableSearch.trim())}`);
            }
          }}
          className="relative w-full sm:w-60"
        >
          <SearchIcon className="w-3.5 h-3.5 text-[#71717A] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <Input
            value={tableSearch}
            onChange={(e) => setTableSearch(e.target.value)}
            placeholder="Search anything..."
            className="pl-8"
          />
        </form>
      </div>

      {/* Top Three Metric Cards */}
      <div className="grid gap-3 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3">
        <Card className="overflow-hidden flex flex-col justify-between">
          <div className="p-3 space-y-1">
            <p className="text-[11px] font-medium text-[#64748B] dark:text-[#A1A1AA]">
              Total Members
            </p>
            <p className="text-[22px] font-bold tracking-tight tabular-nums leading-tight">
              {data.memberMetrics.total.toLocaleString('en-IN')}
            </p>
          </div>
          <div className="px-3 py-1.5 bg-[#F8FAFC] dark:bg-[#1C1C21] border-t border-[#F1F2F4] dark:border-[#222228] flex items-center gap-1.5 text-[10px] text-[#64748B] dark:text-[#71717A]">
            <ClockIcon className="w-3 h-3 shrink-0" />
            <span className="truncate">
              Active {data.memberMetrics.active} · Trial {data.memberMetrics.trial} · Expired {data.memberMetrics.expired}
            </span>
          </div>
        </Card>

        <Card className="overflow-hidden flex flex-col justify-between">
          <div className="p-3 space-y-1">
            <p className="text-[11px] font-medium text-[#64748B] dark:text-[#A1A1AA]">
              {data.revenueMetrics ? 'Monthly Revenue' : 'Active Trials'}
            </p>
            <p className="text-[22px] font-bold tracking-tight tabular-nums leading-tight">
              {data.revenueMetrics
                ? `${currency} ${data.revenueMetrics.monthRevenue.toLocaleString('en-IN')}`
                : data.trialMetrics.active.toLocaleString('en-IN')}
            </p>
          </div>
          <div className="px-3 py-1.5 bg-[#F8FAFC] dark:bg-[#1C1C21] border-t border-[#F1F2F4] dark:border-[#222228] flex items-center gap-1.5 text-[10px] text-[#64748B] dark:text-[#71717A]">
            <ClockIcon className="w-3 h-3 shrink-0" />
            <span className="truncate">
              {data.revenueMetrics
                ? `Today: ${currency} ${data.revenueMetrics.todayRevenue.toLocaleString('en-IN')} · Pending: ${data.revenueMetrics.pendingPaymentsCount}`
                : `Converted: ${data.trialMetrics.converted} (${data.trialMetrics.conversionRate}%)`}
            </span>
          </div>
        </Card>

        <Card className="overflow-hidden sm:col-span-2 lg:col-span-1 flex flex-col justify-between">
          <div className="p-3 space-y-1">
            <p className="text-[11px] font-medium text-[#64748B] dark:text-[#A1A1AA]">
              Active Memberships
            </p>
            <p className="text-[22px] font-bold tracking-tight tabular-nums leading-tight">
              {data.membershipMetrics.active.toLocaleString('en-IN')}
            </p>
          </div>
          <div className="px-3 py-1.5 bg-[#F8FAFC] dark:bg-[#1C1C21] border-t border-[#F1F2F4] dark:border-[#222228] flex items-center gap-1.5 text-[10px] text-[#64748B] dark:text-[#71717A]">
            <ClockIcon className="w-3 h-3 shrink-0" />
            <span className="truncate">
              Expiring soon: {data.membershipMetrics.expiringSoon} by{' '}
              {data.windows.renewalWindowEnd} ({timezone})
            </span>
          </div>
        </Card>
      </div>

      {/* Main Dashboard 2-Column Bento Widgets */}
      <div className="grid gap-3 grid-cols-1 lg:grid-cols-[0.85fr_1.65fr] min-w-0">
        {/* Left Widget: Membership Insights */}
        <Card className="p-3.5 flex flex-col justify-between gap-4 min-w-0">
          <div className="space-y-3">
            <div>
              <p className="text-xs font-medium text-[#64748B] dark:text-[#A1A1AA]">
                Membership Insights
              </p>
              <div className="mt-1 flex items-baseline gap-2">
                <span className="text-2xl font-bold tracking-tight tabular-nums">
                  {data.membershipMetrics.active.toLocaleString('en-IN')}
                </span>
                <span className="text-[11px] text-[#64748B] dark:text-[#71717A]">
                  Active Memberships
                </span>
              </div>
            </div>

            <div className="space-y-2">
              <p className="text-[11px] font-medium text-[#64748B] dark:text-[#A1A1AA]">
                Membership Distribution
              </p>
              <div className="h-2.5 w-full rounded-full bg-[#F1F2F4] dark:bg-[#222228] overflow-hidden flex gap-0.5 p-0.5">
                {distributionSegments.map((seg) => (
                  <div
                    key={seg.label}
                    style={{
                      width: `${Math.max(seg.percentage, 8)}%`,
                      backgroundColor: seg.color,
                    }}
                    className="h-full rounded-full transition-all"
                    title={`${seg.label}: ${seg.percentage}%`}
                  />
                ))}
              </div>
              <div className="grid grid-cols-2 gap-x-3 gap-y-1.5 pt-1">
                {distributionSegments.map((seg) => (
                  <div
                    key={seg.label}
                    className="flex items-center gap-1.5 text-[10px] text-[#64748B] dark:text-[#A1A1AA] min-w-0"
                  >
                    <span
                      className="w-2 h-2 rounded-[2px] shrink-0"
                      style={{ backgroundColor: seg.color }}
                    />
                    <span className="truncate">
                      {seg.label} ({seg.percentage}%)
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Dark Membership Pass Card */}
          <div
            className="relative overflow-hidden rounded-[8px] border border-[#292930] p-3.5 text-[#F8FAFC]"
            style={{
              background: 'linear-gradient(135deg, #222228 0%, #101013 100%)',
            }}
          >
            <div
              className="pointer-events-none absolute -top-10 -right-10 h-28 w-28 rounded-full opacity-25 blur-2xl"
              style={{ background: '#D5FF24' }}
            />
            <div className="relative flex items-center justify-between">
              <span className="text-[11px] font-bold tracking-widest text-[#D5FF24]">
                GYMOS PASS
              </span>
              <span className="inline-flex items-center gap-1 text-[10px] text-[#34D399]">
                <span className="h-1.5 w-1.5 rounded-full bg-[#34D399]" />
                LIVE WORKSPACE
              </span>
            </div>
            <div className="relative mt-5 flex items-end justify-between gap-2">
              <div>
                <p className="text-[10px] text-[#A1A1AA]">
                  Trial Conversion · {data.trialMetrics.conversionRate}%
                </p>
                <p className="text-sm font-semibold tracking-tight tabular-nums">
                  {data.trialMetrics.active} Active Trials ·{' '}
                  {data.membershipMetrics.renewals} Renewals
                </p>
              </div>
              <Link
                href="/trials"
                className="text-[10px] font-medium text-[#D5FF24] hover:underline shrink-0"
              >
                Manage →
              </Link>
            </div>
          </div>
        </Card>

        {/* Right Widget: Revenue Analytics */}
        <Card className="overflow-hidden flex flex-col justify-between min-w-0">
          <div className="p-3.5 space-y-3">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-xs font-medium text-[#64748B] dark:text-[#A1A1AA]">
                  {data.revenueMetrics ? 'Revenue Analytics' : 'Trial Pipeline'}
                </p>
                <p className="mt-0.5 text-2xl font-bold tracking-tight tabular-nums">
                  {data.revenueMetrics
                    ? `${currency} ${displayedRevenue.toLocaleString('en-IN')}`
                    : `${data.trialMetrics.total} Trials`}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <Button size="sm" variant="outline" asChild>
                  <Link href="/trials">
                    <ArrowDownLeftIcon className="w-3.5 h-3.5 mr-1" />
                    Trials
                  </Link>
                </Button>
                <Button size="sm" asChild>
                  <Link href="/payments">
                    <ArrowUpRightIcon className="w-3.5 h-3.5 mr-1" />
                    Add Payment
                  </Link>
                </Button>
              </div>
            </div>

            {data.revenueMetrics ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="inline-flex rounded-[6px] border border-[#E5E7EB] dark:border-[#292930] bg-[#F8FAFC] dark:bg-[#1C1C21] p-0.5">
                    <button
                      type="button"
                      onClick={() => setChartView('line')}
                      className={`px-2.5 py-1 rounded-[4px] text-[11px] font-medium transition-colors ${
                        chartView === 'line'
                          ? 'bg-white dark:bg-[#25252B] text-[#111827] dark:text-[#F8FAFC] shadow-xs'
                          : 'text-[#64748B] dark:text-[#A1A1AA]'
                      }`}
                    >
                      Line view
                    </button>
                    <button
                      type="button"
                      onClick={() => setChartView('bar')}
                      className={`px-2.5 py-1 rounded-[4px] text-[11px] font-medium transition-colors ${
                        chartView === 'bar'
                          ? 'bg-white dark:bg-[#25252B] text-[#111827] dark:text-[#F8FAFC] shadow-xs'
                          : 'text-[#64748B] dark:text-[#A1A1AA]'
                      }`}
                    >
                      Bar view
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <Select
                      value={rangePreset}
                      onValueChange={(v) =>
                        handlePresetChange(v as RevenueRangePreset)
                      }
                    >
                      <SelectTrigger className="w-32 h-8 text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="today">Today</SelectItem>
                        <SelectItem value="week">This week</SelectItem>
                        <SelectItem value="month">This month</SelectItem>
                        <SelectItem value="custom">Custom</SelectItem>
                      </SelectContent>
                    </Select>

                    {rangePreset === 'custom' ? (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Input
                          type="date"
                          className="w-32 h-8 text-xs"
                          value={customFrom}
                          onChange={(e) => setCustomFrom(e.target.value)}
                        />
                        <Input
                          type="date"
                          className="w-32 h-8 text-xs"
                          value={customTo}
                          onChange={(e) => setCustomTo(e.target.value)}
                        />
                        <Button
                          type="button"
                          size="sm"
                          disabled={isPending}
                          onClick={() => refreshRange(customFrom, customTo)}
                        >
                          Apply
                        </Button>
                      </div>
                    ) : null}
                  </div>
                </div>

                {series.length === 0 ? (
                  <div className="h-[180px] flex flex-col items-center justify-center text-center text-xs text-[#64748B] dark:text-[#71717A] border border-dashed border-[#E5E7EB] dark:border-[#292930] rounded-[6px]">
                    <SparklesIcon className="w-5 h-5 mb-2 opacity-60" />
                    <p>No payment transactions recorded in this date window.</p>
                  </div>
                ) : (
                  <div className="h-[180px] sm:h-[200px] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      {chartView === 'bar' ? (
                        <BarChart data={series}>
                          <CartesianGrid
                            strokeDasharray="3 3"
                            stroke="#292930"
                            opacity={0.45}
                            vertical={false}
                          />
                          <XAxis
                            dataKey="date"
                            fontSize={10}
                            tickLine={false}
                            axisLine={false}
                            stroke="#71717A"
                          />
                          <YAxis
                            fontSize={10}
                            tickLine={false}
                            axisLine={false}
                            stroke="#71717A"
                          />
                          <Tooltip
                            contentStyle={{
                              backgroundColor: '#18181C',
                              borderColor: '#292930',
                              borderRadius: '6px',
                              fontSize: '11px',
                              color: '#F8FAFC',
                            }}
                          />
                          <Bar dataKey="collected" name="Collected" radius={[4, 4, 0, 0]}>
                            {series.map((entry, idx) => (
                              <Cell
                                key={entry.date}
                                fill={idx === peakIndex ? '#D5FF24' : '#303038'}
                              />
                            ))}
                          </Bar>
                        </BarChart>
                      ) : (
                        <LineChart data={series}>
                          <CartesianGrid
                            strokeDasharray="3 3"
                            stroke="#292930"
                            opacity={0.45}
                            vertical={false}
                          />
                          <XAxis
                            dataKey="date"
                            fontSize={10}
                            tickLine={false}
                            axisLine={false}
                            stroke="#71717A"
                          />
                          <YAxis
                            fontSize={10}
                            tickLine={false}
                            axisLine={false}
                            stroke="#71717A"
                          />
                          <Tooltip
                            contentStyle={{
                              backgroundColor: '#18181C',
                              borderColor: '#292930',
                              borderRadius: '6px',
                              fontSize: '11px',
                              color: '#F8FAFC',
                            }}
                          />
                          <Line
                            type="monotone"
                            dataKey="collected"
                            name="Collected"
                            stroke="#D5FF24"
                            strokeWidth={2}
                            dot={{ r: 3, fill: '#D5FF24' }}
                          />
                        </LineChart>
                      )}
                    </ResponsiveContainer>
                  </div>
                )}
              </>
            ) : (
              <div className="h-[180px] flex items-center justify-center text-xs text-[#64748B] dark:text-[#71717A]">
                Revenue charts require reports access.
              </div>
            )}
          </div>

          <div className="px-3.5 py-2 bg-[#F8FAFC] dark:bg-[#1C1C21] border-t border-[#F1F2F4] dark:border-[#222228] flex items-center justify-between gap-2 text-[10px] text-[#64748B] dark:text-[#71717A]">
            <span className="inline-flex items-center gap-1.5">
              <ClockIcon className="w-3 h-3" />
              Window: {data.windows.dateFrom} to {data.windows.dateTo}
            </span>
            <Link
              href="/reports"
              className="text-[#111827] dark:text-[#F8FAFC] hover:underline font-medium"
            >
              Full reports →
            </Link>
          </div>
        </Card>
      </div>

      {/* Bottom Data Table Card */}
      <Card className="overflow-hidden">
        <div className="p-2.5 border-b border-[#E5E7EB] dark:border-[#292930] flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-[6px] border border-[#E5E7EB] dark:border-[#292930] bg-[#F8FAFC] dark:bg-[#1C1C21] p-0.5">
              <button
                type="button"
                onClick={() => setTableTab('activity')}
                className={`px-2.5 py-1 rounded-[4px] text-[11px] font-medium transition-colors ${
                  tableTab === 'activity'
                    ? 'bg-white dark:bg-[#25252B] text-[#111827] dark:text-[#F8FAFC]'
                    : 'text-[#64748B] dark:text-[#A1A1AA]'
                }`}
              >
                Recent Activity ({filteredActivity.length})
              </button>
              <button
                type="button"
                onClick={() => setTableTab('renewals')}
                className={`px-2.5 py-1 rounded-[4px] text-[11px] font-medium transition-colors ${
                  tableTab === 'renewals'
                    ? 'bg-white dark:bg-[#25252B] text-[#111827] dark:text-[#F8FAFC]'
                    : 'text-[#64748B] dark:text-[#A1A1AA]'
                }`}
              >
                Upcoming Renewals ({filteredRenewals.length})
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Button size="sm" variant="outline" className="h-7 text-[11px]" asChild>
              <Link href="/members/import">
                <UploadIcon className="w-3 h-3 mr-1" />
                Import
              </Link>
            </Button>
            <Button size="sm" variant="outline" className="h-7 text-[11px]" asChild>
              <a
                href="/api/reports/export?type=memberships"
                download="gymos-memberships.csv"
              >
                <DownloadIcon className="w-3 h-3 mr-1" />
                Export
              </a>
            </Button>
          </div>
        </div>

        {tableTab === 'activity' ? (
          filteredActivity.length === 0 ? (
            <div className="py-10 text-center text-xs text-[#64748B] dark:text-[#71717A]">
              No recent member, trial, membership, or payment events found.
            </div>
          ) : (
            <Table className="min-w-[640px]">
              <TableHeader>
                <TableRow>
                  <TableHead>Event</TableHead>
                  <TableHead>Entity</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Timestamp</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredActivity.map((log) => (
                  <TableRow key={log.id}>
                    <TableCell className="font-medium">{log.action}</TableCell>
                    <TableCell className="text-[#64748B] dark:text-[#A1A1AA]">
                      {log.entity_type}
                    </TableCell>
                    <TableCell>
                      <span className="inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-medium bg-[#E0F2FE] text-[#0369A1] dark:bg-[#102B3D] dark:text-[#38BDF8]">
                        Recorded
                      </span>
                    </TableCell>
                    <TableCell className="text-right text-[#64748B] dark:text-[#71717A] tabular-nums">
                      {new Date(log.created_at).toLocaleString()}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )
        ) : filteredRenewals.length === 0 ? (
          <div className="py-10 text-center text-xs text-[#64748B] dark:text-[#71717A]">
            No memberships expiring on or before {data.windows.renewalWindowEnd}.
          </div>
        ) : (
          <Table className="min-w-[640px]">
            <TableHeader>
              <TableRow>
                <TableHead>Member</TableHead>
                <TableHead>Plan</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Expiry Date</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredRenewals.map((item) => (
                <TableRow key={item.membershipId}>
                  <TableCell className="font-medium">
                    {item.memberName}
                  </TableCell>
                  <TableCell className="text-[#64748B] dark:text-[#A1A1AA]">
                    {item.planName}
                  </TableCell>
                  <TableCell>
                    <span className="inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-medium bg-[#FEF3C7] text-[#B45309] dark:bg-[#382A10] dark:text-[#FBBF24]">
                      Expiring Soon
                    </span>
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {item.endDate}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Card>
    </div>
  );
}
