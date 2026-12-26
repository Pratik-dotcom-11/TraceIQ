"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Lock, LogIn, Mail } from "lucide-react";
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

function safeNextPath(raw: string | null): string {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//")) {
    return "/dashboard";
  }
  return raw;
}

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { configured, signIn } = useAuth();
  const { toast } = useToast();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    if (!email.trim() || !password) {
      setError("Please enter both your email and password.");
      return;
    }

    setSubmitting(true);
    const result = await signIn(email.trim(), password);
    setSubmitting(false);

    if (result.error) {
      setError(result.error);
      return;
    }

    toast({ variant: "success", title: "Signed in", description: `Welcome back, ${email.trim()}.` });
    router.replace(safeNextPath(searchParams.get("next")));
  }

  return (
    <div className="mx-auto max-w-md py-6 sm:py-12">
      <Card>
        <CardHeader>
          <Badge variant="accent" dot className="w-fit">
            Supabase Auth
          </Badge>
          <CardTitle className="mt-2 text-xl">Sign in to TraceIQ</CardTitle>
          <CardDescription>
            Access your protected dashboard, private search history, and saved evidence.
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-4 pt-5">
          {!configured && (
            <ErrorState
              title="Supabase Auth not configured"
              message="Add NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY to frontend/.env.local to enable login."
            />
          )}

          {error && <ErrorState title="Sign in failed" message={error} />}

          <form onSubmit={handleSubmit} className="space-y-4">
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
              autoComplete="current-password"
              placeholder="Enter your password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              leftIcon={<Lock className="h-4 w-4" />}
              required
            />

            <div className="flex items-center justify-end">
              <Link
                href="/reset-password"
                className="text-xs font-medium text-[var(--accent)] hover:underline"
              >
                Forgot password?
              </Link>
            </div>

            <Button
              type="submit"
              variant="primary"
              className="w-full"
              loading={submitting}
              disabled={!configured}
            >
              {!submitting && <LogIn className="h-4 w-4" />}
              Sign In
            </Button>
          </form>
        </CardContent>

        <CardFooter className="justify-center text-xs text-[var(--text-secondary)]">
          <span>Don&apos;t have an account?</span>
          <Link href="/signup" className="font-medium text-[var(--accent)] hover:underline">
            Create one
          </Link>
        </CardFooter>
      </Card>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<SkeletonCard />}>
      <LoginForm />
    </Suspense>
  );
}
