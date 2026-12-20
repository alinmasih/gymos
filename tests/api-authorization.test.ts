import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { clearInMemoryRateLimits } from '@/lib/security/rate-limit';
import type { ActiveTenantContext, GymRole } from '@/models/tenant';

const getActiveTenantContextMock = vi.fn<
  () => Promise<ActiveTenantContext | null>
>();

vi.mock('@/lib/auth/tenant', () => ({
  getActiveTenantContext: () => getActiveTenantContextMock(),
}));

vi.mock('@/lib/supabase/server', () => ({
  createSupabaseServerClient: vi.fn(async () => ({})),
}));

import { GET as getMembers } from '@/app/api/members/route';
import { POST as postPlan } from '@/app/api/plans/route';
import { GET as getStaff } from '@/app/api/staff/route';
import { POST as inviteStaff } from '@/app/api/staff/invite/route';
import { GET as getIntegrations } from '@/app/api/integrations/n8n/route';
import { GET as exportReports } from '@/app/api/reports/export/route';
import { POST as refundPayment } from '@/app/api/payments/[id]/refund/route';

function makeContext({ role }: { role: GymRole }): ActiveTenantContext {
  const activeGym = {
    id: '22222222-2222-2222-2222-222222222222',
    name: 'Test Gym',
    email: 'owner@testgym.test',
    phone: '+919999999999',
    address: '123 Main St',
    city: 'Mumbai',
    state: 'MH',
    country: 'IN',
    currency: 'INR',
    timezone: 'Asia/Kolkata',
    businessHours: { weekdays: '06:00 - 22:00', weekends: '07:00 - 20:00' },
    role,
    customPermissions: null,
  };

  return {
    user: {
      id: '11111111-1111-1111-1111-111111111111',
      email: 'staff@gym.test',
      fullName: 'Staff User',
    },
    activeGym,
    gyms: [activeGym],
  };
}

describe('API route authorization and rate-limit enforcement', () => {
  beforeEach(() => {
    clearInMemoryRateLimits();
    getActiveTenantContextMock.mockReset();
  });

  it('returns 401 across protected endpoints when unauthenticated', async () => {
    getActiveTenantContextMock.mockResolvedValue(null);

    const membersRes = await getMembers(
      new NextRequest('http://localhost/api/members'),
    );
    const planRes = await postPlan(
      new NextRequest('http://localhost/api/plans', {
        method: 'POST',
        body: JSON.stringify({}),
      }),
    );
    const staffRes = await getStaff();
    const integrationsRes = await getIntegrations();
    const exportRes = await exportReports(
      new NextRequest('http://localhost/api/reports/export?type=members'),
    );
    const refundRes = await refundPayment(
      new NextRequest('http://localhost/api/payments/33333333-3333-3333-3333-333333333333/refund', {
        method: 'POST',
        body: JSON.stringify({}),
      }),
      {
        params: Promise.resolve({
          id: '33333333-3333-3333-3333-333333333333',
        }),
      },
    );

    expect(membersRes.status).toBe(401);
    expect(planRes.status).toBe(401);
    expect(staffRes.status).toBe(401);
    expect(integrationsRes.status).toBe(401);
    expect(exportRes.status).toBe(401);
    expect(refundRes.status).toBe(401);
  });

  it('returns 403 when a receptionist attempts restricted owner/manager actions', async () => {
    getActiveTenantContextMock.mockResolvedValue(
      makeContext({ role: 'receptionist' }),
    );

    const planRes = await postPlan(
      new NextRequest('http://localhost/api/plans', {
        method: 'POST',
        body: JSON.stringify({ name: 'VIP' }),
      }),
    );
    const staffRes = await getStaff();
    const inviteRes = await inviteStaff(
      new NextRequest('http://localhost/api/staff/invite', {
        method: 'POST',
        body: JSON.stringify({ email: 'new@gym.test', role: 'manager' }),
      }),
    );
    const integrationsRes = await getIntegrations();
    const revenueExportRes = await exportReports(
      new NextRequest('http://localhost/api/reports/export?type=revenue'),
    );
    const refundRes = await refundPayment(
      new NextRequest('http://localhost/api/payments/33333333-3333-3333-3333-333333333333/refund', {
        method: 'POST',
        body: JSON.stringify({ amount: 100 }),
      }),
      {
        params: Promise.resolve({
          id: '33333333-3333-3333-3333-333333333333',
        }),
      },
    );

    expect(planRes.status).toBe(403);
    expect(staffRes.status).toBe(403);
    expect(inviteRes.status).toBe(403);
    expect(integrationsRes.status).toBe(403);
    expect(revenueExportRes.status).toBe(403);
    expect(refundRes.status).toBe(403);
  });

  it('rejects invalid UUID route parameters with 400 after owner authorization', async () => {
    getActiveTenantContextMock.mockResolvedValue(makeContext({ role: 'owner' }));

    const refundRes = await refundPayment(
      new NextRequest('http://localhost/api/payments/not-a-uuid/refund', {
        method: 'POST',
        body: JSON.stringify({ amount: 100 }),
      }),
      {
        params: Promise.resolve({ id: 'not-a-uuid' }),
      },
    );

    expect(refundRes.status).toBe(400);
  });

  it('returns 429 when staff invitation threshold is exceeded for a gym', async () => {
    getActiveTenantContextMock.mockResolvedValue(makeContext({ role: 'owner' }));

    for (let i = 0; i < 20; i += 1) {
      const res = await inviteStaff(
        new NextRequest('http://localhost/api/staff/invite', {
          method: 'POST',
          body: 'not-json',
        }),
      );
      expect(res.status).toBe(400);
    }

    const throttled = await inviteStaff(
      new NextRequest('http://localhost/api/staff/invite', {
        method: 'POST',
        body: 'not-json',
      }),
    );

    expect(throttled.status).toBe(429);
    expect(throttled.headers.get('Retry-After')).toBeTruthy();
  });
});
