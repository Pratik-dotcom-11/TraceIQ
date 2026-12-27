"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { CheckCircle2, Lock, Mail, User, UserPlus } from "lucide-react";
import { useState, type FormEvent } from "react";
import { useAuth } from "@/components/providers/AuthProvider";
import { useToast } from "@/components/providers/ToastProvider";
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
  ErrorState,
  Input,
} from "@/components/ui";

export default function SignupPage() {
  const router = useRouter();
  const { configured, signUp } = useAuth();
  const { toast } = useToast();

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmationSent, setConfirmationSent] = useState(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);

    if (password.length < 8) {
      setError("Password must be at least 8 characters long.");
      return;
    }
    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setSubmitting(true);
    const result = await signUp(email.trim(), password, fullName.trim());
    setSubmitting(false);

    if (result.error) {
      setError(result.error);
      return;
    }

    if (result.requiresEmailConfirmation) {
      setConfirmationSent(true);
      return;
    }

    toast({ variant: "success", title: "Account created", description: "Welcome to TraceIQ." });
    router.replace("/dashboard");
  }

  return (
    <div className="mx-auto max-w-md py-8 sm:py-16">
      <Card>
        <CardHeader className="pb-2">
          <p className="text-xs font-medium text-[var(--accent)]">Create Account</p>
          <CardTitle className="mt-1 text-xl">Join TraceIQ</CardTitle>
          <CardDescription>
            Register to persist private searches, inspect history, and retrieved evidence
            protected by Row-Level Security.
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-4 pt-4">
          {!configured && (
            <ErrorState
              title="Supabase Auth not configured"
              message="Add NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY to frontend/.env.local to enable registration."
            />
          )}

          {confirmationSent ? (
            <div className="space-y-3 rounded-xl border border-[var(--success)]/25 bg-[var(--success-muted)] p-5 text-center">
              <CheckCircle2 className="mx-auto h-7 w-7 text-[var(--success)]" />
              <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                Check your inbox
              </h3>
              <p className="text-[13px] leading-relaxed text-[var(--text-secondary)]">
                We sent a confirmation link to{" "}
                <strong className="text-[var(--text-primary)]">{email}</strong>. Verify your email
                before signing in.
              </p>
              <Link href="/login" className="inline-block pt-1">
                <Button variant="secondary" size="sm">
                  Return to Sign In
                </Button>
              </Link>
            </div>
          ) : (
            <>
              {error && <ErrorState title="Registration failed" message={error} />}

              <form onSubmit={handleSubmit} className="space-y-4">
                <Input
                  label="Full Name"
                  placeholder="Ada Lovelace"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  leftIcon={<User className="h-4 w-4" />}
                />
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
                <Input
                  label="Password"
                  type="password"
                  autoComplete="new-password"
                  placeholder="At least 8 characters"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  leftIcon={<Lock className="h-4 w-4" />}
                  required
                />
                <Input
                  label="Confirm Password"
                  type="password"
                  autoComplete="new-password"
                  placeholder="Repeat your password"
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
                  {!submitting && <UserPlus className="h-4 w-4" />}
                  Create Account
                </Button>
              </form>
            </>
          )}
        </CardContent>

        <CardFooter className="justify-center gap-1.5 text-xs text-[var(--text-secondary)]">
          <span>Already have an account?</span>
          <Link href="/login" className="font-medium text-[var(--accent)] hover:underline">
            Sign in
          </Link>
        </CardFooter>
      </Card>
    </div>
  );
}
