"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import { useKnowledgeGraph } from '../hooks/useKnowledgeGraph';
import { useGlobalState } from './GlobalStateContext';

// Dynamically import the graph renderers so they never run during SSR.
const ForceGraph2D = dynamic(() => import('react-force-graph-2d'), { ssr: false });
const ForceGraph3D = dynamic(() => import('react-force-graph-3d'), { ssr: false });

interface MemoryGraphProps {
  /** User whose memories are mapped. Falls back to the signed-in user. */
  userId?: string;
  className?: string;
  /** Currently selected memory, highlighted on the graph. */
  selectedMemoryId?: string;
  /** Called when a graph node is clicked. */
  onMemorySelect?: (memoryId: string) => void;
}

type GraphNode = {
  id: string;
  content: string;
  label: string;
  type: string;
  source: 'omi' | 'loob';
  val: number;
  createdAt?: string;
};

type GraphLink = {
  source: string;
  target: string;
  weight: number;
  label?: string;
};

const NODE_COLORS = {
  loob: '#ffb38a',
  omi: '#ff9cb4',
  selected: '#ffc857',
};

function shortLabel(content: string, max = 46): string {
  const clean = (content || '').replace(/\s+/g, ' ').trim();
  if (!clean) return 'Untitled memory';
  return clean.length > max ? `${clean.slice(0, max - 1)}…` : clean;
}

function NodeLegendDot({ color }: { color: string }) {
  return <span className="mb-graph-dot" style={{ background: color }} aria-hidden="true" />;
}

