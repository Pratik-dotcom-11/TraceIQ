"use client";

import { Canvas, useFrame, useThree } from "@react-three/fiber";
import {
  Component,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import {
  NODE_CATEGORY_META,
  type GraphEdge,
  type GraphNode,
  type InspectGraph,
} from "@/components/inspect/InspectGraphBuilder";
import { useThreeViewportState } from "@/hooks/useThreeViewportState";

/* -------------------------------------------------------------------------- */
/* Reusable Math Helpers (zero GC inside render loop)                         */
/* -------------------------------------------------------------------------- */
const _targetFocus = new THREE.Vector3();
const _targetCamPos = new THREE.Vector3();

/* -------------------------------------------------------------------------- */
/* Interactive OrbitControls + Smooth Selection Camera Focus                  */
/* -------------------------------------------------------------------------- */
function GraphCameraRig({
  selectedNode,
  resetSignal,
  isSoftwareGl,
}: {
  selectedNode: GraphNode | null;
  resetSignal: number;
  isSoftwareGl: boolean;
}) {
  const { camera, gl, invalidate } = useThree();
  const controlsRef = useRef<OrbitControls | null>(null);
  const animatingRef = useRef(false);

  useEffect(() => {
    const controls = new OrbitControls(camera, gl.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.enablePan = true;
    controls.enableZoom = true;
    controls.minDistance = 2.4;
    controls.maxDistance = 16;

    const stopAutoPan = () => {
      animatingRef.current = false;
    };
    const onControlChange = () => invalidate();
    controls.addEventListener("start", stopAutoPan);
    controls.addEventListener("change", onControlChange);
    controlsRef.current = controls;

    return () => {
      controls.removeEventListener("start", stopAutoPan);
      controls.removeEventListener("change", onControlChange);
      controls.dispose();
      controlsRef.current = null;
    };
  }, [camera, gl.domElement, isSoftwareGl, invalidate]);

  useEffect(() => {
    if (selectedNode) {
      _targetFocus.set(...selectedNode.position);
      _targetCamPos.set(
        selectedNode.position[0] + 2.4,
        selectedNode.position[1] + 1.5,
        selectedNode.position[2] + 3.2,
      );
      animatingRef.current = true;
      invalidate();
    }
  }, [selectedNode, invalidate]);

  useEffect(() => {
    if (resetSignal > 0) {
      _targetFocus.set(0, 0, 0);
      _targetCamPos.set(0, 2.2, 7.6);
      animatingRef.current = true;
      invalidate();
    }
  }, [resetSignal, invalidate]);

  useFrame((_, rawDelta) => {
    const controls = controlsRef.current;
    if (!controls) return;
    const delta = Math.min(rawDelta, 0.05);

    if (animatingRef.current) {
      controls.target.lerp(_targetFocus, Math.min(1, delta * 4.5));
      camera.position.lerp(_targetCamPos, Math.min(1, delta * 3.5));
      if (
        controls.target.distanceTo(_targetFocus) < 0.03 &&
        camera.position.distanceTo(_targetCamPos) < 0.06
      ) {
        animatingRef.current = false;
      }
      invalidate();
    }

    controls.update();
  });

  return null;
}

/* -------------------------------------------------------------------------- */
/* 3D Graph Scene — Nodes, Animated Edge Pulses, & Lean Lighting              */
/* -------------------------------------------------------------------------- */
function KnowledgeGraphScene({
  graph,
  selectedNodeId,
  hoveredNodeId,
  onSelectNode,
  onHoverNode,
  resetSignal,
  reducedMotion,
  isMobile,
  isSoftwareGl,
  isPaused,
}: {
  graph: InspectGraph;
  selectedNodeId: string | null;
  hoveredNodeId: string | null;
  onSelectNode: (node: GraphNode | null) => void;
  onHoverNode: (node: GraphNode | null) => void;
  resetSignal: number;
  reducedMotion: boolean;
  isMobile: boolean;
  isSoftwareGl: boolean;
  isPaused: boolean;
}) {
  const nodeMap = useMemo(() => {
    const map = new Map<string, GraphNode>();
    graph.nodes.forEach((n) => map.set(n.id, n));
    return map;
  }, [graph.nodes]);

  const activeCenterId = hoveredNodeId ?? selectedNodeId;
  const connectedIds = useMemo(() => {
    const set = new Set<string>();
    if (!activeCenterId) return set;
    set.add(activeCenterId);
    for (const edge of graph.edges) {
      if (edge.from === activeCenterId) set.add(edge.to);
      if (edge.to === activeCenterId) set.add(edge.from);
    }
    return set;
  }, [activeCenterId, graph.edges]);

  const selectedNode = selectedNodeId ? nodeMap.get(selectedNodeId) ?? null : null;

  // Ambient dust cloud geometry (scaled on mobile)
  const dustRef = useRef<THREE.Points>(null);
  const dustGeo = useMemo(() => {
    const count = isMobile ? 48 : 110;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const u = ((i * 61.3) % 100) / 100;
      const v = ((i * 37.9) % 100) / 100;
      const theta = 2 * Math.PI * u;
      const phi = Math.acos(2 * v - 1);
      const r = 4.6 + ((i * 19) % 23) * 0.14;
      positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      positions[i * 3 + 1] = r * Math.cos(phi) * 0.72;
      positions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    return geo;
  }, [isMobile]);

  const { dimEdgeGeo, activeEdgeGeo, pulseSegments } = useMemo(() => {
    const dimPositions: number[] = [];
    const activePositions: number[] = [];
    const pulses: Array<{ from: THREE.Vector3; to: THREE.Vector3; active: boolean }> = [];

    for (const edge of graph.edges) {
      const a = nodeMap.get(edge.from);
      const b = nodeMap.get(edge.to);
      if (!a || !b) continue;

      const isActive =
        Boolean(activeCenterId) &&
        (edge.from === activeCenterId || edge.to === activeCenterId);

      if (isActive) {
        activePositions.push(...a.position, ...b.position);
      } else {
        dimPositions.push(...a.position, ...b.position);
      }

      pulses.push({
        from: new THREE.Vector3(...a.position),
        to: new THREE.Vector3(...b.position),
        active: isActive,
      });
    }

    const dGeo = new THREE.BufferGeometry();
    dGeo.setAttribute("position", new THREE.Float32BufferAttribute(dimPositions, 3));

    const aGeo = new THREE.BufferGeometry();
    aGeo.setAttribute("position", new THREE.Float32BufferAttribute(activePositions, 3));

    return { dimEdgeGeo: dGeo, activeEdgeGeo: aGeo, pulseSegments: pulses };
  }, [graph.edges, nodeMap, activeCenterId]);

  useEffect(() => {
    return () => {
      dustGeo.dispose();
    };
  }, [dustGeo]);

  useEffect(() => {
    return () => {
      dimEdgeGeo.dispose();
      activeEdgeGeo.dispose();
    };
  }, [dimEdgeGeo, activeEdgeGeo]);

  const pulseMeshRef = useRef<THREE.InstancedMesh>(null);
  const pulseDummy = useMemo(() => new THREE.Object3D(), []);
  const pulsePoint = useMemo(() => new THREE.Vector3(), []);
  const pulseClockRef = useRef(0);

  useFrame((_, rawDelta) => {
    if (isPaused) return;
    const delta = Math.min(rawDelta, 0.05);
    const motionScale = reducedMotion ? 0 : 1.0;
    pulseClockRef.current += delta * motionScale;

    if (dustRef.current && motionScale > 0) {
      dustRef.current.rotation.y += delta * 0.025;
    }

    if (pulseMeshRef.current && pulseSegments.length > 0) {
      for (let i = 0; i < pulseSegments.length; i++) {
        const seg = pulseSegments[i];
        const t = ((pulseClockRef.current * 0.36 + i * 0.19) % 1 + 1) % 1;
        pulsePoint.lerpVectors(seg.from, seg.to, t);
        pulseDummy.position.copy(pulsePoint);
        const s = seg.active ? 1.45 : activeCenterId ? 0.45 : 0.85;
        pulseDummy.scale.setScalar(s);
        pulseDummy.updateMatrix();
        pulseMeshRef.current.setMatrixAt(i, pulseDummy.matrix);
      }
      pulseMeshRef.current.instanceMatrix.needsUpdate = true;
    }
  });

  const nodeSegs = isMobile ? 14 : 20;

  return (
    <>
      <fogExp2 attach="fog" args={["#080B14", 0.045]} />
      <ambientLight intensity={0.55} />
      <pointLight position={[5, 6, 5]} intensity={1.9} color="#8B5CF6" />
      {!isMobile && <pointLight position={[-5, -4, 4]} intensity={1.5} color="#06B6D4" />}

      <GraphCameraRig
        selectedNode={selectedNode}
        resetSignal={resetSignal}
        isSoftwareGl={isSoftwareGl}
      />

      {/* Ambient background particle field */}
      <points ref={dustRef} geometry={dustGeo}>
        <pointsMaterial
          color="#94A3B8"
          size={0.045}
          transparent
          opacity={0.45}
          depthWrite={false}
        />
      </points>

      {/* Non-highlighted structural edges */}
      <lineSegments geometry={dimEdgeGeo}>
        <lineBasicMaterial
          color="#6366F1"
          transparent
          opacity={activeCenterId ? 0.16 : 0.36}
          depthWrite={false}
        />
      </lineSegments>

      {/* Highlighted edges for hovered/selected node */}
      <lineSegments geometry={activeEdgeGeo}>
        <lineBasicMaterial color="#22D3EE" transparent opacity={0.95} depthWrite={false} />
      </lineSegments>

      {/* Animated traveling edge signals (single InstancedMesh draw call) */}
      {pulseSegments.length > 0 && !reducedMotion && (
        <instancedMesh
          ref={pulseMeshRef}
          args={[undefined, undefined, pulseSegments.length]}
          frustumCulled={false}
        >
          <sphereGeometry args={[0.036, 8, 8]} />
          <meshBasicMaterial color="#E0F2FE" />
        </instancedMesh>
      )}

      {/* Interactive Relationship Nodes (emissive halo replaces heavy EffectComposer bloom) */}
      {graph.nodes.map((node) => {
        const isSelected = node.id === selectedNodeId;
        const isHovered = node.id === hoveredNodeId;
        const isHighlighted = !activeCenterId || connectedIds.has(node.id);
        const scale = isSelected ? 1.28 : isHovered ? 1.18 : isHighlighted ? 1.0 : 0.78;

        return (
          <group key={node.id} position={node.position} scale={scale}>
            <mesh
              onClick={(e) => {
                e.stopPropagation();
                onSelectNode(isSelected ? null : node);
              }}
              onPointerOver={(e) => {
                e.stopPropagation();
                document.body.style.cursor = "pointer";
                onHoverNode(node);
              }}
              onPointerOut={() => {
                document.body.style.cursor = "default";
                onHoverNode(null);
              }}
            >
              <sphereGeometry args={[node.radius, nodeSegs, nodeSegs]} />
              <meshStandardMaterial
                color={node.color}
                emissive={node.color}
                emissiveIntensity={isSelected || isHovered ? 1.45 : isHighlighted ? 0.85 : 0.25}
                metalness={0.35}
                roughness={0.25}
                transparent
                opacity={isHighlighted ? 0.96 : 0.34}
              />
            </mesh>

            {(isSelected || isHovered) && (
              <mesh rotation={[Math.PI / 2, 0, 0]}>
                <ringGeometry args={[node.radius * 1.35, node.radius * 1.56, 28]} />
                <meshBasicMaterial color="#22D3EE" side={THREE.DoubleSide} />
              </mesh>
            )}
          </group>
        );
      })}
    </>
  );
}

/* -------------------------------------------------------------------------- */
/* Accessible 2D List/Tree Fallback                                           */
/* -------------------------------------------------------------------------- */
export function KnowledgeGraph2DFallback({
  graph,
  selectedNodeId,
  onSelectNode,
}: {
  graph: InspectGraph;
  selectedNodeId: string | null;
  onSelectNode: (node: GraphNode | null) => void;
}) {
  const nodeMap = useMemo(() => {
    const m = new Map<string, GraphNode>();
    graph.nodes.forEach((n) => m.set(n.id, n));
    return m;
  }, [graph.nodes]);

  const edgesByFrom = useMemo(() => {
    const grouped = new Map<string, Array<{ edge: GraphEdge; target: GraphNode }>>();
    for (const edge of graph.edges) {
      const target = nodeMap.get(edge.to);
      if (!target) continue;
      const list = grouped.get(edge.from) ?? [];
      list.push({ edge, target });
      grouped.set(edge.from, list);
    }
    return grouped;
  }, [graph.edges, nodeMap]);

  return (
    <div className="max-h-[420px] space-y-3 overflow-y-auto p-4">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 border-b border-[var(--border-subtle)] pb-3 text-xs text-[var(--text-muted)]">
        {(Object.keys(NODE_CATEGORY_META) as Array<keyof typeof NODE_CATEGORY_META>).map((k) => (
          <span key={k} className="inline-flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className="h-2 w-2 rounded-full"
              style={{ backgroundColor: NODE_CATEGORY_META[k].color }}
            />
            {NODE_CATEGORY_META[k].label}
          </span>
        ))}
      </div>

      <div className="grid gap-2 sm:grid-cols-2">
        {graph.nodes.map((node) => {
          const isSelected = node.id === selectedNodeId;
          const outgoing = edgesByFrom.get(node.id) ?? [];
          return (
            <button
              key={node.id}
              type="button"
              aria-pressed={isSelected}
              onClick={() => onSelectNode(isSelected ? null : node)}
              className={`content-auto flex cursor-pointer flex-col justify-between rounded-xl border p-3 text-left transition-colors ${
                isSelected
                  ? "border-[var(--accent-border)] bg-[var(--accent-muted)]"
                  : "border-[var(--border-subtle)] bg-[var(--bg-secondary)]/70 hover:border-[var(--border-strong)]"
              }`}
            >
              <div>
                <div className="flex items-center gap-2 text-[11px] text-[var(--text-muted)]">
                  <span
                    aria-hidden="true"
                    className="h-2 w-2 shrink-0 rounded-full"
                    style={{ backgroundColor: node.color }}
                  />
                  <span>{NODE_CATEGORY_META[node.kind].label}</span>
                  {outgoing.length > 0 && (
                    <span className="ml-auto font-mono tabular-nums">
                      {outgoing.length} link{outgoing.length === 1 ? "" : "s"}
                    </span>
                  )}
                </div>
                <p className="mt-1 line-clamp-1 text-xs font-medium text-[var(--text-primary)]">
                  {node.label}
                </p>
                <p className="mt-0.5 line-clamp-1 font-mono text-[10.5px] text-[var(--text-muted)]">
                  {node.subtitle}
                </p>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}

class GraphErrorBoundary extends Component<
  { children: ReactNode; fallback: ReactNode },
  { hasError: boolean }
> {
  state = { hasError: false };

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch() {
    // Gracefully fall back to 2D relationship list
  }

  render() {
    if (this.state.hasError) return this.props.fallback;
    return this.props.children;
  }
}

export function KnowledgeGraphCanvas({
  graph,
  selectedNodeId,
  onSelectNode,
  viewMode,
  resetSignal,
}: {
  graph: InspectGraph;
  selectedNodeId: string | null;
  onSelectNode: (node: GraphNode | null) => void;
  viewMode: "3d" | "2d";
  resetSignal: number;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const { capability, reducedMotion, isMobile, isPaused } =
    useThreeViewportState(containerRef);
  const [contextLost, setContextLost] = useState(false);
  const [hoveredNode, setHoveredNode] = useState<GraphNode | null>(null);

  useEffect(() => {
    return () => {
      document.body.style.cursor = "default";
    };
  }, []);

  const fallback = (
    <KnowledgeGraph2DFallback
      graph={graph}
      selectedNodeId={selectedNodeId}
      onSelectNode={onSelectNode}
    />
  );

  if (viewMode === "2d" || !capability || !capability.supported || contextLost) {
    return fallback;
  }

  return (
    <GraphErrorBoundary fallback={fallback}>
      <div
        ref={containerRef}
        aria-label="Interactive 3D structural relationship graph"
        className="relative h-[300px] w-full bg-[#080B14] sm:h-[380px] lg:h-[420px]"
      >
        <Canvas
          frameloop={isPaused || reducedMotion ? "demand" : "always"}
          camera={{ position: [0, 2.2, 7.6], fov: 46, near: 0.1, far: 45 }}
          dpr={capability.isSoftwareGl ? 1 : isMobile ? [1, 1.5] : [1, 2]}
          gl={{
            antialias: !capability.isSoftwareGl && !isMobile,
            alpha: false,
            powerPreference: "high-performance",
            toneMapping: THREE.ACESFilmicToneMapping,
            toneMappingExposure: 1.1,
          }}
          onPointerMissed={() => onSelectNode(null)}
          onCreated={({ gl }) => {
            gl.outputColorSpace = THREE.SRGBColorSpace;
            const handleLost = (e: Event) => {
              e.preventDefault();
              setContextLost(true);
            };
            gl.domElement.addEventListener("webglcontextlost", handleLost, false);
          }}
        >
          <color attach="background" args={["#080B14"]} />
          <KnowledgeGraphScene
            graph={graph}
            selectedNodeId={selectedNodeId}
            hoveredNodeId={hoveredNode?.id ?? null}
            onSelectNode={onSelectNode}
            onHoverNode={setHoveredNode}
            resetSignal={resetSignal}
            reducedMotion={reducedMotion}
            isMobile={isMobile}
            isSoftwareGl={capability.isSoftwareGl}
            isPaused={isPaused}
          />
        </Canvas>

        {/* Lightweight hover detail panel (solid surface over WebGL, no backdrop-blur) */}
        {hoveredNode && (
          <div className="pointer-events-none absolute left-3 top-3 max-w-[calc(100%-1.5rem)] rounded-xl border border-[var(--border-default)] bg-[#0D1220]/95 px-3 py-2 shadow-[var(--shadow-popover)] sm:max-w-xs">
            <div className="flex items-center gap-2 text-[11px] text-[var(--text-muted)]">
              <span
                aria-hidden="true"
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: hoveredNode.color }}
              />
              <span>{NODE_CATEGORY_META[hoveredNode.kind].label}</span>
            </div>
            <p className="mt-1 truncate text-xs font-medium text-[var(--text-primary)]">
              {hoveredNode.label}
            </p>
            <p className="truncate font-mono text-[10.5px] text-[var(--text-muted)]">
              {hoveredNode.subtitle}
            </p>
          </div>
        )}

        {/* Responsive controls legend */}
        <div className="pointer-events-none absolute bottom-3 left-3 right-3 max-w-fit rounded-lg border border-[var(--border-subtle)] bg-[#0D1220]/90 px-2.5 py-1 font-mono text-[10px] text-[var(--text-muted)] sm:text-[10.5px]">
          <span className="hidden sm:inline">
            Drag to orbit · Scroll to zoom · Right-drag to pan · Click node to inspect
          </span>
          <span className="sm:hidden">Drag to orbit · Pinch to zoom · Tap node to inspect</span>
        </div>
      </div>
    </GraphErrorBoundary>
  );
}
