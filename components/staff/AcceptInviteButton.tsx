'use client';

import { useState, useTransition } from 'react';
import { Loader2Icon } from 'lucide-react';
import { acceptStaffInvitationAction } from '@/app/invite/[token]/actions';
import { Alert, AlertDescription } from '@/components/shared/ui/alert';
import { Button } from '@/components/shared/ui/button';

/**
 * Client button triggering atomic server-side staff invitation acceptance.
 */
export function AcceptInviteButton({ token }: { token: string }) {
  const [isPending, startTransition] = useTransition();
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  function handleAccept() {
    setErrorMessage(null);
    startTransition(async () => {
      const result = await acceptStaffInvitationAction({ token });
      if (result && !result.success) {
        setErrorMessage(result.message ?? 'Unable to accept invitation.');
      }
    });
  }

  return (
    <div className="space-y-3">
      {errorMessage ? (
        <Alert variant="destructive">
          <AlertDescription>{errorMessage}</AlertDescription>
        </Alert>
      ) : null}

      <Button
        type="button"
        className="w-full"
        disabled={isPending}
        onClick={handleAccept}
      >
        {isPending ? (
          <>
            <Loader2Icon className="mr-2 h-4 w-4 animate-spin" />
            Joining workspace...
          </>
        ) : (
          'Accept Invitation & Join Gym'
        )}
      </Button>
    </div>
  );
}
