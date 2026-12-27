"use client";

import { Bell, ChevronDown, Inbox, Search, Sparkles } from "lucide-react";
import { useState } from "react";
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
  ChartCard,
  Dropdown,
  DropdownItem,
  EmptyState,
  ErrorState,
  Input,
  Modal,
  Select,
  SkeletonCard,
  SkeletonTable,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  ThemeToggle,
} from "@/components/ui";
import { useBackendHealth } from "@/hooks/useBackendHealth";

const COLOR_SWATCHES = [
  { name: "Canvas", token: "--bg-canvas" },
  { name: "Sidebar", token: "--bg-sidebar" },
  { name: "Surface", token: "--bg-surface" },
  { name: "Subtle", token: "--bg-subtle" },
  { name: "Accent", token: "--accent" },
  { name: "Success", token: "--success" },
  { name: "Warning", token: "--warning" },
  { name: "Danger", token: "--danger" },
  { name: "Info", token: "--info" },
];

const RADIUS_TOKENS = [
  { label: "sm · 6px", cls: "rounded-sm" },
  { label: "md · 8px", cls: "rounded-md" },
  { label: "lg · 12px", cls: "rounded-lg" },
  { label: "xl · 16px", cls: "rounded-xl" },
  { label: "full", cls: "rounded-full" },
];

const SPACING_TOKENS = [4, 8, 12, 16, 24, 32, 48];

const ROLE_OPTIONS = [
  { value: "research_agent", label: "Research Agent" },
  { value: "coding_agent", label: "Coding Agent" },
  { value: "business_agent", label: "Business Agent" },
  { value: "news_agent", label: "News Agent" },
  { value: "academic_agent", label: "Academic Agent" },
  { value: "general_agent", label: "General Agent" },
];

