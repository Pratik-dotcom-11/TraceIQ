"use client";

import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import {
  ArrowDown,
  ArrowRight,
  BarChart3,
  CheckCircle2,
  Compass,
  Database,
  FileCode2,
  Layers,
  Lock,
  Menu,
  Search,
  ShieldCheck,
  Sparkles,
  Table2,
  Terminal,
  X,
  Zap,
} from "lucide-react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { AmbientBackdrop } from "@/components/landing/AmbientBackdrop";
import { OrbFallback } from "@/components/landing/IntelligenceOrbCanvas";
import { InteractiveProductPreview } from "@/components/landing/InteractiveProductPreview";
import {
  AnimatedGradientBorder,
  Badge,
  Button,
  Card,
  DepthSurface,
  FloatingElement,
  Magnetic,
  ThemeToggle,
} from "@/components/ui";
import { useBackendHealth } from "@/hooks/useBackendHealth";

gsap.registerPlugin(ScrollTrigger);

const IntelligenceOrbCanvas = dynamic(
  () =>
    import("@/components/landing/IntelligenceOrbCanvas").then(
      (mod) => mod.IntelligenceOrbCanvas,
    ),
  {
    ssr: false,
    loading: () => <OrbFallback />,
  },
);

const WORKFLOW_STEPS = [
  {
    step: "01",
    label: "FIND",
    endpoint: "POST /api/v1/find",
    href: "/search",
    icon: Search,
    title: "Discover & rank authoritative sources",
    description:
      "Gemini interprets intent while Tavily discovers live web candidates. Transparent server-side scoring weighs trust, relevance, freshness, and date verification.",
    meta: "Ranked URLs · score breakdown",
  },
  {
    step: "02",
    label: "INSPECT",
    endpoint: "POST /api/v1/inspect",
    href: "/inspect",
    icon: Layers,
    title: "Map structure without dumping HTML",
    description:
      "An SSRF-hardened fetcher and BeautifulSoup extractor outline headings, relevant paragraphs, tables, and chart indicators — returning stable slice_id handles.",
    meta: "Outline · slice_id index",
  },
  {
    step: "03",
    label: "OPEN",
    endpoint: "POST /api/v1/open",
    href: "/open",
    icon: FileCode2,
    title: "Extract exact hash-verified evidence",
    description:
      "Validates snapshot TTL and SHA-256 content integrity before delivering only the targeted section, table, or chart dataset with full source attribution.",
    meta: "Exact slice · SHA-256 provenance",
  },
];

const AGENT_ROLES = [
  { name: "research_agent", focus: "Primary papers, docs & official sources" },
  { name: "coding_agent", focus: "Specifications, SDK references & APIs" },
  { name: "business_agent", focus: "Filings, benchmarks & vendor disclosures" },
  { name: "news_agent", focus: "Time-sensitive coverage & verified dates" },
  { name: "academic_agent", focus: "Preprints, journals & institutional data" },
  { name: "general_agent", focus: "Balanced everyday discovery & synthesis" },
];

const INVESTIGATION_PILLARS = [
  {
    title: "SSRF-hardened fetching",
    detail:
      "Blocks private IP ranges, loopback hosts, metadata endpoints, invalid schemes, oversized responses, and disallowed robots.txt paths before parsing.",
  },
  {
    title: "Header-preserving table extraction",
    detail:
      "Retains exact HTML column headers, captions, and row alignment — distinguishing header-only empty tables from unavailable extractions.",
  },
  {
    title: "Honest chart intelligence",
    detail:
      "Extracts embedded JSON series with labels and units. Client-rendered canvas or raster charts without static data are flagged unavailable, never fabricated.",
  },
  {
    title: "Snapshot & SHA-256 integrity",
    detail:
      "Binds every addressable slice to a canonical URL, TTL expiration, and content hash. Stale or drifted snapshots return explicit HTTP 409 conflicts.",
  },
];

