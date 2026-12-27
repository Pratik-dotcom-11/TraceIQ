"use client";

import Link from "next/link";
import {
  KeyRound,
  LogOut,
  Palette,
  Save,
  ShieldCheck,
  User,
} from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import { useAuth } from "@/components/providers/AuthProvider";
import { useTheme } from "@/components/providers/ThemeProvider";
import { useToast } from "@/components/providers/ToastProvider";
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  ErrorState,
  Input,
  ThemeToggle,
} from "@/components/ui";
import { ApiClientError, DISPLAY_API_BASE_URL, updateMyProfile } from "@/lib/api";
import { formatTimestamp } from "@/lib/utils";

export default function SettingsPage() {
  const { theme } = useTheme();
  const { toast } = useToast();
  const {
    configured: supabaseReady,
    user,
    profile,
    accessToken,
    updatePassword,
    refreshProfile,
    signOut,
  } = useAuth();

  const [fullName, setFullName] = useState("");
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);

  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [savingPassword, setSavingPassword] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);

  useEffect(() => {
    setFullName(profile?.full_name ?? "");
  }, [profile?.full_name]);

  async function handleSaveProfile(event: FormEvent) {
    event.preventDefault();
    if (!accessToken) return;
    setProfileError(null);
    setSavingProfile(true);
    try {
      await updateMyProfile(accessToken, fullName.trim() || null);
      await refreshProfile();
      toast({ variant: "success", title: "Profile updated" });
    } catch (err) {
      setProfileError(
        err instanceof ApiClientError
          ? err.message
          : "Unable to update profile.",
      );
    } finally {
      setSavingProfile(false);
    }
  }

  async function handleUpdatePassword(event: FormEvent) {
    event.preventDefault();
    setPasswordError(null);
    if (newPassword.length < 8) {
      setPasswordError("Password must be at least 8 characters.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError("Passwords do not match.");
      return;
    }
    setSavingPassword(true);
    const result = await updatePassword(newPassword);
    setSavingPassword(false);
    if (result.error) {
      setPasswordError(result.error);
      return;
    }
    setNewPassword("");
    setConfirmPassword("");
    toast({ variant: "success", title: "Password updated" });
  }

  return (
    <ProtectedRoute>
      <div className="space-y-6">
        <div>
          <p className="text-xs font-medium text-[var(--accent)]">Account &amp; workspace</p>
          <h2 className="mt-1.5 font-[var(--font-display)] text-2xl font-semibold tracking-[-0.025em] text-[var(--text-primary)]">
            Account Settings
          </h2>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Manage your authenticated profile, password, theme, and session. API keys and Supabase
            secret keys are never stored in browser code or database tables.
          </p>
        </div>

        {/* Account Profile */}
        {user && (
          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <div className="flex items-center gap-2">
                  <User className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" />
                  <CardTitle>Profile</CardTitle>
                </div>
                <CardDescription>
                  Linked 1:1 to your verified Supabase Auth account (RLS owner-only).
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4 pt-4">
                {profileError && (
                  <ErrorState title="Update failed" message={profileError} />
                )}
                <div className="space-y-1 text-xs">
                  <p className="text-[var(--text-muted)]">Email</p>
                  <p className="text-[13px] font-medium text-[var(--text-primary)]">{user.email}</p>
                </div>
                <div className="space-y-1 text-xs">
                  <p className="text-[var(--text-muted)]">User ID (verified from JWT)</p>
                  <p className="truncate font-mono text-[11px] text-[var(--text-secondary)] tabular-nums">
                    {user.id}
                  </p>
                </div>
                {profile?.created_at && (
                  <div className="space-y-1 text-xs">
                    <p className="text-[var(--text-muted)]">Member Since</p>
                    <p className="font-mono text-[11px] text-[var(--text-secondary)] tabular-nums">
                      {formatTimestamp(profile.created_at)}
                    </p>
                  </div>
                )}

                <form
                  onSubmit={handleSaveProfile}
                  className="space-y-3 border-t border-[var(--border-subtle)] pt-4"
                >
                  <Input
                    label="Full Name"
                    placeholder="Your display name"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                  />
                  <div className="flex flex-wrap items-center gap-2">
                    <Button type="submit" variant="primary" size="sm" loading={savingProfile}>
                      {!savingProfile && <Save className="h-3.5 w-3.5" />}
                      Save Profile
                    </Button>
                    <Button
                      type="button"
                      variant="danger"
                      size="sm"
                      onClick={() => void signOut()}
                    >
                      <LogOut className="h-3.5 w-3.5" />
                      Sign Out
                    </Button>
                  </div>
                </form>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <div className="flex items-center gap-2">
                  <KeyRound className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" />
                  <CardTitle>Change Password</CardTitle>
                </div>
                <CardDescription>
                  Updates your password directly via Supabase Auth.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4 pt-4">
                {passwordError && (
                  <ErrorState title="Password update failed" message={passwordError} />
                )}
                <form onSubmit={handleUpdatePassword} className="space-y-3">
                  <Input
                    label="New Password"
                    type="password"
                    autoComplete="new-password"
                    placeholder="At least 8 characters"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    required
                  />
                  <Input
                    label="Confirm New Password"
                    type="password"
                    autoComplete="new-password"
                    placeholder="Repeat password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    required
                  />
                  <Button type="submit" variant="secondary" size="sm" loading={savingPassword}>
                    Update Password
                  </Button>
                </form>
              </CardContent>
            </Card>
          </div>
        )}

        {!user && supabaseReady && (
          <Card>
            <CardContent className="flex flex-wrap items-center justify-between gap-3 p-5">
              <p className="text-[13px] text-[var(--text-secondary)]">
                Sign in to manage your profile and password.
              </p>
              <Link href="/login?next=/settings">
                <Button variant="primary" size="sm">
                  Sign In
                </Button>
              </Link>
            </CardContent>
          </Card>
        )}

        {/* Appearance & Environment */}
        <div className="grid gap-4 md:grid-cols-2">
          <Card>
            <CardHeader>
              <div className="flex items-center gap-2">
                <Palette className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" />
                <CardTitle>Appearance</CardTitle>
              </div>
              <CardDescription>
                Dark theme is default. Choice persists locally in your browser.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex items-center justify-between pt-4">
              <span className="text-[13px] text-[var(--text-secondary)]">
                Active theme:{" "}
                <code className="font-mono text-xs font-medium text-[var(--text-primary)] capitalize">
                  {theme}
                </code>
              </span>
              <ThemeToggle />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-[var(--success)]" aria-hidden="true" />
                <CardTitle>Environment Readiness</CardTitle>
              </div>
              <CardDescription>
                Public frontend connection status (zero secrets exposed).
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 pt-4 text-xs">
              <div className="flex items-center justify-between gap-3">
                <span className="text-[var(--text-secondary)]">Backend API URL</span>
                <code className="truncate font-mono text-[11px] text-[var(--text-primary)]">
                  {DISPLAY_API_BASE_URL}
                </code>
              </div>
              <div className="flex items-center justify-between gap-3 border-t border-[var(--border-subtle)] pt-3">
                <span className="text-[var(--text-secondary)]">Supabase Auth</span>
                <span
                  className={`font-medium ${
                    supabaseReady ? "text-[var(--success)]" : "text-[var(--text-muted)]"
                  }`}
                >
                  {supabaseReady ? "Configured" : "Pending env"}
                </span>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </ProtectedRoute>
  );
}
