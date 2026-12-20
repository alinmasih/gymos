'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import {
  AlertCircleIcon,
  CheckCircle2Icon,
  CopyIcon,
  Loader2Icon,
  MailPlusIcon,
  ShieldCheckIcon,
  UserCogIcon,
} from 'lucide-react';
import {
  ALL_GYM_PERMISSIONS,
  ROLE_PERMISSIONS,
} from '@/lib/auth/permissions';
import type {
  AuditLogRow,
  GymMemberRow,
  StaffInvitationRow,
} from '@/models/database';
import type { GymPermission, GymRole } from '@/models/tenant';
import { Badge } from '@/components/shared/ui/badge';
import { Button } from '@/components/shared/ui/button';
import { Checkbox } from '@/components/shared/ui/checkbox';
import { Input } from '@/components/shared/ui/input';
import { Alert, AlertDescription } from '@/components/shared/ui/alert';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/shared/ui/alert-dialog';
import { Card, CardContent } from '@/components/shared/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/shared/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/shared/ui/select';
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

export type StaffMemberWithProfile = GymMemberRow & {
  profiles: {
    id: string;
    full_name: string | null;
    email: string;
    phone: string | null;
  } | null;
};

interface StaffClientProps {
  staff: StaffMemberWithProfile[];
  invitations: StaffInvitationRow[];
  auditLogs: AuditLogRow[];
  currentUserId: string;
  appUrl: string;
}

const PERMISSION_LABELS: Record<GymPermission, string> = {
  'members:view': 'View members & profiles',
  'members:create': 'Create & import members',
  'members:edit': 'Edit & manage member status',
  'trials:manage': 'Manage free trials',
  'plans:manage': 'Manage membership plans',
  'memberships:create': 'Assign & renew memberships',
  'payments:initiate': 'Initiate & record payments',
  'payments:view_reports': 'View revenue reports & refunds',
  'staff:manage': 'Manage staff & invitations',
  'settings:manage': 'Configure gym settings',
  'integrations:manage': 'Manage n8n webhooks',
};

/**
 * Staff roster, invitation manager, custom permission editor, and audit history UI.
 */