const CAPABILITIES = [
  {
    icon: ShieldCheck,
    title: "Transparent trust scoring",
    description:
      "Trust, relevance, freshness, and date-verification scores are computed strictly on the backend — never altered or invented in the browser.",
  },
  {
    icon: Lock,
    title: "Security-first retrieval",
    description:
      "API credentials stay server-side while request size limits, timeouts, rate limiting, and SSRF validation guard every inbound request.",
  },
  {
    icon: Table2,
    title: "Structured table slices",
    description:
      "Agents read clean columns and rows instead of parsing broken nested HTML markup or overflowing context windows.",
  },
  {
    icon: BarChart3,
    title: "Zero fabricated data",
    description:
      "Missing dates, degraded providers, and unparseable charts are surfaced openly with explicit status flags.",
  },
  {
    icon: Zap,
    title: "Built-in benchmarking",
    description:
      "Evaluate retrieval accuracy, latency, and token efficiency against full-page HTML baselines right inside the Benchmarks console.",
  },
  {
    icon: Database,
    title: "Supabase PostgreSQL + RLS",
    description:
      "7-table schema with owner-only Row-Level Security, least-privilege grants, cascading foreign keys, and append-only retrieval logs.",
  },
];

const FOOTER_COLUMNS = [
  {
    heading: "Pipeline",
    links: [
      { label: "Live Search (Find)", href: "/search" },
      { label: "Webpage Inspector", href: "/inspect" },
      { label: "Evidence Viewer (Open)", href: "/open" },
      { label: "API Playground", href: "/playground" },
    ],
  },
  {
    heading: "Workspace",
    links: [
      { label: "Dashboard", href: "/dashboard" },
      { label: "Retrieval History", href: "/history" },
      { label: "Benchmarks", href: "/benchmarks" },
      { label: "Account Settings", href: "/settings" },
    ],
  },
  {
    heading: "Platform",
    links: [
      { label: "Design System", href: "/design-system" },
      { label: "Sign In", href: "/login" },
      { label: "Create Account", href: "/signup" },
      { label: "Reset Password", href: "/reset-password" },
    ],
  },
];

function TraceIQLogoMark() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id="landingLogoGrad" x1="2" y1="2" x2="22" y2="22" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#8B5CF6" />
          <stop offset="100%" stopColor="#06B6D4" />
        </linearGradient>
      </defs>
      <rect x="3" y="3" width="7" height="7" rx="1.5" stroke="url(#landingLogoGrad)" strokeWidth="1.85" />
      <rect x="14" y="3" width="7" height="7" rx="1.5" stroke="url(#landingLogoGrad)" strokeOpacity="0.55" strokeWidth="1.75" />
      <rect x="3" y="14" width="7" height="7" rx="1.5" stroke="url(#landingLogoGrad)" strokeOpacity="0.55" strokeWidth="1.75" />
      <path d="M14 17.5h7M17.5 14v7" stroke="url(#landingLogoGrad)" strokeWidth="1.85" strokeLinecap="round" />
    </svg>
  );
}

