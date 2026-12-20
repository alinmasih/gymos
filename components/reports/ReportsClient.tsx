'use client';

import { useState, useTransition } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { DownloadIcon, LockIcon } from 'lucide-react';
import type { GymAnalyticsSnapshot } from '@/lib/analytics/metrics';
import { Alert, AlertDescription } from '@/components/shared/ui/alert';
import { Button } from '@/components/shared/ui/button';
import { Input } from '@/components/shared/ui/input';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/shared/ui/card';
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '@/components/shared/ui/tabs';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/shared/ui/table';

type ReportsData = {
  windows: GymAnalyticsSnapshot['windows'];
  memberMetrics: GymAnalyticsSnapshot['memberMetrics'];
  revenueMetrics: GymAnalyticsSnapshot['revenueMetrics'] | null;
  membershipMetrics: GymAnalyticsSnapshot['membershipMetrics'];
  trialMetrics: GymAnalyticsSnapshot['trialMetrics'];
};

interface ReportsClientProps {
  initialData: ReportsData;
  currency: string;
  canViewRevenue: boolean;
}

/**
 * Filterable Member, Revenue, Membership, and Trial analytics reports with CSV export.
 */
export function ReportsClient({
  initialData,
  currency,
  canViewRevenue,
}: ReportsClientProps) {
  const [data, setData] = useState<ReportsData>(initialData);
  const [dateFrom, setDateFrom] = useState(initialData.windows.monthStart);
  const [dateTo, setDateTo] = useState(initialData.windows.today);
  const [isPending, startTransition] = useTransition();

  function applyFilter() {
    startTransition(async () => {
      const params = new URLSearchParams({ dateFrom, dateTo });
      const res = await fetch(`/api/reports?${params.toString()}`);
      if (!res.ok) {
        return;
      }
      const nextData = (await res.json()) as ReportsData;
      setData(nextData);
    });
  }

  function exportHref(type: 'members' | 'revenue' | 'memberships' | 'trials') {
    const params = new URLSearchParams({ type, dateFrom, dateTo });
    return `/api/reports/export?${params.toString()}`;
  }

  return (
    <div className="space-y-6">
      <Card className="border-slate-200 dark:border-slate-800 overflow-hidden">
        <CardContent className="pt-6 flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 w-full lg:w-auto items-end min-w-0">
            <div className="space-y-1 min-w-0">
              <label className="text-xs font-medium text-slate-500">From</label>
              <Input
                type="date"
                value={dateFrom}
                onChange={(e) => setDateFrom(e.target.value)}
              />
            </div>
            <div className="space-y-1 min-w-0">
              <label className="text-xs font-medium text-slate-500">To</label>
              <Input
                type="date"
                value={dateTo}
                onChange={(e) => setDateTo(e.target.value)}
              />
            </div>
            <Button
              type="button"
              onClick={applyFilter}
              disabled={isPending}
              className="w-full sm:w-auto"
            >
              {isPending ? 'Refreshing...' : 'Apply Date Range'}
            </Button>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Showing metrics for {data.windows.dateFrom} to{' '}
            {data.windows.dateTo}
          </p>
        </CardContent>
      </Card>

      <Tabs defaultValue="members" className="space-y-4">
        <TabsList className="grid grid-cols-2 sm:inline-flex w-full sm:w-auto h-auto gap-1">
          <TabsTrigger value="members">Member Reports</TabsTrigger>
          <TabsTrigger value="revenue">Revenue Reports</TabsTrigger>
          <TabsTrigger value="memberships">Membership Reports</TabsTrigger>
          <TabsTrigger value="trials">Trial Reports</TabsTrigger>
        </TabsList>

        <TabsContent value="members" className="space-y-4">
          <div className="flex justify-end">
            <Button variant="outline" size="sm" asChild>
              <a href={exportHref('members')} download="gymos-members-report.csv">
                <DownloadIcon className="w-4 h-4 mr-1.5" />
                Export Members CSV
              </a>
            </Button>
          </div>

          <div className="grid gap-3 grid-cols-2 sm:grid-cols-3 lg:grid-cols-5">
            <Card>
              <CardHeader className="pb-2">
                <CardDescription>Total</CardDescription>
                <CardTitle>{data.memberMetrics.total}</CardTitle>
              </CardHeader>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardDescription>Active</CardDescription>
                <CardTitle>{data.memberMetrics.active}</CardTitle>
              </CardHeader>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardDescription>Trial</CardDescription>
                <CardTitle>{data.memberMetrics.trial}</CardTitle>
              </CardHeader>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardDescription>Expired</CardDescription>
                <CardTitle>{data.memberMetrics.expired}</CardTitle>
              </CardHeader>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardDescription>New in Range</CardDescription>
                <CardTitle>{data.memberMetrics.newInRange}</CardTitle>
              </CardHeader>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle>Member Growth</CardTitle>
              <CardDescription>Monthly new registrations</CardDescription>
            </CardHeader>
            <CardContent>
              {data.memberMetrics.growthSeries.length === 0 ? (
                <p className="text-sm text-gray-500 py-8 text-center">
                  No member registrations yet.
                </p>
              ) : (
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={data.memberMetrics.growthSeries}>
                      <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                      <XAxis dataKey="month" fontSize={12} />
                      <YAxis allowDecimals={false} fontSize={12} />
                      <Tooltip />
                      <Bar
                        dataKey="registrations"
                        name="Registrations"
                        fill="#D5FF24"
                        radius={[4, 4, 0, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="revenue" className="space-y-4">
          {!canViewRevenue || !data.revenueMetrics ? (
            <Alert>
              <LockIcon className="h-4 w-4" />
              <AlertDescription>
                You need <code>payments:view_reports</code> permission to view
                and export revenue reports.
              </AlertDescription>
            </Alert>
          ) : (
            <>
              <div className="flex justify-end">
                <Button variant="outline" size="sm" asChild>
                  <a
                    href={exportHref('revenue')}
                    download="gymos-revenue-report.csv"
                  >
                    <DownloadIcon className="w-4 h-4 mr-1.5" />
                    Export Revenue CSV
                  </a>
                </Button>
              </div>

              <div className="grid gap-3 grid-cols-2 sm:grid-cols-3 lg:grid-cols-5">
                <Card>
                  <CardHeader className="pb-2">
                    <CardDescription>Today</CardDescription>
                    <CardTitle className="text-xl">
                      {currency}{' '}
                      {data.revenueMetrics.todayRevenue.toLocaleString('en-IN')}
                    </CardTitle>
                  </CardHeader>
                </Card>
                <Card>
                  <CardHeader className="pb-2">
                    <CardDescription>This Week</CardDescription>
                    <CardTitle className="text-xl">
                      {currency}{' '}
                      {data.revenueMetrics.weekRevenue.toLocaleString('en-IN')}
                    </CardTitle>
                  </CardHeader>
                </Card>
                <Card>
                  <CardHeader className="pb-2">
                    <CardDescription>This Month</CardDescription>
                    <CardTitle className="text-xl">
                      {currency}{' '}
                      {data.revenueMetrics.monthRevenue.toLocaleString('en-IN')}
                    </CardTitle>
                  </CardHeader>
                </Card>
                <Card>
                  <CardHeader className="pb-2">
                    <CardDescription>Range Collected</CardDescription>
                    <CardTitle className="text-xl">
                      {currency}{' '}
                      {data.revenueMetrics.rangeRevenue.toLocaleString('en-IN')}
                    </CardTitle>
                  </CardHeader>
                </Card>
                <Card>
                  <CardHeader className="pb-2">
                    <CardDescription>Range Refunds</CardDescription>
                    <CardTitle className="text-xl text-rose-600 dark:text-rose-400">
                      {currency}{' '}
                      {data.revenueMetrics.rangeRefunds.toLocaleString('en-IN')}
                    </CardTitle>
                  </CardHeader>
                </Card>
              </div>

              <div className="grid gap-6 lg:grid-cols-2">
                <Card>
                  <CardHeader>
                    <CardTitle>Daily Revenue</CardTitle>
                  </CardHeader>
                  <CardContent>
                    {data.revenueMetrics.dailySeries.length === 0 ? (
                      <p className="text-sm text-gray-500 py-8 text-center">
                        No transactions in selected date range.
                      </p>
                    ) : (
                      <div className="h-64 w-full">
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart data={data.revenueMetrics.dailySeries}>
                            <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                            <XAxis dataKey="date" fontSize={12} />
                            <YAxis fontSize={12} />
                            <Tooltip />
                            <Bar
                              dataKey="collected"
                              name="Collected"
                              fill="#D5FF24"
                              radius={[4, 4, 0, 0]}
                            />
                          </BarChart>
                        </ResponsiveContainer>
                      </div>
                    )}
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle>Payment Status Breakdown</CardTitle>
                  </CardHeader>
                  <CardContent>
                    {data.revenueMetrics.statusBreakdown.length === 0 ? (
                      <p className="text-sm text-gray-500">
                        No payments created in selected date range.
                      </p>
                    ) : (
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead>Status</TableHead>
                            <TableHead>Count</TableHead>
                            <TableHead className="text-right">Amount</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {data.revenueMetrics.statusBreakdown.map((row) => (
                            <TableRow key={row.status}>
                              <TableCell className="capitalize">
                                {row.status.replace('_', ' ')}
                              </TableCell>
                              <TableCell>{row.count}</TableCell>
                              <TableCell className="text-right">
                                {currency}{' '}
                                {row.amount.toLocaleString('en-IN')}
                              </TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    )}
                  </CardContent>
                </Card>
              </div>
            </>
          )}
        </TabsContent>

        <TabsContent value="memberships" className="space-y-4">
          <div className="flex justify-end">
            <Button variant="outline" size="sm" asChild>
              <a
                href={exportHref('memberships')}
                download="gymos-memberships-report.csv"
              >
                <DownloadIcon className="w-4 h-4 mr-1.5" />
                Export Memberships CSV
              </a>
            </Button>
          </div>

          <div className="grid gap-3 grid-cols-2 sm:grid-cols-4">
            <Card>
              <CardHeader className="pb-2">
                <CardDescription>Active</CardDescription>
                <CardTitle>{data.membershipMetrics.active}</CardTitle>
              </CardHeader>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardDescription>Expiring Soon</CardDescription>
                <CardTitle>{data.membershipMetrics.expiringSoon}</CardTitle>
              </CardHeader>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardDescription>Expired</CardDescription>
                <CardTitle>{data.membershipMetrics.expired}</CardTitle>
              </CardHeader>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardDescription>Renewals</CardDescription>
                <CardTitle>{data.membershipMetrics.renewals}</CardTitle>
              </CardHeader>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle>Plan Popularity</CardTitle>
            </CardHeader>
            <CardContent>
              {data.membershipMetrics.planPopularity.length === 0 ? (
                <p className="text-sm text-gray-500">
                  No memberships assigned yet.
                </p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Plan</TableHead>
                      <TableHead>Assignments</TableHead>
                      <TableHead className="text-right">
                        Snapshot Value
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {data.membershipMetrics.planPopularity.map((row) => (
                      <TableRow key={row.planName}>
                        <TableCell className="font-medium">
                          {row.planName}
                        </TableCell>
                        <TableCell>{row.count}</TableCell>
                        <TableCell className="text-right">
                          {currency} {row.revenue.toLocaleString('en-IN')}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="trials" className="space-y-4">
          <div className="flex justify-end">
            <Button variant="outline" size="sm" asChild>
              <a href={exportHref('trials')} download="gymos-trials-report.csv">
                <DownloadIcon className="w-4 h-4 mr-1.5" />
                Export Trials CSV
              </a>
            </Button>
          </div>

          <div className="grid gap-4 sm:grid-cols-5">
            <Card>
              <CardHeader className="pb-2">
                <CardDescription>Total Trials</CardDescription>
                <CardTitle>{data.trialMetrics.total}</CardTitle>
              </CardHeader>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardDescription>Active</CardDescription>
                <CardTitle>{data.trialMetrics.active}</CardTitle>
              </CardHeader>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardDescription>Expired</CardDescription>
                <CardTitle>{data.trialMetrics.expired}</CardTitle>
              </CardHeader>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardDescription>Converted</CardDescription>
                <CardTitle>{data.trialMetrics.converted}</CardTitle>
              </CardHeader>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardDescription>Conversion Rate</CardDescription>
                <CardTitle>{data.trialMetrics.conversionRate}%</CardTitle>
              </CardHeader>
            </Card>
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}
