import type { Metadata } from "next";
import { PlaygroundWorkspace } from "@/components/playground/PlaygroundWorkspace";

export const metadata: Metadata = {
  title: "API Playground — TraceIQ",
  description:
    "Interactive developer playground for testing TraceIQ FIND, INSPECT, and OPEN endpoints directly in the browser.",
};

export default function PlaygroundPage() {
  return <PlaygroundWorkspace />;
}
