"use client";

import { Bell, ChevronDown, Inbox, Layers, Play, Search, Sparkles, Zap } from "lucide-react";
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
  FadeIn,
  HoverLift,
  Input,
  Modal,
  ScaleIn,
  Select,
  SkeletonCard,
  SkeletonTable,
  SlideIn,
  StaggerGroup,
  StaggerItem,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  ThemeToggle,
  Tooltip,
} from "@/components/ui";
import { useBackendHealth } from "@/hooks/useBackendHealth";

const COLOR_SWATCHES = [
  { name: "Primary BG", hex: "#080B14", token: "--bg-canvas" },
  { name: "Secondary BG", hex: "#0D1220", token: "--bg-secondary" },
  { name: "Sidebar BG", hex: "#0A0F1A", token: "--bg-sidebar" },
  { name: "Card Surface", hex: "#111827", token: "--bg-surface" },
  { name: "Elevated", hex: "#172033", token: "--bg-elevated" },
  { name: "Primary Accent", hex: "#8B5CF6", token: "--accent" },
  { name: "Secondary Accent", hex: "#06B6D4", token: "--accent-secondary" },
  { name: "Success", hex: "#10B981", token: "--success" },
  { name: "Warning", hex: "#F59E0B", token: "--warning" },
  { name: "Error", hex: "#F43F5E", token: "--danger" },
  { name: "Primary Text", hex: "#F8FAFC", token: "--text-primary" },
  { name: "Secondary Text", hex: "#94A3B8", token: "--text-secondary" },
];

const RADIUS_TOKENS = [
  { label: "xs · 4px", cls: "rounded-sm" },
  { label: "sm · 6px", cls: "rounded-md" },
  { label: "md · 8px", cls: "rounded-lg" },
  { label: "lg · 12px", cls: "rounded-xl" },
  { label: "xl · 16px", cls: "rounded-2xl" },
  { label: "full", cls: "rounded-full" },
];

