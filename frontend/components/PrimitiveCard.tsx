import type { LucideIcon } from "lucide-react";

interface PrimitiveCardProps {
  step: string;
  signature: string;
  title: string;
  description: string;
  outputSummary: string;
  icon: LucideIcon;
}

export function PrimitiveCard({
  step,
  signature,
  title,
  description,
  outputSummary,
  icon: Icon,
}: PrimitiveCardProps) {
  return (
    <article className="group flex flex-col justify-between rounded-2xl border border-zinc-800 bg-zinc-900/50 p-6 transition hover:border-zinc-700 hover:bg-zinc-900/80">
      <div>
        <div className="flex items-center justify-between">
          <span className="font-mono text-xs uppercase tracking-wider text-cyan-400">
            Step {step}
          </span>
          <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-zinc-800 bg-zinc-950 text-zinc-200">
            <Icon className="h-4 w-4" />
          </div>
        </div>

        <h3 className="mt-4 text-lg font-semibold text-zinc-100">{title}</h3>
        <pre className="mt-2 overflow-x-auto rounded-lg border border-zinc-800/80 bg-zinc-950 px-3 py-2 font-mono text-xs text-cyan-300">
          <code>{signature}</code>
        </pre>
        <p className="mt-3 text-sm leading-relaxed text-zinc-400">{description}</p>
      </div>

      <p className="mt-5 border-t border-zinc-800/80 pt-3 font-mono text-xs text-zinc-500">
        Returns: <span className="text-zinc-300">{outputSummary}</span>
      </p>
    </article>
  );
}