export default function DesignSystemPage() {
  const { toast } = useToast();
  const backend = useBackendHealth();
  const [modalOpen, setModalOpen] = useState(false);
  const [role, setRole] = useState("research_agent");
  const [sampleInput, setSampleInput] = useState("");

  const liveChartData = Object.entries(backend.systemStatus?.components ?? {})
    .filter(([, value]) => typeof value.latency_ms === "number" && value.latency_ms >= 0)
    .map(([name, value]) => ({
      name,
      value: Math.round(value.latency_ms ?? 0),
    }));

  return (
    <div className="space-y-10">
      {/* Header */}
      <section className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--border-subtle)] pb-6">
        <div>
          <p className="font-mono text-[11px] font-medium uppercase tracking-[0.14em] text-[var(--accent)]">
            Design System · 14 Foundations
          </p>
          <h2 className="mt-2 font-[var(--font-display)] text-2xl font-semibold tracking-tight text-[var(--text-primary)] sm:text-3xl">
            TraceIQ UI Foundations
          </h2>
          <p className="mt-1.5 max-w-2xl text-sm text-[var(--text-secondary)]">
            Reusable CSS-token-driven components supporting both dark (default) and light
            themes with accessible focus states, keyboard support, and reduced-motion respect.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs text-[var(--text-muted)]">Toggle theme</span>
          <ThemeToggle />
        </div>
      </section>

      {/* 1. Color Palette */}
      <section className="space-y-3">
        <h3 className="text-sm font-semibold text-[var(--text-primary)]">1. Color Palette</h3>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {COLOR_SWATCHES.map((swatch) => (
            <div
              key={swatch.token}
              className="overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
            >
              <div
                className="h-14 w-full border-b border-[var(--border-subtle)]"
                style={{ backgroundColor: `var(${swatch.token})` }}
              />
              <div className="p-2.5">
                <p className="text-xs font-medium text-[var(--text-primary)]">{swatch.name}</p>
                <code className="font-mono text-[10px] text-[var(--text-muted)]">
                  {swatch.token}
                </code>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 2. Typography */}
      <section className="space-y-3">
        <h3 className="text-sm font-semibold text-[var(--text-primary)]">2. Typography</h3>
        <Card>
          <CardContent className="space-y-4">
            <div>
              <p className="font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
                Display · Plus Jakarta Sans 600
              </p>
              <p className="font-[var(--font-display)] text-3xl font-semibold tracking-tight text-[var(--text-primary)]">
                Precision retrieval for autonomous agents.
              </p>
            </div>
            <div>
              <p className="font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
                Body · DM Sans 400
              </p>
              <p className="max-w-2xl text-sm leading-relaxed text-[var(--text-secondary)]">
                Clean, calm typographic hierarchy designed for dense developer tables,
                structured slices, and high-signal provenance readouts.
              </p>
            </div>
            <div>
              <p className="font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
                Code / Data · JetBrains Mono
              </p>
              <code className="inline-block rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3 py-1.5 font-mono text-xs text-[var(--accent)]">
                POST /api/v1/open &#123; &quot;slice_id&quot;: &quot;table_001&quot; &#125;
              </code>
            </div>
          </CardContent>
        </Card>
      </section>

      {/* 3 & 4. Spacing, Borders & Radius */}
      <section className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>3. Spacing System (4px grid)</CardTitle>
            <CardDescription>Consistent padding, gaps, and section rhythm.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {SPACING_TOKENS.map((px) => (
              <div key={px} className="flex items-center gap-3">
                <span className="w-12 font-mono text-[11px] text-[var(--text-muted)]">
                  {px}px
                </span>
                <div
                  className="h-3 rounded-sm bg-[var(--accent)]/80"
                  style={{ width: `${Math.min(px * 4, 240)}px` }}
                />
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>4. Border &amp; Radius System</CardTitle>
            <CardDescription>Hairline borders with calm, predictable rounding.</CardDescription>
          </CardHeader>
          <CardContent className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {RADIUS_TOKENS.map((r) => (
              <div
                key={r.label}
                className={`flex h-16 items-center justify-center border border-[var(--border-default)] bg-[var(--bg-subtle)] font-mono text-[11px] text-[var(--text-secondary)] ${r.cls}`}
              >
                {r.label}
              </div>
            ))}
          </CardContent>
        </Card>
      </section>

      {/* 5. Buttons */}
      <section className="space-y-3">
        <h3 className="text-sm font-semibold text-[var(--text-primary)]">5. Buttons</h3>
        <Card>
          <CardContent className="flex flex-wrap items-center gap-3">
            <Button variant="primary">
              <Sparkles className="h-3.5 w-3.5" />
              Primary
            </Button>
            <Button variant="secondary">Secondary</Button>
            <Button variant="outline">Outline</Button>
            <Button variant="ghost">Ghost</Button>
            <Button variant="danger">Danger</Button>
            <Button variant="primary" loading>
              Loading
            </Button>
            <Button variant="secondary" disabled>
              Disabled
            </Button>
            <Button variant="secondary" size="sm">
              Small
            </Button>
            <Button variant="secondary" size="lg">
              Large
            </Button>
            <Button variant="outline" size="icon" aria-label="Sample notification button">
              <Bell className="h-4 w-4" />
            </Button>
          </CardContent>
        </Card>
      </section>

      {/* 6 & 7. Inputs & Dropdowns */}
      <section className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>6. Input Fields</CardTitle>
            <CardDescription>Labels, leading icons, helper text, and error states.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <Input
              label="Target URL"
              placeholder="https://example.com/report"
              value={sampleInput}
              onChange={(e) => setSampleInput(e.target.value)}
              leftIcon={<Search className="h-3.5 w-3.5" />}
              hint="Validated as HTTP/HTTPS before sending to backend."
            />
            <Input
              label="Slice ID (error example)"
              defaultValue="../invalid"
              error="Expected lowercase letters, digits, and underscores (e.g., table_001)."
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>7. Selects &amp; Dropdowns</CardTitle>
            <CardDescription>Form selects and keyboard-accessible action menus.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <Select
              label="Agent Role"
              value={role}
              onChange={(e) => setRole(e.target.value)}
              options={ROLE_OPTIONS}
              hint={`Selected role value: ${role}`}
            />
            <div>
              <p className="mb-1.5 text-xs font-medium text-[var(--text-secondary)]">
                Action Dropdown
              </p>
              <Dropdown
                align="left"
                trigger={
                  <Button variant="secondary">
                    Actions
                    <ChevronDown className="h-3.5 w-3.5" />
                  </Button>
                }
              >
                <DropdownItem
                  onClick={() =>
                    toast({ title: "Inspect selected", variant: "info" })
                  }
                >
                  Inspect URL structure
                </DropdownItem>
                <DropdownItem
                  onClick={() =>
                    toast({ title: "Copied slice schema", variant: "success" })
                  }
                >
                  Copy API schema
                </DropdownItem>
                <DropdownItem
                  destructive
                  onClick={() =>
                    toast({ title: "Revoke action triggered", variant: "warning" })
                  }
                >
                  Revoke snapshot
                </DropdownItem>
              </Dropdown>
            </div>
          </CardContent>
        </Card>
      </section>

      {/* 8, 9, 10. Cards, Tables, Badges */}
      <section className="space-y-4">
        <h3 className="text-sm font-semibold text-[var(--text-primary)]">
          8. Cards, 9. Tables &amp; 10. Badges
        </h3>
        <div className="flex flex-wrap gap-2">
          <Badge variant="default">default</Badge>
          <Badge variant="accent" dot>
            accent
          </Badge>
          <Badge variant="success" dot pulse>
            online
          </Badge>
          <Badge variant="warning" dot>
            degraded
          </Badge>
          <Badge variant="danger" dot>
            blocked
          </Badge>
          <Badge variant="outline">outline</Badge>
        </div>

        <div className="grid gap-4 lg:grid-cols-3">
          <Card className="lg:col-span-1">
            <CardHeader>
              <CardTitle>Surface Card</CardTitle>
              <CardDescription>Header, content, and footer composition.</CardDescription>
            </CardHeader>
            <CardContent className="text-xs leading-relaxed text-[var(--text-secondary)]">
              Cards share hairline borders, subtle inner top highlight, and consistent
              padding across dark and light modes.
            </CardContent>
            <CardFooter>
              <Badge variant="outline">Reusable</Badge>
              <span className="font-mono text-[10px] text-[var(--text-muted)]">v1</span>
            </CardFooter>
          </Card>

          <div className="lg:col-span-2">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Endpoint</TableHead>
                  <TableHead>Method</TableHead>
                  <TableHead>Purpose</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                <TableRow>
                  <TableCell className="font-mono text-[var(--text-primary)]">
                    /api/v1/find
                  </TableCell>
                  <TableCell className="font-mono">POST</TableCell>
                  <TableCell>Ranked web source discovery</TableCell>
                  <TableCell>
                    <Badge variant="success" dot>
                      ready
                    </Badge>
                  </TableCell>
                </TableRow>
                <TableRow>
                  <TableCell className="font-mono text-[var(--text-primary)]">
                    /api/v1/inspect
                  </TableCell>
                  <TableCell className="font-mono">POST</TableCell>
                  <TableCell>Structure &amp; slice extraction</TableCell>
                  <TableCell>
                    <Badge variant="success" dot>
                      ready
                    </Badge>
                  </TableCell>
                </TableRow>
                <TableRow>
                  <TableCell className="font-mono text-[var(--text-primary)]">
                    /api/v1/open
                  </TableCell>
                  <TableCell className="font-mono">POST</TableCell>
                  <TableCell>Exact slice retrieval</TableCell>
                  <TableCell>
                    <Badge variant="success" dot>
                      ready
                    </Badge>
                  </TableCell>
                </TableRow>
              </TableBody>
            </Table>
          </div>
        </div>
      </section>

      {/* 11 & 12. Modals & Toasts */}
      <section className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>11. Modals</CardTitle>
            <CardDescription>Accessible dialog with Escape &amp; backdrop dismissal.</CardDescription>
          </CardHeader>
          <CardContent>
            <Button variant="primary" onClick={() => setModalOpen(true)}>
              Open Sample Modal
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>12. Toast Notifications</CardTitle>
            <CardDescription>Auto-dismissing polite ARIA status banners.</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-2">
            <Button
              size="sm"
              variant="secondary"
              onClick={() =>
                toast({
                  variant: "info",
                  title: "Snapshot cached",
                  description: "Inspect result stored with TTL.",
                })
              }
            >
              Info
            </Button>
            <Button
              size="sm"
              variant="secondary"
              onClick={() =>
                toast({
                  variant: "success",
                  title: "Slice retrieved",
                  description: "Returned table_001 with provenance.",
                })
              }
            >
              Success
            </Button>
            <Button
              size="sm"
              variant="secondary"
              onClick={() =>
                toast({
                  variant: "warning",
                  title: "Snapshot expired",
                  description: "Re-run INSPECT to refresh slice IDs.",
                })
              }
            >
              Warning
            </Button>
            <Button
              size="sm"
              variant="danger"
              onClick={() =>
                toast({
                  variant: "error",
                  title: "URL blocked by SSRF guard",
                  description: "Private or loopback addresses are rejected.",
                })
              }
            >
              Error
            </Button>
          </CardContent>
        </Card>
      </section>

      {/* 13. Loading Skeletons */}
      <section className="space-y-3">
        <h3 className="text-sm font-semibold text-[var(--text-primary)]">
          13. Loading Skeletons
        </h3>
        <div className="grid gap-4 md:grid-cols-2">
          <div className="grid gap-4 sm:grid-cols-2">
            <SkeletonCard />
            <SkeletonCard />
          </div>
          <SkeletonTable rows={3} />
        </div>
      </section>

      {/* 14. Error States, Empty States & Chart Component */}
      <section className="space-y-4">
        <h3 className="text-sm font-semibold text-[var(--text-primary)]">
          14. Error States, Empty States &amp; Charts
        </h3>
        <ErrorState
          title="Snapshot expired"
          message="The inspected snapshot for this URL has expired. Re-run POST /api/v1/inspect to obtain fresh slice IDs."
          requestId="req_example_trace_01"
          onRetry={() => toast({ variant: "info", title: "Retry callback fired" })}
        />
        <div className="grid gap-4 lg:grid-cols-2">
          <EmptyState
            icon={Inbox}
            title="No benchmark runs recorded"
            description="Run an evaluation suite to compare retrieval accuracy, latency, and token savings against full-page HTML."
            action={
              <Button
                variant="secondary"
                size="sm"
                onClick={() => toast({ variant: "info", title: "Ready for benchmark runs" })}
              >
                Learn more
              </Button>
            }
          />
          <ChartCard
            title="ChartCard Component (Live Backend Latency)"
            description="Recharts container styled with TraceIQ theme tokens."
            data={liveChartData}
            unit="ms"
            emptyLabel="Start FastAPI with configured services to populate live bars."
          />
        </div>
      </section>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Confirm Snapshot Refresh"
        description="Re-running INSPECT replaces cached slice IDs if the webpage content hash changed."
        footer={
          <>
            <Button variant="ghost" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              onClick={() => {
                setModalOpen(false);
                toast({ variant: "success", title: "Modal action confirmed" });
              }}
            >
              Confirm
            </Button>
          </>
        }
      >
        <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
          TraceIQ refuses to silently reuse stale slice IDs after re-extraction. Callers
          passing an outdated <code className="font-mono text-[var(--accent)]">snapshot_id</code>{" "}
          or <code className="font-mono text-[var(--accent)]">expected_content_hash</code>{" "}
          receive an explicit HTTP 409 error.
        </p>
      </Modal>
    </div>
  );
}