export function MemoryGraph({
  userId,
  selectedMemoryId,
  onMemorySelect,
  className = '',
}: MemoryGraphProps) {
  const { user } = useGlobalState();
  const uid = userId || user?.userId || '';
  const { getMemoryConnections } = useKnowledgeGraph(uid);

  const [graphData, setGraphData] = useState<{ nodes: GraphNode[]; links: GraphLink[] }>({
    nodes: [],
    links: [],
  });
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<'2d' | '3d'>('2d');
  const [dims, setDims] = useState({ width: 0, height: 0 });

  const graphRef = useRef<any>(null);
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLDivElement | null>(null);
  const hasAutoFittedRef = useRef(false);

  const applyGraphForces = useCallback((fg: any) => {
    if (!fg?.d3Force) return;
    const charge = fg.d3Force('charge');
    if (charge?.strength) charge.strength(-240);
    const link = fg.d3Force('link');
    if (link?.distance) link.distance(92);
  }, []);

  // The graph component loads lazily, so attach forces as soon as its instance exists.
  useEffect(() => {
    let raf = 0;
    let tries = 0;
    const attach = () => {
      const fg = graphRef.current;
      if (fg?.d3Force) {
        applyGraphForces(fg);
        return;
      }
      if (tries++ < 180) raf = window.requestAnimationFrame(attach);
    };
    attach();
    return () => window.cancelAnimationFrame(raf);
  }, [graphData, viewMode, isLoading, applyGraphForces]);

  // Track the available canvas size so the graph fills its panel at any breakpoint.
  useEffect(() => {
    const el = canvasRef.current || wrapperRef.current;
    if (!el) return;

    const measure = () => {
      const rect = el.getBoundingClientRect();
      const width = Math.max(260, Math.floor(rect.width || 600));
      const height = Math.max(260, Math.floor(rect.height || 380));
      setDims((prev) => (prev.width === width && prev.height === height ? prev : { width, height }));
    };

    measure();
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', measure);
      return () => window.removeEventListener('resize', measure);
    }
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const loadGraph = useCallback(async () => {
    if (!uid) {
      setGraphData({ nodes: [], links: [] });
      setIsLoading(false);
      return;
    }
    setIsLoading(true);
    setError(null);
    try {
      const data = await getMemoryConnections();
      const rawNodes = (data?.nodes || []) as any[];
      const rawLinks = (data?.links || []) as any[];

      const nodes: GraphNode[] = rawNodes
        .map((node) => {
          const id = String(node.id || node._id || '');
          const content = typeof node.content === 'string' ? node.content : '';
          const source: 'omi' | 'loob' = node.source === 'omi' ? 'omi' : 'loob';
          return {
            id,
            content,
            label: shortLabel(content),
            type: node.type || 'memory',
            source,
            val: typeof node.val === 'number' ? node.val : 4,
            createdAt: node.createdAt,
          };
        })
        .filter((node) => node.id);

      const known = new Set(nodes.map((node) => node.id));
      const links: GraphLink[] = rawLinks
        .map((link) => ({
          source: String(link.source || link.from || ''),
          target: String(link.target || link.to || ''),
          weight: typeof link.weight === 'number' ? link.weight : 1,
          label: link.label,
        }))
        .filter((link) => known.has(link.source) && known.has(link.target));

      setGraphData({ nodes, links });
    } catch (err: any) {
      console.error('Error loading memory graph:', err);
      setError('We could not map your memories right now.');
      setGraphData({ nodes: [], links: [] });
    } finally {
      setIsLoading(false);
    }
  }, [uid, getMemoryConnections]);

  useEffect(() => {
    loadGraph();
  }, [loadGraph]);

  // Let the layout settle before fitting once, so zooming does not chase a moving simulation.
  useEffect(() => {
    hasAutoFittedRef.current = false;
  }, [graphData, viewMode]);

  useEffect(() => {
    if (graphRef.current) applyGraphForces(graphRef.current);
  }, [graphData, viewMode, applyGraphForces]);
  // Fit deterministically inside padded bounds so labels do not clip at the canvas edge.
  const fitGraph = useCallback(
    (animated = true) => {
      const fg = graphRef.current;
      if (!fg) return;
      const ms = animated ? 420 : 0;
      if (viewMode === '2d' && fg.getGraphBbox) {
        const bbox = fg.getGraphBbox();
        if (!bbox) return;
        const spanX = Math.max(1, bbox.x[1] - bbox.x[0]);
        const spanY = Math.max(1, bbox.y[1] - bbox.y[0]);
        const padX = 96;
        const padY = 64;
        const usableW = Math.max(120, (dims.width || 580) - padX * 2);
        const usableH = Math.max(120, (dims.height || 600) - padY * 2);
        const zoom = Math.min(2.6, Math.max(0.4, Math.min(usableW / spanX, usableH / spanY)));
        const cx = (bbox.x[0] + bbox.x[1]) / 2;
        const cy = (bbox.y[0] + bbox.y[1]) / 2 + 8 / zoom;
        fg.centerAt?.(cx, cy, ms);
        fg.zoom?.(zoom, ms);
        return;
      }
      fg.zoomToFit?.(ms, 80);
    },
    [dims.width, dims.height, viewMode],
  );

  const handleEngineStop = useCallback(() => {
    if (hasAutoFittedRef.current) return;
    hasAutoFittedRef.current = true;
    fitGraph(true);
    // One follow-up after the final layout settles, so a late drift cannot leave the map off-center.
    window.setTimeout(() => {
      if (hasAutoFittedRef.current) fitGraph(false);
    }, 650);
  }, [fitGraph]);

  const handleZoomToFit = () => {
    fitGraph(true);
  };

  // Paint 2D nodes ourselves so they match the app palette instead of the library defaults.
  const showAllLabels = graphData.nodes.length > 0 && graphData.nodes.length <= 12;
  const drawNode = useCallback(
    (node: any, ctx: CanvasRenderingContext2D) => {
      const isSelected = node.id === selectedMemoryId;
      const withLabel = isSelected || showAllLabels;
      // The canvas is drawn in graph units, so compensate for zoom to keep crisp screen sizing.
      const k = 1 / Math.max(0.1, graphRef.current?.zoom?.() || 1);
      const radius = (isSelected ? 9 : 6.4 + Math.min(2.6, Math.sqrt(node.val || 4))) * k;
      const color = isSelected
        ? NODE_COLORS.selected
        : node.source === 'omi'
          ? NODE_COLORS.omi
          : NODE_COLORS.loob;

      ctx.save();
      if (isSelected) {
        ctx.beginPath();
        ctx.arc(node.x, node.y, radius + 5 * k, 0, 2 * Math.PI);
        ctx.fillStyle = 'rgba(255, 200, 87, 0.18)';
        ctx.fill();
      }

      ctx.beginPath();
      ctx.arc(node.x, node.y, radius, 0, 2 * Math.PI);
      ctx.fillStyle = color;
      ctx.fill();
      ctx.lineWidth = (isSelected ? 1.6 : 1) * k;
      ctx.strokeStyle = isSelected ? '#fff3d1' : 'rgba(28, 10, 14, 0.65)';
      ctx.stroke();

      if (withLabel) {
        const rawLabel = node.label || shortLabel(node.content || '');
        const text = rawLabel.length > 20 ? `${rawLabel.slice(0, 19)}…` : rawLabel;
        ctx.font = `${isSelected ? 600 : 500} ${11 * k}px "Comfortaa", "Nunito", sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        const textWidth = ctx.measureText(text).width;
        const padX = 6 * k;
        const boxH = 17 * k;
        const boxY = node.y + radius + 6 * k;
        ctx.fillStyle = isSelected ? 'rgba(30, 20, 10, 0.9)' : 'rgba(30, 12, 16, 0.8)';
        ctx.beginPath();
        ctx.roundRect
          ? ctx.roundRect(node.x - textWidth / 2 - padX, boxY - 3 * k, textWidth + padX * 2, boxH, 8.5 * k)
          : ctx.rect(node.x - textWidth / 2 - padX, boxY - 3 * k, textWidth + padX * 2, boxH);
        ctx.fill();
        ctx.fillStyle = isSelected ? '#ffc857' : 'rgba(255, 231, 184, 0.9)';
        ctx.fillText(text, node.x, boxY);
      }
      ctx.restore();
    },
    [selectedMemoryId, showAllLabels],
  );

  const hasOmi = useMemo(() => graphData.nodes.some((node) => node.source === 'omi'), [graphData.nodes]);

  const handleNodeClick = useCallback(
    (node: any) => {
      if (!node?.id) return;
      onMemorySelect?.(String(node.id));
    },
    [onMemorySelect, viewMode],
  );

  return (
    <div className={`mb-graph-wrap ${className}`} ref={wrapperRef}>
      {!isLoading && !error && graphData.nodes.length > 0 && (
        <div className="mb-graph-topbar">
          <div className="mb-graph-stats">
            <span className="mb-graph-stat">
              <strong>{graphData.nodes.length}</strong> {graphData.nodes.length === 1 ? 'memory' : 'memories'}
            </span>
            <span className="mb-graph-stat-sep" aria-hidden="true">·</span>
            <span className="mb-graph-stat">
              <strong>{graphData.links.length}</strong> {graphData.links.length === 1 ? 'link' : 'links'}
            </span>
            <span className="mb-graph-legend" aria-hidden="true">
              <NodeLegendDot color={NODE_COLORS.loob} /> Loob
              {hasOmi && (
                <>
                  <NodeLegendDot color={NODE_COLORS.omi} /> Omi
                </>
              )}
            </span>
          </div>
          <div className="mb-graph-controls">
            <div className="mb-tabs mb-tabs--compact" role="tablist" aria-label="Graph dimension">
              <button
                type="button"
                role="tab"
                aria-selected={viewMode === '2d'}
                className={`mb-tab ${viewMode === '2d' ? 'is-active' : ''}`}
                onClick={() => setViewMode('2d')}
              >
                2D
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={viewMode === '3d'}
                className={`mb-tab ${viewMode === '3d' ? 'is-active' : ''}`}
                onClick={() => setViewMode('3d')}
              >
                3D
              </button>
            </div>
            <button type="button" className="mb-graph-fit" onClick={handleZoomToFit}>
              Fit
            </button>
          </div>
        </div>
      )}

      <div className="mb-graph-canvas" ref={canvasRef}>
        {isLoading && (
          <div className="mb-graph-state">
            <span className="mb-spinner" aria-hidden="true" />
            <p>Mapping how your memories connect…</p>
          </div>
        )}

        {!isLoading && error && (
          <div className="mb-graph-state">
            <div className="mb-graph-state-icon" aria-hidden="true">✦</div>
            <h3>Connection map unavailable</h3>
            <p>{error}</p>
            <button type="button" className="mb-btn mb-btn--ghost" onClick={loadGraph}>
              Try again
            </button>
          </div>
        )}

        {!isLoading && !error && graphData.nodes.length === 0 && (
          <div className="mb-graph-state">
            <div className="mb-graph-state-icon" aria-hidden="true">✦</div>
            <h3>Nothing to map yet</h3>
            <p>Brief your companions with a few memories and their connections will grow here.</p>
          </div>
        )}

        {!isLoading && !error && graphData.nodes.length > 0 && dims.width > 0 && (
          viewMode === '2d' ? (
            <ForceGraph2D
              ref={graphRef}
              graphData={graphData}
              width={dims.width}
              height={dims.height}
              backgroundColor="rgba(0,0,0,0)"
              nodeLabel={(node: any) => node.content || node.label}
              nodeCanvasObject={drawNode}
              nodeCanvasObjectMode={() => 'replace'}
              nodePointerAreaPaint={(node: any, color: string, ctx: CanvasRenderingContext2D) => {
                const k = 1 / Math.max(0.1, graphRef.current?.zoom?.() || 1);
                ctx.fillStyle = color;
                ctx.beginPath();
                ctx.arc(node.x, node.y, 16 * k, 0, 2 * Math.PI);
                ctx.fill();
              }}
              linkColor={() => 'rgba(255, 196, 164, 0.34)'}
              linkWidth={(link: any) => Math.min(3.4, 0.9 + Math.sqrt(link.weight || 1) * 0.55)}
              linkCurvature={0.14}
              linkDirectionalParticles={0}
              d3VelocityDecay={0.35}
              warmupTicks={40}
              cooldownTicks={130}
              minZoom={0.4}
              maxZoom={2.6}
              onEngineStop={handleEngineStop}
              onNodeClick={handleNodeClick}
              onBackgroundClick={() => onMemorySelect?.('')}
            />
          ) : (
            <ForceGraph3D
              ref={graphRef}
              graphData={graphData}
              width={dims.width}
              height={dims.height}
              backgroundColor="rgba(0,0,0,0)"
              showNavInfo={false}
              nodeLabel={(node: any) => node.content || node.label}
              nodeColor={(node: any) =>
                node.id === selectedMemoryId
                  ? NODE_COLORS.selected
                  : node.source === 'omi'
                    ? NODE_COLORS.omi
                    : NODE_COLORS.loob
              }
              nodeVal={(node: any) => (node.id === selectedMemoryId ? 10 : 5)}
              nodeOpacity={0.95}
              nodeResolution={12}
              linkColor={() => 'rgba(255, 196, 164, 0.4)'}
              linkWidth={1}
              linkOpacity={0.5}
              linkDirectionalParticles={0}
              warmupTicks={40}
              cooldownTicks={130}
              onEngineStop={handleEngineStop}
              onNodeClick={handleNodeClick}
            />
          )
        )}
      </div>
    </div>
  );
}

export default MemoryGraph;
