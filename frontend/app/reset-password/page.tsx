"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { CheckCircle2, KeyRound, Lock, Mail } from "lucide-react";
import { Suspense, useState, type FormEvent } from "react";
import { useAuth } from "@/components/providers/AuthProvider";
import { useToast } from "@/components/providers/ToastProvider";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
  ErrorState,
  Input,
  SkeletonCard,
} from "@/components/ui";

function ResetPasswordInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const isUpdateMode = searchParams.get("mode") === "update";
  const { configured, requestPasswordReset, updatePassword } = useAuth();
  const { toast } = useToast();

  const [email, setEmail] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  async function handleRequestReset(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setSubmitting(true);
    const result = await requestPasswordReset(email.trim());
    setSubmitting(false);
    if (result.error) {
      setError(result.error);
      return;
    }
    setSent(true);
  }

  async function handleUpdatePassword(event: FormEvent) {
    event.preventDefault();
    setError(null);
    if (newPassword.length < 8) {
      setError("New password must be at least 8 characters long.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }
    setSubmitting(true);
    const result = await updatePassword(newPassword);
    setSubmitting(false);
    if (result.error) {
      setError(result.error);
      return;
    }
    toast({ variant: "success", title: "Password updated" });
    router.replace("/dashboard");
  }

  return (
    <div className="mx-auto max-w-md py-6 sm:py-12">
      <Card>
        <CardHeader>
          <Badge variant="accent" dot className="w-fit">
            Password Recovery
          </Badge>
          <CardTitle className="mt-2 text-xl">
            {isUpdateMode ? "Set a new password" : "Reset your password"}
          </CardTitle>
          <CardDescription>
            {isUpdateMode
              ? "Choose a strong new password for your TraceIQ account."
              : "Enter your account email and we will send a secure recovery link."}
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-4 pt-5">
          {!configured && (
            <ErrorState
              title="Supabase Auth not configured"
              message="Add NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY to frontend/.env.local to enable password resets."
            />
          )}

          {error && <ErrorState title="Reset failed" message={error} />}

          {!isUpdateMode && sent ? (
            <div className="space-y-3 rounded-xl border border-[var(--success)]/30 bg-[var(--success-muted)] p-5 text-center">
              <CheckCircle2 className="mx-auto h-7 w-7 text-[var(--success)]" />
              <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                Recovery link sent
              </h3>
              <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
                If an account exists for{" "}
                <strong className="text-[var(--text-primary)]">{email}</strong>, a password
                reset email is on the way.
              </p>
            </div>
          ) : isUpdateMode ? (
            <form onSubmit={handleUpdatePassword} className="space-y-4">
              <Input
                label="New Password"
                type="password"
                placeholder="At least 8 characters"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                leftIcon={<Lock className="h-4 w-4" />}
                required
              />
              <Input
                label="Confirm New Password"
                type="password"
                placeholder="Repeat new password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                leftIcon={<Lock className="h-4 w-4" />}
                required
              />
              <Button
                type="submit"
                variant="primary"
                className="w-full"
                loading={submitting}
                disabled={!configured}
              >
                <KeyRound className="h-4 w-4" />
                Update Password
              </Button>
            </form>
          ) : (
            <form onSubmit={handleRequestReset} className="space-y-4">
              <Input
                label="Email Address"
                type="email"
                autoComplete="email"
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                leftIcon={<Mail className="h-4 w-4" />}
                required
              />
              <Button
                type="submit"
                variant="primary"
                className="w-full"
                loading={submitting}
                disabled={!configured}
              >
                Send Reset Link
              </Button>
            </form>
          )}
        </CardContent>

        <CardFooter className="justify-center text-xs text-[var(--text-secondary)]">
          <Link href="/login" className="font-medium text-[var(--accent)] hover:underline">
            Back to Sign In
          </Link>
        </CardFooter>
      </Card>
    </div>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={<SkeletonCard />}>
      <ResetPasswordInner />
    </Suspense>
  );
}