const SPACING_TOKENS = [4, 8, 12, 16, 24, 32, 48, 64];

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
  const [animKey, setAnimKey] = useState(0);

  const liveChartData = Object.entries(backend.systemStatus?.components ?? {})
    .filter(([, value]) => typeof value.latency_ms === "number" && value.latency_ms >= 0)
    .map(([name, value]) => ({
      name,
      value: Math.round(value.latency_ms ?? 0),
    }));

  return (
    <div className="space-y-12">
      {/* Header */}
      <FadeIn y={8}>
        <section className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--border-subtle)] pb-6">
          <div>
            <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--accent-secondary)]">
              Design System · Midnight Violet &amp; Cyan
            </p>
            <h2 className="mt-2 font-[var(--font-display)] text-3xl font-semibold tracking-tight sm:text-4xl">
              <span className="text-gradient-brand">TraceIQ UI Foundations</span>
            </h2>
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[var(--text-secondary)]">
              Token-driven surfaces, violet-to-cyan gradients, subtle glassmorphism, glowing focus
              states, and a reusable Framer Motion system inspired by Linear, Vercel, Stripe, and
              Raycast.
            </p>
          </div>
          <div className="flex items-center gap-2.5">
            <span className="text-xs text-[var(--text-muted)]">Theme</span>
            <Tooltip content="Switch dark / light theme">
              <ThemeToggle />
            </Tooltip>
          </div>
        </section>
      </FadeIn>

      {/* 1. Color Palette */}
      <section className="space-y-4">
        <div className="flex items-baseline justify-between gap-2">
          <h3 className="font-[var(--font-display)] text-base font-semibold text-[var(--text-primary)]">
            1. Color System
          </h3>
          <span className="font-mono text-[11px] text-[var(--text-muted)]">
            12 Semantic Tokens
          </span>
        </div>
        <StaggerGroup className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {COLOR_SWATCHES.map((swatch) => (
            <StaggerItem key={swatch.token}>
              <div className="group overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-[var(--shadow-card)] transition-all hover:border-[var(--accent-border)] hover:shadow-[var(--shadow-card-hover)]">
                <div
                  className="h-14 w-full border-b border-[var(--border-subtle)]"
                  style={{ backgroundColor: `var(${swatch.token})` }}
                />
                <div className="p-2.5">
                  <p className="text-xs font-medium text-[var(--text-primary)]">{swatch.name}</p>
                  <div className="mt-0.5 flex items-center justify-between gap-1 font-mono text-[10px] text-[var(--text-muted)]">
                    <span className="truncate">{swatch.hex}</span>
                  </div>
                </div>
              </div>
            </StaggerItem>
          ))}
        </StaggerGroup>
      </section>

      {/* 2. Gradient System & Glassmorphism */}
      <section className="space-y-4">
        <h3 className="font-[var(--font-display)] text-base font-semibold text-[var(--text-primary)]">
          2. Gradients, Glassmorphism &amp; Elevation
        </h3>
        <div className="grid gap-4 md:grid-cols-3">
          <div className="overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
            <div className="h-24 w-full bg-[image:var(--gradient-brand)]" />
            <div className="p-3.5">
              <p className="text-xs font-semibold text-[var(--text-primary)]">Brand Gradient</p>
              <p className="mt-0.5 font-mono text-[10px] text-[var(--text-muted)]">
                --gradient-brand (#8B5CF6 → #06B6D4)
              </p>
            </div>
          </div>

          <div className="relative overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-4">
            <div
              aria-hidden="true"
              className="absolute -left-6 -top-6 h-24 w-24 rounded-full bg-[var(--accent)]/40 blur-2xl"
            />
            <div
              aria-hidden="true"
              className="absolute -bottom-6 -right-6 h-24 w-24 rounded-full bg-[var(--accent-secondary)]/35 blur-2xl"
            />
            <div className="glass-surface relative flex h-full min-h-[112px] flex-col justify-center rounded-xl p-3.5">
              <p className="text-xs font-semibold text-[var(--text-primary)]">Glass Surface</p>
              <p className="mt-0.5 font-mono text-[10px] text-[var(--text-secondary)]">
                .glass-surface · 14px blur
              </p>
            </div>
          </div>

          <div className="flex flex-col justify-between gap-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 shadow-[var(--shadow-glow-accent)]">
            <div>
              <p className="text-xs font-semibold text-[var(--text-primary)]">Glow &amp; Elevation</p>
              <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                Soft layered drop shadows paired with violet and cyan ambient glow tokens.
              </p>
            </div>
            <div className="flex flex-wrap gap-2 font-mono text-[10px]">
              <span className="rounded-md bg-[var(--bg-elevated)] px-2 py-1 text-[var(--accent-hover)]">
                --shadow-glow-accent
              </span>
              <span className="rounded-md bg-[var(--bg-elevated)] px-2 py-1 text-[var(--accent-secondary)]">
                --shadow-glow-cyan
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* 3. Typography */}
      <section className="space-y-4">
        <h3 className="font-[var(--font-display)] text-base font-semibold text-[var(--text-primary)]">
          3. Typography
        </h3>
        <Card>
          <CardContent className="space-y-5">
            <div>
              <p className="font-mono text-[10px] uppercase tracking-wider text-[var(--accent-hover)]">
                Headings · Space Grotesk
              </p>
              <p className="mt-1 font-[var(--font-display)] text-3xl font-semibold tracking-tight text-[var(--text-primary)]">
                Precision retrieval for autonomous agents.
              </p>
            </div>
            <div className="border-t border-[var(--border-subtle)] pt-4">
              <p className="font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
                Body · Inter
              </p>
              <p className="mt-1 max-w-2xl text-sm leading-relaxed text-[var(--text-secondary)]">
                Balanced optical spacing and crisp legibility designed for dense developer tables,
                structured slices, and high-signal provenance readouts.
              </p>
            </div>
            <div className="border-t border-[var(--border-subtle)] pt-4">
              <p className="font-mono text-[10px] uppercase tracking-wider text-[var(--accent-secondary)]">
                Technical Text · JetBrains Mono
              </p>
              <code className="mt-1.5 inline-block rounded-lg border border-[var(--accent-secondary-border)] bg-[var(--accent-secondary-muted)] px-3 py-1.5 font-mono text-xs text-[var(--accent-secondary)]">
                POST /api/v1/open &#123; &quot;slice_id&quot;: &quot;table_001&quot; &#125;
              </code>
            </div>
          </CardContent>
        </Card>
      </section>

      {/* 4. Spacing, Borders & Radius */}
      <section className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>4. Spacing System (4px base grid)</CardTitle>
            <CardDescription>Consistent padding, gaps, and vertical rhythm.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {SPACING_TOKENS.map((px) => (
              <div key={px} className="flex items-center gap-3">
                <span className="w-12 font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
                  {px}px
                </span>
                <div
                  className="h-2.5 rounded-full bg-[image:var(--gradient-brand)]"
                  style={{ width: `${Math.min(px * 3.5, 240)}px` }}
                />
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>5. Border &amp; Radius System</CardTitle>
            <CardDescription>Translucent hairline borders with disciplined curves.</CardDescription>
          </CardHeader>
          <CardContent className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {RADIUS_TOKENS.map((r) => (
              <div
                key={r.label}
                className={`flex h-16 items-center justify-center border border-[var(--border-default)] bg-[var(--bg-secondary)] font-mono text-[11px] text-[var(--text-secondary)] transition-colors hover:border-[var(--accent-border)] ${r.cls}`}
              >
                {r.label}
              </div>
            ))}
          </CardContent>
        </Card>
      </section>

      {/* 6. Buttons */}
      <section className="space-y-4">
        <h3 className="font-[var(--font-display)] text-base font-semibold text-[var(--text-primary)]">
          6. Buttons &amp; Tactile Feedback
        </h3>
        <Card>
          <CardContent className="flex flex-wrap items-center gap-3">
            <Button variant="primary">
              <Sparkles className="h-3.5 w-3.5" />
              Primary Gradient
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
            <Tooltip content="Alerts">
              <Button variant="outline" size="icon" aria-label="Sample notification button">
                <Bell className="h-4 w-4" />
              </Button>
            </Tooltip>
          </CardContent>
        </Card>
      </section>

      {/* 7. Inputs, Selects & Dropdowns */}
      <section className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>7. Inputs (Glowing Focus States)</CardTitle>
            <CardDescription>Click inside to preview the violet focus ring.</CardDescription>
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
            <CardTitle>8. Selects, Dropdowns &amp; Tooltips</CardTitle>
            <CardDescription>Frosted glass menus and keyboard-accessible tooltips.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <Select
              label="Agent Role"
              value={role}
              onChange={(e) => setRole(e.target.value)}
              options={ROLE_OPTIONS}
              hint={`Selected role value: ${role}`}
            />
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Dropdown
                align="left"
                trigger={
                  <Button variant="secondary">
                    Actions
                    <ChevronDown className="h-3.5 w-3.5" />
                  </Button>
                }
              >
                <DropdownItem onClick={() => toast({ title: "Inspect selected", variant: "info" })}>
                  Inspect URL structure
                </DropdownItem>
                <DropdownItem
                  onClick={() => toast({ title: "Copied slice schema", variant: "success" })}
                >
                  Copy API schema
                </DropdownItem>
                <DropdownItem
                  destructive
                  onClick={() => toast({ title: "Revoke action triggered", variant: "warning" })}
                >
                  Revoke snapshot
                </DropdownItem>
              </Dropdown>

              <Tooltip content="Top tooltip · Glassmorphism" side="top">
                <Button variant="outline" size="sm">
                  Hover Tooltip
                </Button>
              </Tooltip>
              <Tooltip content="Right tooltip · Cyan accent" side="right">
                <Button variant="ghost" size="sm">
                  Right Tip
                </Button>
              </Tooltip>
            </div>
          </CardContent>
        </Card>
      </section>

      {/* 9. Framer Motion Playground */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-[var(--font-display)] text-base font-semibold text-[var(--text-primary)]">
              9. Animation Foundation (Framer Motion)
            </h3>
            <p className="text-xs text-[var(--text-secondary)]">
              Reusable Fade, Slide, Scale, Stagger, and Hover/Tap primitives respecting reduced
              motion.
            </p>
          </div>
          <Button variant="secondary" size="sm" onClick={() => setAnimKey((k) => k + 1)}>
            <Play className="h-3.5 w-3.5 text-[var(--accent-secondary)]" />
            Replay Transitions
          </Button>
        </div>

        <StaggerGroup key={animKey} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StaggerItem>
            <FadeIn>
              <HoverLift>
                <Card interactive className="h-full">
                  <CardContent className="space-y-2 p-4">
                    <Badge variant="accent">FadeIn</Badge>
                    <p className="text-xs font-medium text-[var(--text-primary)]">
                      Opacity Entrance
                    </p>
                    <p className="text-[11px] text-[var(--text-muted)]">
                      Crisp ease-out-expo reveal for content panels and sections.
                    </p>
                  </CardContent>
                </Card>
              </HoverLift>
            </FadeIn>
          </StaggerItem>

          <StaggerItem>
            <SlideIn direction="left" delay={0.05}>
              <HoverLift>
                <Card interactive className="h-full">
                  <CardContent className="space-y-2 p-4">
                    <Badge variant="cyan">SlideIn</Badge>
                    <p className="text-xs font-medium text-[var(--text-primary)]">
                      Directional Flow
                    </p>
                    <p className="text-[11px] text-[var(--text-muted)]">
                      Smooth directional motion for drawers, rails, and tabs.
                    </p>
                  </CardContent>
                </Card>
              </HoverLift>
            </SlideIn>
          </StaggerItem>

          <StaggerItem>
            <ScaleIn delay={0.1}>
              <HoverLift>
                <Card interactive className="h-full">
                  <CardContent className="space-y-2 p-4">
                    <Badge variant="success">ScaleIn</Badge>
                    <p className="text-xs font-medium text-[var(--text-primary)]">
                      Focused Pop
                    </p>
                    <p className="text-[11px] text-[var(--text-muted)]">
                      Spring-tuned scale transitions for modals and menus.
                    </p>
                  </CardContent>
                </Card>
              </HoverLift>
            </ScaleIn>
          </StaggerItem>

          <StaggerItem>
            <HoverLift>
              <Card interactive className="h-full">
                <CardContent className="space-y-2 p-4">
                  <Badge variant="warning">HoverLift</Badge>
                  <p className="text-xs font-medium text-[var(--text-primary)]">
                    Tactile Micro-Lift
                  </p>
                  <p className="text-[11px] text-[var(--text-muted)]">
                    Hover or press this card to feel spring feedback.
                  </p>
                </CardContent>
              </Card>
            </HoverLift>
          </StaggerItem>
        </StaggerGroup>
      </section>

      {/* 10. Badges, Cards & Tables */}
      <section className="space-y-4">
        <h3 className="font-[var(--font-display)] text-base font-semibold text-[var(--text-primary)]">
          10. Badges, Status Indicators, Cards &amp; Tables
        </h3>
        <div className="flex flex-wrap gap-2">
          <Badge variant="default">default</Badge>
          <Badge variant="accent" dot>
            violet accent
          </Badge>
          <Badge variant="cyan" dot>
            cyan secondary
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
          <Card interactive className="lg:col-span-1">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Layers className="h-4 w-4 text-[var(--accent)]" />
                Interactive Card
              </CardTitle>
              <CardDescription>Subtle hover glow and top highlight.</CardDescription>
            </CardHeader>
            <CardContent className="text-xs leading-relaxed text-[var(--text-secondary)]">
              Premium card surfaces pair hairline borders with smooth hover elevation and dark
              ambient contrast.
            </CardContent>
            <CardFooter>
              <Badge variant="cyan">Interactive</Badge>
              <span className="font-mono text-[10px] text-[var(--text-muted)]">v2.0</span>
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
                  <TableCell className="font-mono text-[var(--accent-hover)]">POST</TableCell>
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
                  <TableCell className="font-mono text-[var(--accent-hover)]">POST</TableCell>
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
                  <TableCell className="font-mono text-[var(--accent-hover)]">POST</TableCell>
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

      {/* 11. Modals & Notifications */}
      <section className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>11. Premium Modals</CardTitle>
            <CardDescription>Glassmorphic dialog with Framer Motion spring entrance.</CardDescription>
          </CardHeader>
          <CardContent>
            <Button variant="primary" onClick={() => setModalOpen(true)}>
              <Zap className="h-3.5 w-3.5" />
              Open Sample Modal
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>12. Toast Notifications</CardTitle>
            <CardDescription>Animated spring slide-in banners with accent rails.</CardDescription>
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
      <section className="space-y-4">
        <h3 className="font-[var(--font-display)] text-base font-semibold text-[var(--text-primary)]">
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

      {/* 14. Error States, Empty States & Charts */}
      <section className="space-y-4">
        <h3 className="font-[var(--font-display)] text-base font-semibold text-[var(--text-primary)]">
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
            title="Live Backend Latency"
            description="Violet-to-cyan gradient bars using TraceIQ theme tokens."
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
          TraceIQ refuses to silently reuse stale slice IDs after re-extraction. Callers passing
          an outdated <code className="font-mono text-[var(--accent-secondary)]">snapshot_id</code>{" "}
          or{" "}
          <code className="font-mono text-[var(--accent-secondary)]">expected_content_hash</code>{" "}
          receive an explicit HTTP 409 error.
        </p>
      </Modal>
    </div>
  );
}