export function LandingExperience() {
  const rootRef = useRef<HTMLDivElement>(null);
  const [scrolled, setScrolled] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const backend = useBackendHealth();

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 36);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMobileMenuOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mobileMenuOpen]);

  useEffect(() => {
    const prefersReduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (prefersReduced || !rootRef.current) return;

    const isMobileViewport = window.matchMedia("(max-width: 767px)").matches;
    ScrollTrigger.config({ ignoreMobileResize: true });

    const ctx = gsap.context(() => {
      // Hero entrance choreography
      const heroTl = gsap.timeline({ defaults: { ease: "power3.out" } });
      heroTl
        .from("[data-hero-reveal]", {
          y: 24,
          opacity: 0,
          duration: 0.85,
          stagger: 0.085,
          clearProps: "transform",
        })
        .from(
          "[data-hero-orb]",
          {
            scale: 0.91,
            opacity: 0,
            duration: 1.1,
            ease: "power2.out",
            clearProps: "transform",
          },
          "-=0.65",
        )
        .from(
          "[data-hero-float]",
          {
            scale: 0.85,
            opacity: 0,
            duration: 0.7,
            stagger: 0.1,
            clearProps: "transform",
          },
          "-=0.6",
        );

      // Weightless vertical pulse on scroll indicator arrow
      gsap.to("[data-scroll-cue]", {
        y: 5,
        duration: 1.45,
        repeat: -1,
        yoyo: true,
        ease: "sine.inOut",
      });

      // Subtle parallax on hero orb while scrolling out of hero (desktop/tablet only)
      if (!isMobileViewport) {
        gsap.to("[data-hero-orb]", {
          yPercent: 12,
          ease: "none",
          scrollTrigger: {
            trigger: "[data-hero-section]",
            start: "top top",
            end: "bottom top",
            scrub: true,
          },
        });
      }

      // Pipeline beam draw on scroll
      gsap.from("[data-workflow-beam]", {
        scaleX: 0,
        transformOrigin: "left center",
        duration: 1.0,
        ease: "power3.out",
        scrollTrigger: {
          trigger: "[data-workflow-beam]",
          start: "top 86%",
          once: true,
        },
      });

      // Generic section reveal animations
      gsap.utils.toArray<HTMLElement>("[data-scroll-section]").forEach((section) => {
        gsap.from(section, {
          y: 30,
          opacity: 0,
          duration: 0.75,
          ease: "power3.out",
          clearProps: "transform",
          scrollTrigger: {
            trigger: section,
            start: "top 84%",
            once: true,
          },
        });
      });

      // Staggered cards inside reveal groups
      gsap.utils.toArray<HTMLElement>("[data-stagger-group]").forEach((group) => {
        const items = group.querySelectorAll("[data-stagger-item]");
        if (items.length === 0) return;
        gsap.from(items, {
          y: 22,
          opacity: 0,
          duration: 0.65,
          stagger: 0.08,
          ease: "power3.out",
          clearProps: "transform",
          scrollTrigger: {
            trigger: group,
            start: "top 84%",
            once: true,
          },
        });
      });

      // Parallax depth shifts on visual accent cards (desktop/tablet only)
      if (!isMobileViewport) {
        gsap.utils.toArray<HTMLElement>("[data-parallax-card]").forEach((card) => {
          gsap.fromTo(
            card,
            { y: 20 },
            {
              y: -20,
              ease: "none",
              scrollTrigger: {
                trigger: card,
                start: "top bottom",
                end: "bottom top",
                scrub: true,
              },
            },
          );
        });
      }
    }, rootRef);

    return () => ctx.revert();
  }, []);

  const scrollToSection = (id: string) => {
    setMobileMenuOpen(false);
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <div
      ref={rootRef}
      className="relative min-h-screen overflow-x-clip bg-[var(--bg-canvas)] text-[var(--text-primary)]"
    >
      <AmbientBackdrop />

      {/* Minimal Floating Top Navigation Bar */}
      <header
        className={`fixed inset-x-0 top-0 z-40 transition-colors duration-200 ${
          scrolled
            ? "border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)]/92"
            : "bg-transparent"
        }`}
      >
        <div className="mx-auto flex h-16 max-w-[1280px] items-center justify-between gap-4 px-5 sm:px-8">
          <Link
            href="/"
            className="flex shrink-0 items-center gap-2.5 whitespace-nowrap text-[var(--text-primary)]"
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--accent-border)] bg-[var(--bg-surface)]">
              <TraceIQLogoMark />
            </span>
            <span className="font-[var(--font-display)] text-[16px] font-semibold tracking-[-0.02em]">
              Trace<span className="text-gradient-brand">IQ</span>
            </span>
          </Link>

          <nav
            aria-label="Landing navigation"
            className="hidden items-center gap-6 text-[13px] text-[var(--text-secondary)] md:flex"
          >
            <button
              type="button"
              onClick={() => scrollToSection("what-is-traceiq")}
              className="cursor-pointer transition-colors hover:text-[var(--text-primary)]"
            >
              Overview
            </button>
            <button
              type="button"
              onClick={() => scrollToSection("how-it-works")}
              className="cursor-pointer transition-colors hover:text-[var(--text-primary)]"
            >
              How It Works
            </button>
            <button
              type="button"
              onClick={() => scrollToSection("preview")}
              className="cursor-pointer transition-colors hover:text-[var(--text-primary)]"
            >
              Preview
            </button>
            <Link href="/playground" className="transition-colors hover:text-[var(--text-primary)]">
              Playground
            </Link>
            <Link href="/benchmarks" className="transition-colors hover:text-[var(--text-primary)]">
              Benchmarks
            </Link>
          </nav>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <ThemeToggle />
            <Link href="/login" className="hidden sm:inline-flex">
              <Button variant="ghost" size="sm">
                Sign In
              </Button>
            </Link>
            <Link href="/dashboard">
              <Button variant="primary" size="sm">
                Open App
                <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            </Link>
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label={mobileMenuOpen ? "Close navigation menu" : "Open navigation menu"}
              aria-expanded={mobileMenuOpen}
              aria-controls="landing-mobile-menu"
              className="md:hidden"
            >
              {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </Button>
          </div>
        </div>

        {/* Mobile navigation drawer panel */}
        {mobileMenuOpen && (
          <nav
            id="landing-mobile-menu"
            aria-label="Mobile landing navigation"
            className="border-t border-[var(--border-subtle)] bg-[var(--bg-canvas)]/96 px-5 py-4 backdrop-blur-xl md:hidden"
          >
            <div className="grid gap-1.5 text-sm text-[var(--text-secondary)]">
              <button
                type="button"
                onClick={() => scrollToSection("what-is-traceiq")}
                className="flex w-full cursor-pointer items-center justify-between rounded-lg px-3 py-2 text-left transition-colors hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)]"
              >
                Overview
              </button>
              <button
                type="button"
                onClick={() => scrollToSection("how-it-works")}
                className="flex w-full cursor-pointer items-center justify-between rounded-lg px-3 py-2 text-left transition-colors hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)]"
              >
                How It Works
              </button>
              <button
                type="button"
                onClick={() => scrollToSection("preview")}
                className="flex w-full cursor-pointer items-center justify-between rounded-lg px-3 py-2 text-left transition-colors hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)]"
              >
                Preview
              </button>
              <Link
                href="/playground"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-lg px-3 py-2 transition-colors hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)]"
              >
                Playground
              </Link>
              <Link
                href="/benchmarks"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-lg px-3 py-2 transition-colors hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)]"
              >
                Benchmarks
              </Link>
              <Link
                href="/login"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-lg px-3 py-2 text-[var(--accent-hover)] transition-colors hover:bg-[var(--bg-surface)] sm:hidden"
              >
                Sign In
              </Link>
            </div>
          </nav>
        )}
      </header>

      <main id="main-content" className="relative z-10">
        {/* 1. FULL-SCREEN HERO SECTION */}
        <section
          data-hero-section
          className="relative flex min-h-[100svh] items-center pt-20 pb-12 sm:pt-24 sm:pb-14"
        >
          <div className="mx-auto grid w-full max-w-[1280px] items-center gap-8 px-5 sm:gap-10 sm:px-8 lg:grid-cols-[1.08fr_1fr] lg:gap-6">
            {/* Hero Copy */}
            <div className="relative z-10 max-w-2xl">
              <div data-hero-reveal className="inline-flex items-center gap-2">
                <Badge variant="accent">
                  <Sparkles className="h-3 w-3" aria-hidden="true" />
                  AI Intelligence &amp; Retrieval Engine
                </Badge>
              </div>

              <h1
                data-hero-reveal
                className="mt-5 font-[var(--font-display)] text-[clamp(2.25rem,5.8vw,4.75rem)] font-semibold leading-[1.03] tracking-[-0.035em] text-[var(--text-primary)] sm:mt-6"
              >
                Discover What Others{" "}
                <span className="text-gradient-brand">Overlook.</span>
              </h1>

              <p
                data-hero-reveal
                className="mt-6 max-w-xl text-base leading-[1.7] text-[var(--text-secondary)] sm:text-[17px]"
              >
                Trace IQ transforms complex information into actionable intelligence through
                AI-powered discovery, analysis, and investigation.
              </p>

              <div data-hero-reveal className="mt-9 flex flex-wrap items-center gap-3.5">
                <Magnetic>
                  <Link href="/dashboard">
                    <Button variant="primary" size="lg">
                      Start Exploring
                      <ArrowRight className="h-4 w-4" />
                    </Button>
                  </Link>
                </Magnetic>
                <Magnetic strength={0.18} maxOffset={5}>
                  <Button
                    variant="secondary"
                    size="lg"
                    onClick={() => scrollToSection("what-is-traceiq")}
                  >
                    Discover Trace IQ
                  </Button>
                </Magnetic>
              </div>

              <div
                data-hero-reveal
                className="mt-10 flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-[var(--border-subtle)] pt-6 font-mono text-[11px] text-[var(--text-muted)]"
              >
                <span>01 · FIND (Tavily + Gemini)</span>
                <span>02 · INSPECT (SSRF-Safe Slicing)</span>
                <span>03 · OPEN (SHA-256 Verified)</span>
              </div>
            </div>

            {/* Interactive 3D AI Intelligence Orb + Weightless Orbital Callouts */}
            <div
              data-hero-orb
              className="relative mx-auto aspect-square w-full max-w-[320px] sm:max-w-[460px] lg:max-w-[580px] xl:max-w-[620px]"
            >
              <IntelligenceOrbCanvas />

              {/* Subtle floating AI stage indicators (desktop frame edges, zero WebGL overlay blur) */}
              <div
                data-hero-float
                aria-hidden="true"
                className="pointer-events-none absolute left-2 top-10 hidden sm:block"
              >
                <FloatingElement amplitude={5} duration={5.2}>
                  <div className="rounded-xl border border-[var(--accent-border)] bg-[#0D1220]/90 px-3 py-2 shadow-[var(--shadow-card)]">
                    <p className="font-mono text-[10px] text-[var(--accent-hover)]">01 · FIND</p>
                    <p className="text-[11px] font-medium text-[var(--text-primary)]">
                      Intent &amp; Trust Scoring
                    </p>
                  </div>
                </FloatingElement>
              </div>

              <div
                data-hero-float
                aria-hidden="true"
                className="pointer-events-none absolute right-2 top-1/3 hidden sm:block"
              >
                <FloatingElement amplitude={6} duration={6.0} delay={0.8}>
                  <div className="rounded-xl border border-[var(--accent-secondary-border)] bg-[#0D1220]/90 px-3 py-2 shadow-[var(--shadow-card)]">
                    <p className="font-mono text-[10px] text-[var(--accent-secondary)]">02 · INSPECT</p>
                    <p className="text-[11px] font-medium text-[var(--text-primary)]">
                      Addressable Slice Index
                    </p>
                  </div>
                </FloatingElement>
              </div>

              <div
                data-hero-float
                aria-hidden="true"
                className="pointer-events-none absolute bottom-10 left-8 hidden sm:block"
              >
                <FloatingElement amplitude={4} duration={5.6} delay={1.4}>
                  <div className="rounded-xl border border-[var(--success)]/35 bg-[#0D1220]/90 px-3 py-2 shadow-[var(--shadow-card)]">
                    <p className="font-mono text-[10px] text-[var(--success)]">03 · OPEN</p>
                    <p className="text-[11px] font-medium text-[var(--text-primary)]">
                      SHA-256 Verified Slice
                    </p>
                  </div>
                </FloatingElement>
              </div>
            </div>
          </div>

          {/* Scroll cue */}
          <button
            type="button"
            onClick={() => scrollToSection("what-is-traceiq")}
            aria-label="Scroll to overview"
            className="absolute bottom-6 left-1/2 hidden -translate-x-1/2 cursor-pointer flex-col items-center gap-1.5 text-[11px] text-[var(--text-muted)] transition-colors hover:text-[var(--text-primary)] sm:flex"
          >
            <span className="font-mono uppercase tracking-[0.14em]">Scroll</span>
            <ArrowDown data-scroll-cue className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </section>

        {/* 2. WHAT IS TRACE IQ? */}
        <section
          id="what-is-traceiq"
          data-scroll-section
          className="border-t border-[var(--border-subtle)] py-24 sm:py-28"
        >
          <div className="mx-auto max-w-[1280px] px-5 sm:px-8">
            <div className="grid gap-12 lg:grid-cols-[0.9fr_1.1fr] lg:items-start">
              <div>
                <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--accent-secondary)]">
                  What is Trace IQ?
                </p>
                <h2 className="mt-3 font-[var(--font-display)] text-3xl font-semibold tracking-[-0.03em] text-[var(--text-primary)] sm:text-4xl">
                  Precision evidence retrieval instead of noisy HTML dumps.
                </h2>
                <p className="mt-4 text-[15px] leading-relaxed text-[var(--text-secondary)]">
                  Conventional search APIs force AI agents to choose between thin snippets and
                  bloated webpages packed with navigation, ads, and boilerplate. Trace IQ gives
                  agents structural awareness first — then unlocks only the exact verified slice
                  needed to answer the question.
                </p>
              </div>

              <div className="grid gap-5 sm:grid-cols-2">
                <Card className="p-6">
                  <p className="font-mono text-[11px] uppercase tracking-wider text-[var(--danger)]">
                    Traditional Retrieval
                  </p>
                  <ul className="mt-4 space-y-3 text-sm leading-relaxed text-[var(--text-secondary)]">
                    <li>— Full-page HTML floods model context windows</li>
                    <li>— Broken table headers and guessed chart numbers</li>
                    <li>— Silent drift when cached sources change online</li>
                    <li>— Opaque ranking with no score breakdown</li>
                  </ul>
                </Card>

                <DepthSurface maxTilt={2} className="rounded-2xl">
                  <AnimatedGradientBorder innerClassName="bg-[image:var(--gradient-card-hover)] p-6">
                    <p className="font-mono text-[11px] uppercase tracking-wider text-[var(--accent-secondary)]">
                      The Trace IQ Standard
                    </p>
                    <ul className="mt-4 space-y-3 text-sm leading-relaxed text-[var(--text-primary)]">
                      <li className="flex items-start gap-2">
                        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[var(--success)]" />
                        <span>Progressive disclosure: outline first, slice second</span>
                      </li>
                      <li className="flex items-start gap-2">
                        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[var(--success)]" />
                        <span>Header-preserving tables &amp; honest chart states</span>
                      </li>
                      <li className="flex items-start gap-2">
                        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[var(--success)]" />
                        <span>SHA-256 content-hash verification on every slice</span>
                      </li>
                      <li className="flex items-start gap-2">
                        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[var(--success)]" />
                        <span>Server-side trust, relevance &amp; freshness scoring</span>
                      </li>
                    </ul>
                  </AnimatedGradientBorder>
                </DepthSurface>
              </div>
            </div>
          </div>
        </section>

        {/* 3. HOW TRACE IQ WORKS */}
        <section
          id="how-it-works"
          data-scroll-section
          className="border-t border-[var(--border-subtle)] bg-[var(--bg-secondary)]/40 py-24 sm:py-28"
        >
          <div className="mx-auto max-w-[1280px] px-5 sm:px-8">
            <div className="max-w-2xl">
              <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--accent)]">
                How Trace IQ Works
              </p>
              <h2 className="mt-3 font-[var(--font-display)] text-3xl font-semibold tracking-[-0.03em] text-[var(--text-primary)] sm:text-4xl">
                Three deliberate stages from discovery to proof.
              </h2>
              <p className="mt-3 text-[15px] text-[var(--text-secondary)]">
                Every step maps directly to a typed FastAPI endpoint under{" "}
                <code className="font-mono text-xs text-[var(--accent-secondary)]">/api/v1</code>{" "}
                and an interactive workspace tool.
              </p>
            </div>

            <div className="relative mt-12">
              <div
                data-workflow-beam
                aria-hidden="true"
                className="mb-6 hidden h-[2px] w-full rounded-full bg-[image:var(--gradient-brand)] opacity-55 lg:block"
              />
              <div data-stagger-group className="grid gap-5 lg:grid-cols-3">
              {WORKFLOW_STEPS.map((item) => {
                const Icon = item.icon;
                return (
                  <Link key={item.step} href={item.href} data-stagger-item className="block h-full">
                    <Card
                      interactive
                      className="flex h-full flex-col justify-between p-6"
                    >
                      <div>
                        <div className="flex items-center justify-between">
                          <span className="font-mono text-xs font-semibold text-[var(--accent-secondary)] tabular-nums">
                            {item.step} · {item.label}
                          </span>
                          <span className="flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--border-default)] bg-[var(--bg-elevated)] text-[var(--accent-hover)]">
                            <Icon className="h-4 w-4" aria-hidden="true" />
                          </span>
                        </div>
                        <h3 className="mt-5 font-[var(--font-display)] text-lg font-semibold tracking-[-0.015em] text-[var(--text-primary)]">
                          {item.title}
                        </h3>
                        <p className="mt-2.5 text-sm leading-relaxed text-[var(--text-secondary)]">
                          {item.description}
                        </p>
                      </div>

                      <div className="mt-7 flex items-center justify-between border-t border-[var(--border-subtle)] pt-4">
                        <div>
                          <code className="block font-mono text-[11px] text-[var(--text-primary)]">
                            {item.endpoint}
                          </code>
                          <span className="text-xs text-[var(--text-muted)]">{item.meta}</span>
                        </div>
                        <ArrowRight className="h-4 w-4 text-[var(--text-muted)] transition-transform group-hover:translate-x-0.5 group-hover:text-[var(--accent-secondary)]" />
                      </div>
                    </Card>
                  </Link>
                );
              })}
            </div>
            </div>
          </div>
        </section>

        {/* 4. AI-POWERED DISCOVERY */}
        <section
          data-scroll-section
          className="border-t border-[var(--border-subtle)] py-24 sm:py-28"
        >
          <div className="mx-auto grid max-w-[1280px] items-center gap-12 px-5 sm:px-8 lg:grid-cols-2 lg:gap-16">
            <div>
              <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--accent)]">
                AI-Powered Discovery
              </p>
              <h2 className="mt-3 font-[var(--font-display)] text-3xl font-semibold tracking-[-0.03em] text-[var(--text-primary)] sm:text-4xl">
                Context-aware ranking built for specialized agents.
              </h2>
              <p className="mt-4 text-[15px] leading-relaxed text-[var(--text-secondary)]">
                The <code className="font-mono text-xs text-[var(--text-primary)]">/api/v1/find</code>{" "}
                pipeline pairs Gemini query planning with Tavily live web search, then scores every
                candidate transparently on trust, semantic relevance, query coverage, source
                quality, freshness, and date verification.
              </p>
              <div className="mt-7">
                <Link href="/search">
                  <Button variant="secondary">
                    <Compass className="h-4 w-4 text-[var(--accent-secondary)]" />
                    Launch Live Search
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Button>
                </Link>
              </div>
            </div>

            <div data-parallax-card className="grid gap-3 sm:grid-cols-2">
              {AGENT_ROLES.map((role) => (
                <Card key={role.name} interactive className="p-4">
                  <code className="font-mono text-xs font-semibold text-[var(--accent-hover)]">
                    {role.name}
                  </code>
                  <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-secondary)]">
                    {role.focus}
                  </p>
                </Card>
              ))}
            </div>
          </div>
        </section>

        {/* 5. INTELLIGENT INVESTIGATION */}
        <section
          data-scroll-section
          className="border-t border-[var(--border-subtle)] bg-[var(--bg-secondary)]/40 py-24 sm:py-28"
        >
          <div className="mx-auto grid max-w-[1280px] items-center gap-12 px-5 sm:px-8 lg:grid-cols-2 lg:gap-16">
            <div data-parallax-card className="order-2 space-y-3.5 lg:order-1">
              {INVESTIGATION_PILLARS.map((pillar, idx) => (
                <Card key={pillar.title} className="p-5">
                  <div className="flex items-start gap-4">
                    <span className="font-mono text-xs font-semibold text-[var(--accent-secondary)] tabular-nums">
                      0{idx + 1}
                    </span>
                    <div>
                      <h3 className="font-[var(--font-display)] text-sm font-semibold text-[var(--text-primary)]">
                        {pillar.title}
                      </h3>
                      <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                        {pillar.detail}
                      </p>
                    </div>
                  </div>
                </Card>
              ))}
            </div>

            <div className="order-1 lg:order-2">
              <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--accent-secondary)]">
                Intelligent Investigation
              </p>
              <h2 className="mt-3 font-[var(--font-display)] text-3xl font-semibold tracking-[-0.03em] text-[var(--text-primary)] sm:text-4xl">
                Verify every claim back to its source structure.
              </h2>
              <p className="mt-4 text-[15px] leading-relaxed text-[var(--text-secondary)]">
                Inspect target URLs safely behind SSRF protections, navigate extracted H1–H6
                hierarchies, and open exact tables, sections, or chart datasets pinned to a
                canonical snapshot hash.
              </p>
              <div className="mt-7 flex flex-wrap gap-3">
                <Link href="/inspect">
                  <Button variant="secondary">
                    <Layers className="h-4 w-4 text-[var(--accent)]" />
                    Inspect a URL
                  </Button>
                </Link>
                <Link href="/open">
                  <Button variant="ghost">
                    Open Evidence Viewer
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Button>
                </Link>
              </div>
            </div>
          </div>
        </section>

        {/* 6. INTERACTIVE PRODUCT PREVIEW */}
        <section
          id="preview"
          data-scroll-section
          className="border-t border-[var(--border-subtle)] py-24 sm:py-28"
        >
          <div className="mx-auto max-w-[1280px] px-5 sm:px-8">
            <div className="mx-auto max-w-2xl text-center">
              <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--accent)]">
                Interactive Product Preview
              </p>
              <h2 className="mt-3 font-[var(--font-display)] text-3xl font-semibold tracking-[-0.03em] text-[var(--text-primary)] sm:text-4xl">
                Step through the real API contract.
              </h2>
              <p className="mt-3 text-[15px] text-[var(--text-secondary)]">
                Explore the request and response schemas behind Find, Inspect, and Open — or launch
                any stage live in the Trace IQ workspace.
              </p>
            </div>

            <div className="mt-12">
              <InteractiveProductPreview />
            </div>
          </div>
        </section>

        {/* 7. KEY CAPABILITIES */}
        <section
          data-scroll-section
          className="border-t border-[var(--border-subtle)] bg-[var(--bg-secondary)]/40 py-24 sm:py-28"
        >
          <div className="mx-auto max-w-[1280px] px-5 sm:px-8">
            <div className="max-w-2xl">
              <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--accent-secondary)]">
                Key Capabilities
              </p>
              <h2 className="mt-3 font-[var(--font-display)] text-3xl font-semibold tracking-[-0.03em] text-[var(--text-primary)] sm:text-4xl">
                Engineered for verifiable AI workflows.
              </h2>
            </div>

            <div data-stagger-group className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {CAPABILITIES.map((cap) => {
                const Icon = cap.icon;
                return (
                  <Card key={cap.title} data-stagger-item interactive className="p-6">
                    <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--accent-border)] bg-[var(--accent-muted)] text-[var(--accent-hover)]">
                      <Icon className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <h3 className="mt-4 font-[var(--font-display)] text-[16px] font-semibold tracking-[-0.015em] text-[var(--text-primary)]">
                      {cap.title}
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">
                      {cap.description}
                    </p>
                  </Card>
                );
              })}
            </div>
          </div>
        </section>

        {/* 8. FINAL CTA */}
        <section
          data-scroll-section
          className="relative overflow-hidden border-t border-[var(--border-subtle)] py-28 sm:py-32"
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_55%_60%_at_50%_50%,rgba(139,92,246,0.16),rgba(6,182,212,0.08)_45%,transparent_75%)]"
          />
          <div className="relative mx-auto max-w-3xl px-5 text-center sm:px-8">
            <h2 className="font-[var(--font-display)] text-4xl font-semibold tracking-[-0.03em] text-[var(--text-primary)] sm:text-5xl">
              Ready to uncover{" "}
              <span className="text-gradient-brand">verified intelligence?</span>
            </h2>
            <p className="mx-auto mt-5 max-w-xl text-base leading-relaxed text-[var(--text-secondary)]">
              Open the Trace IQ workspace to run live source discovery, inspect structured pages,
              retrieve hash-verified slices, and evaluate benchmarks.
            </p>
            <div className="mt-9 flex flex-wrap items-center justify-center gap-3.5">
              <Magnetic>
                <Link href="/dashboard">
                  <Button variant="primary" size="lg">
                    Start Exploring
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                </Link>
              </Magnetic>
              <Magnetic strength={0.18} maxOffset={5}>
                <Link href="/playground">
                  <Button variant="secondary" size="lg">
                    <Terminal className="h-4 w-4 text-[var(--accent-secondary)]" />
                    Open API Playground
                  </Button>
                </Link>
              </Magnetic>
            </div>
          </div>
        </section>
      </main>

      {/* 9. FOOTER */}
      <footer className="relative z-10 border-t border-[var(--border-subtle)] bg-[var(--bg-sidebar)]/90">
        <div className="mx-auto max-w-[1280px] px-5 py-14 sm:px-8">
          <div className="grid gap-10 md:grid-cols-[1.4fr_repeat(3,1fr)]">
            <div className="space-y-4">
              <Link href="/" className="inline-flex items-center gap-2.5 text-[var(--text-primary)]">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--accent-border)] bg-[var(--bg-surface)]">
                  <TraceIQLogoMark />
                </span>
                <span className="font-[var(--font-display)] text-[16px] font-semibold tracking-[-0.02em]">
                  Trace<span className="text-gradient-brand">IQ</span>
                </span>
              </Link>
              <p className="max-w-xs text-xs leading-relaxed text-[var(--text-secondary)]">
                Progressive-disclosure agent search engine delivering exact, hash-verified webpage
                sections, tables, and chart datasets.
              </p>
              <div className="inline-flex items-center gap-2 font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
                <span
                  aria-hidden="true"
                  className={`h-2 w-2 rounded-full ${
                    backend.status === "online" ? "bg-[var(--success)]" : "bg-[var(--warning)]"
                  }`}
                />
                <span>
                  {backend.status === "online"
                    ? `API v${backend.health?.version ?? "1"} Online`
                    : "API v1 Ready (backend offline)"}
                </span>
              </div>
            </div>

            {FOOTER_COLUMNS.map((col) => (
              <div key={col.heading} className="space-y-3">
                <h3 className="font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--text-muted)]">
                  {col.heading}
                </h3>
                <ul className="space-y-2.5 text-sm">
                  {col.links.map((link) => (
                    <li key={link.href}>
                      <Link
                        href={link.href}
                        className="text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)]"
                      >
                        {link.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>

          <div className="mt-12 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-subtle)] pt-6 text-xs text-[var(--text-muted)]">
            <span>TraceIQ · Precision Agent Search Engine</span>
            <span className="font-mono text-[11px]">Next.js · FastAPI · Supabase · Gemini · Tavily</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