export function StaffClient({
  staff,
  invitations,
  auditLogs,
  currentUserId,
  appUrl,
}: StaffClientProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [createdInviteUrl, setCreatedInviteUrl] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Invite modal state
  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<'manager' | 'receptionist'>(
    'receptionist',
  );
  const [useCustomInvitePerms, setUseCustomInvitePerms] = useState(false);
  const [invitePerms, setInvitePerms] = useState<string[]>([
    ...ROLE_PERMISSIONS.receptionist,
  ]);

  // Edit staff modal state
  const [editTarget, setEditTarget] = useState<StaffMemberWithProfile | null>(
    null,
  );
  const [editRole, setEditRole] = useState<GymRole>('receptionist');
  const [useCustomEditPerms, setUseCustomEditPerms] = useState(false);
  const [editPerms, setEditPerms] = useState<string[]>([]);

  function togglePerm(
    list: string[],
    setList: (next: string[]) => void,
    perm: string,
    checked: boolean,
  ) {
    if (checked) {
      setList(list.includes(perm) ? list : [...list, perm]);
    } else {
      setList(list.filter((p) => p !== perm));
    }
  }

  function handleSendInvite(event: React.FormEvent) {
    event.preventDefault();
    setErrorMessage(null);
    setCreatedInviteUrl(null);

    startTransition(async () => {
      const response = await fetch('/api/staff/invite', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: inviteEmail,
          role: inviteRole,
          permissions: useCustomInvitePerms ? invitePerms : null,
        }),
      });
      const data = (await response.json()) as {
        inviteUrl?: string;
        error?: string;
      };

      if (!response.ok) {
        setErrorMessage(data.error ?? 'Failed to create staff invitation.');
        return;
      }

      setCreatedInviteUrl(data.inviteUrl ?? null);
      setInviteEmail('');
      setInviteOpen(false);
      router.refresh();
    });
  }

  function openEditDialog(member: StaffMemberWithProfile) {
    setErrorMessage(null);
    setEditTarget(member);
    setEditRole(member.role);
    const hasCustom = Array.isArray(member.permissions);
    setUseCustomEditPerms(hasCustom);
    setEditPerms(
      hasCustom ? member.permissions! : [...ROLE_PERMISSIONS[member.role]],
    );
  }

  function handleSaveStaff(event: React.FormEvent) {
    event.preventDefault();
    if (!editTarget) {
      return;
    }
    setErrorMessage(null);

    startTransition(async () => {
      const response = await fetch(`/api/staff/${editTarget.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          role: editRole,
          permissions:
            editRole === 'owner'
              ? null
              : useCustomEditPerms
                ? editPerms
                : null,
        }),
      });
      const data = (await response.json()) as { error?: string };

      if (!response.ok) {
        setErrorMessage(data.error ?? 'Failed to update staff member.');
        return;
      }

      setEditTarget(null);
      router.refresh();
    });
  }

  function handleToggleStaffStatus(member: StaffMemberWithProfile) {
    setErrorMessage(null);
    const nextStatus = member.status === 'active' ? 'inactive' : 'active';

    startTransition(async () => {
      const response = await fetch(`/api/staff/${member.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: nextStatus }),
      });
      const data = (await response.json()) as { error?: string };

      if (!response.ok) {
        setErrorMessage(data.error ?? 'Failed to update staff status.');
        return;
      }

      router.refresh();
    });
  }

  function handleRevokeInvite(invitationId: string) {
    setErrorMessage(null);

    startTransition(async () => {
      const response = await fetch(`/api/staff/invitations/${invitationId}`, {
        method: 'PATCH',
      });
      const data = (await response.json()) as { error?: string };

      if (!response.ok) {
        setErrorMessage(data.error ?? 'Failed to revoke invitation.');
        return;
      }

      router.refresh();
    });
  }

  async function copyText(key: string, value: string) {
    await navigator.clipboard.writeText(value);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1800);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-gray-600 dark:text-gray-400">
          {staff.length} staff {staff.length === 1 ? 'account' : 'accounts'} in
          this workspace.
        </p>

        <Button
          onClick={() => {
            setErrorMessage(null);
            setInviteOpen(true);
          }}
        >
          <MailPlusIcon className="w-4 h-4 mr-1.5" />
          Invite Staff
        </Button>
      </div>

      {errorMessage ? (
        <Alert variant="destructive">
          <AlertCircleIcon className="h-4 w-4" />
          <AlertDescription>{errorMessage}</AlertDescription>
        </Alert>
      ) : null}

      {createdInviteUrl ? (
        <Alert className="border-emerald-500/50 text-emerald-700 dark:text-emerald-300">
          <CheckCircle2Icon className="h-4 w-4" />
          <AlertDescription className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs break-all">
              Invitation created. Share link: <strong>{createdInviteUrl}</strong>
            </span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void copyText('created', createdInviteUrl)}
            >
              <CopyIcon className="w-3.5 h-3.5 mr-1" />
              {copiedKey === 'created' ? 'Copied' : 'Copy Link'}
            </Button>
          </AlertDescription>
        </Alert>
      ) : null}

      <Tabs defaultValue="roster" className="space-y-4">
        <TabsList>
          <TabsTrigger value="roster">Staff Roster</TabsTrigger>
          <TabsTrigger value="invitations">
            Invitations ({invitations.length})
          </TabsTrigger>
          <TabsTrigger value="audit">Audit History</TabsTrigger>
        </TabsList>

        <TabsContent value="roster">
          <Card className="border-gray-200 dark:border-gray-800">
            <CardContent className="pt-6">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Staff Member</TableHead>
                    <TableHead>Email</TableHead>
                    <TableHead>Role</TableHead>
                    <TableHead>Permissions</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {staff.map((member) => {
                    const isSelf = member.user_id === currentUserId;
                    const hasCustom = Array.isArray(member.permissions);

                    return (
                      <TableRow key={member.id}>
                        <TableCell className="font-medium">
                          {member.profiles?.full_name ?? 'Team Member'}
                          {isSelf ? (
                            <span className="ml-2 text-xs text-gray-500">
                              (You)
                            </span>
                          ) : null}
                        </TableCell>
                        <TableCell>{member.profiles?.email ?? '—'}</TableCell>
                        <TableCell>
                          <Badge variant="secondary" className="capitalize">
                            {member.role}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-xs text-gray-500">
                          {member.role === 'owner'
                            ? 'Full owner access'
                            : hasCustom
                              ? `Custom (${member.permissions?.length ?? 0})`
                              : `Default (${ROLE_PERMISSIONS[member.role].length})`}
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant={
                              member.status === 'active'
                                ? 'default'
                                : 'outline'
                            }
                          >
                            {member.status}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right space-x-1">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={isPending}
                            onClick={() => openEditDialog(member)}
                          >
                            <UserCogIcon className="w-3.5 h-3.5 mr-1" />
                            Role &amp; Perms
                          </Button>

                          {member.status === 'active' ? (
                            <AlertDialog>
                              <AlertDialogTrigger asChild>
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="sm"
                                  disabled={isPending || isSelf}
                                >
                                  Deactivate
                                </Button>
                              </AlertDialogTrigger>
                              <AlertDialogContent>
                                <AlertDialogHeader>
                                  <AlertDialogTitle>
                                    Deactivate staff access?
                                  </AlertDialogTitle>
                                  <AlertDialogDescription>
                                    {member.profiles?.full_name ??
                                      member.profiles?.email}{' '}
                                    will immediately lose access to this gym
                                    workspace.
                                  </AlertDialogDescription>
                                </AlertDialogHeader>
                                <AlertDialogFooter>
                                  <AlertDialogCancel>Cancel</AlertDialogCancel>
                                  <AlertDialogAction
                                    onClick={() =>
                                      handleToggleStaffStatus(member)
                                    }
                                  >
                                    Confirm Deactivate
                                  </AlertDialogAction>
                                </AlertDialogFooter>
                              </AlertDialogContent>
                            </AlertDialog>
                          ) : (
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              disabled={isPending}
                              onClick={() => handleToggleStaffStatus(member)}
                            >
                              Reactivate
                            </Button>
                          )}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="invitations">
          <Card className="border-gray-200 dark:border-gray-800">
            <CardContent className="pt-6">
              {invitations.length === 0 ? (
                <p className="text-sm text-gray-500 py-8 text-center">
                  No staff invitations created yet.
                </p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Email</TableHead>
                      <TableHead>Role</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Expires</TableHead>
                      <TableHead className="text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {invitations.map((inv) => {
                      const inviteUrl = `${appUrl}/invite/${inv.invitation_token}`;

                      return (
                        <TableRow key={inv.id}>
                          <TableCell className="font-medium">
                            {inv.email}
                          </TableCell>
                          <TableCell className="capitalize">
                            {inv.role}
                          </TableCell>
                          <TableCell>
                            <Badge variant="outline">{inv.status}</Badge>
                          </TableCell>
                          <TableCell className="text-xs text-gray-500">
                            {new Date(inv.expires_at).toLocaleDateString()}
                          </TableCell>
                          <TableCell className="text-right space-x-1">
                            {inv.status === 'pending' ? (
                              <>
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="sm"
                                  onClick={() =>
                                    void copyText(inv.id, inviteUrl)
                                  }
                                >
                                  <CopyIcon className="w-3.5 h-3.5 mr-1" />
                                  {copiedKey === inv.id ? 'Copied' : 'Copy Link'}
                                </Button>
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="sm"
                                  disabled={isPending}
                                  onClick={() => handleRevokeInvite(inv.id)}
                                >
                                  Revoke
                                </Button>
                              </>
                            ) : (
                              '—'
                            )}
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="audit">
          <Card className="border-gray-200 dark:border-gray-800">
            <CardContent className="pt-6">
              {auditLogs.length === 0 ? (
                <p className="text-sm text-gray-500 py-8 text-center">
                  No audit events recorded yet.
                </p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Action</TableHead>
                      <TableHead>Entity</TableHead>
                      <TableHead>Timestamp</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {auditLogs.map((log) => (
                      <TableRow key={log.id}>
                        <TableCell className="font-mono text-xs font-medium">
                          {log.action}
                        </TableCell>
                        <TableCell className="text-xs text-gray-500">
                          {log.entity_type}
                        </TableCell>
                        <TableCell className="text-xs text-gray-500">
                          {new Date(log.created_at).toLocaleString()}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Invite Staff Dialog */}
      <Dialog open={inviteOpen} onOpenChange={setInviteOpen}>
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Invite Staff Member</DialogTitle>
            <DialogDescription>
              Generate an email-locked invitation link for a manager or
              receptionist.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSendInvite} className="space-y-4">
            <div className="space-y-1.5">
              <label className="text-sm font-medium">Staff Email *</label>
              <Input
                type="email"
                placeholder="reception@yourgym.com"
                value={inviteEmail}
                onChange={(e) => setInviteEmail(e.target.value)}
                required
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-sm font-medium">Role *</label>
              <Select
                value={inviteRole}
                onValueChange={(v) => {
                  const role = v as 'manager' | 'receptionist';
                  setInviteRole(role);
                  if (!useCustomInvitePerms) {
                    setInvitePerms([...ROLE_PERMISSIONS[role]]);
                  }
                }}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="manager">Manager</SelectItem>
                  <SelectItem value="receptionist">Receptionist</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <label className="flex items-center gap-2 text-sm cursor-pointer">
              <Checkbox
                checked={useCustomInvitePerms}
                onCheckedChange={(checked) => {
                  const enabled = checked === true;
                  setUseCustomInvitePerms(enabled);
                  if (enabled) {
                    setInvitePerms([...ROLE_PERMISSIONS[inviteRole]]);
                  }
                }}
              />
              <span>Customize individual permissions</span>
            </label>

            {useCustomInvitePerms ? (
              <div className="grid gap-2 sm:grid-cols-2 p-3 rounded-lg border border-gray-200 dark:border-gray-800">
                {ALL_GYM_PERMISSIONS.map((perm) => (
                  <label
                    key={perm}
                    className="flex items-center gap-2 text-xs cursor-pointer"
                  >
                    <Checkbox
                      checked={invitePerms.includes(perm)}
                      onCheckedChange={(checked) =>
                        togglePerm(
                          invitePerms,
                          setInvitePerms,
                          perm,
                          checked === true,
                        )
                      }
                    />
                    <span>{PERMISSION_LABELS[perm]}</span>
                  </label>
                ))}
              </div>
            ) : null}

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setInviteOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={isPending}>
                {isPending ? (
                  <Loader2Icon className="w-4 h-4 animate-spin" />
                ) : (
                  'Create Invite Link'
                )}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Edit Staff Role & Permissions Dialog */}
      <Dialog
        open={Boolean(editTarget)}
        onOpenChange={(open) => {
          if (!open) {
            setEditTarget(null);
          }
        }}
      >
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <ShieldCheckIcon className="w-5 h-5 text-primary-500" />
              Edit Role &amp; Permissions
            </DialogTitle>
            <DialogDescription>
              {editTarget?.profiles?.full_name ?? editTarget?.profiles?.email}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSaveStaff} className="space-y-4">
            <div className="space-y-1.5">
              <label className="text-sm font-medium">Role</label>
              <Select
                value={editRole}
                onValueChange={(v) => {
                  const next = v as GymRole;
                  setEditRole(next);
                  if (!useCustomEditPerms) {
                    setEditPerms([...ROLE_PERMISSIONS[next]]);
                  }
                }}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="owner">Owner</SelectItem>
                  <SelectItem value="manager">Manager</SelectItem>
                  <SelectItem value="receptionist">Receptionist</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {editRole !== 'owner' ? (
              <>
                <label className="flex items-center gap-2 text-sm cursor-pointer">
                  <Checkbox
                    checked={useCustomEditPerms}
                    onCheckedChange={(checked) => {
                      const enabled = checked === true;
                      setUseCustomEditPerms(enabled);
                      if (enabled && editPerms.length === 0) {
                        setEditPerms([...ROLE_PERMISSIONS[editRole]]);
                      }
                    }}
                  />
                  <span>Override role defaults with custom permissions</span>
                </label>

                {useCustomEditPerms ? (
                  <div className="grid gap-2 sm:grid-cols-2 p-3 rounded-lg border border-gray-200 dark:border-gray-800">
                    {ALL_GYM_PERMISSIONS.map((perm) => (
                      <label
                        key={perm}
                        className="flex items-center gap-2 text-xs cursor-pointer"
                      >
                        <Checkbox
                          checked={editPerms.includes(perm)}
                          onCheckedChange={(checked) =>
                            togglePerm(
                              editPerms,
                              setEditPerms,
                              perm,
                              checked === true,
                            )
                          }
                        />
                        <span>{PERMISSION_LABELS[perm]}</span>
                      </label>
                    ))}
                  </div>
                ) : null}
              </>
            ) : (
              <p className="text-xs text-gray-500">
                Owners always retain full workspace permissions.
              </p>
            )}

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setEditTarget(null)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={isPending}>
                Save Changes
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
