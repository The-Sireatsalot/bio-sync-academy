import PageMeta from "../components/PageMeta";
import { useEffect, useRef, useState } from "react";
import { Network, ZoomIn, ZoomOut, RotateCcw } from "lucide-react";

interface Node {
  id: string;
  label: string;
  category: string;
  x: number;
  y: number;
  connections: string[];
}

const NODES: Node[] = [
  { id: "cardio", label: "Cardiovascular", category: "system", x: 400, y: 200, connections: ["beta-blockers", "ace-inhibitors", "diuretics", "anticoagulants"] },
  { id: "beta-blockers", label: "Beta-Blockers", category: "drug", x: 200, y: 100, connections: ["cardio", "metoprolol", "atenolol"] },
  { id: "ace-inhibitors", label: "ACE Inhibitors", category: "drug", x: 600, y: 100, connections: ["cardio", "lisinopril", "enalapril"] },
  { id: "diuretics", label: "Diuretics", category: "drug", x: 250, y: 350, connections: ["cardio", "furosemide", "renal"] },
  { id: "anticoagulants", label: "Anticoagulants", category: "drug", x: 580, y: 350, connections: ["cardio", "heparin", "warfarin"] },
  { id: "metoprolol", label: "Metoprolol", category: "medication", x: 80, y: 50, connections: ["beta-blockers"] },
  { id: "atenolol", label: "Atenolol", category: "medication", x: 170, y: 20, connections: ["beta-blockers"] },
  { id: "lisinopril", label: "Lisinopril", category: "medication", x: 700, y: 50, connections: ["ace-inhibitors"] },
  { id: "enalapril", label: "Enalapril", category: "medication", x: 620, y: 20, connections: ["ace-inhibitors"] },
  { id: "furosemide", label: "Furosemide", category: "medication", x: 150, y: 430, connections: ["diuretics"] },
  { id: "heparin", label: "Heparin", category: "medication", x: 660, y: 430, connections: ["anticoagulants"] },
  { id: "warfarin", label: "Warfarin", category: "medication", x: 580, y: 460, connections: ["anticoagulants"] },
  { id: "renal", label: "Renal", category: "system", x: 350, y: 480, connections: ["diuretics", "furosemide"] },
];

const CATEGORY_COLORS: Record<string, string> = {
  system: "#D1A84B",
  drug: "#8b5cf6",
  medication: "#3b82f6",
};

const CATEGORY_SIZES: Record<string, number> = {
  system: 36,
  drug: 28,
  medication: 20,
};

export default function KnowledgeWebPage() {
  const svgRef = useRef<SVGSVGElement>(null);
  const [selected, setSelected] = useState<Node | null>(null);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const dragStart = useRef<{ x: number; y: number; panX: number; panY: number } | null>(null);

  const handleMouseDown = (e: React.MouseEvent) => {
    if ((e.target as Element).tagName !== "circle" && (e.target as Element).tagName !== "text") {
      setIsDragging(true);
      dragStart.current = { x: e.clientX, y: e.clientY, panX: pan.x, panY: pan.y };
    }
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!isDragging || !dragStart.current) return;
    setPan({
      x: dragStart.current.panX + (e.clientX - dragStart.current.x),
      y: dragStart.current.panY + (e.clientY - dragStart.current.y),
    });
  };

  const handleMouseUp = () => {
    setIsDragging(false);
    dragStart.current = null;
  };

  const isConnected = (nodeId: string) => {
    if (!selected) return false;
    return selected.connections.includes(nodeId) || selected.id === nodeId;
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 w-full">
      <PageMeta
        title="Knowledge Web — Bio-Sync Academy"
        description="Visualize connections between nursing concepts, pharmacology, and clinical principles in an interactive knowledge graph built for NCLEX mastery."
        path="/knowledge-web"
      />
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-3xl font-bold text-white flex items-center gap-3">
            <Network className="w-8 h-8 text-[#D1A84B]" />
            Knowledge Web
          </h1>
          <p className="text-[#8A9BB0] mt-1">Interactive concept map — click a node to explore connections</p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => setZoom(z => Math.min(z + 0.2, 2))}
            className="p-2.5 bg-[#0D1422] border border-[#1B2331] rounded-xl text-[#8A9BB0] hover:text-white transition-colors"
          >
            <ZoomIn className="w-5 h-5" />
          </button>
          <button
            onClick={() => setZoom(z => Math.max(z - 0.2, 0.4))}
            className="p-2.5 bg-[#0D1422] border border-[#1B2331] rounded-xl text-[#8A9BB0] hover:text-white transition-colors"
          >
            <ZoomOut className="w-5 h-5" />
          </button>
          <button
            onClick={() => { setZoom(1); setPan({ x: 0, y: 0 }); setSelected(null); }}
            className="p-2.5 bg-[#0D1422] border border-[#1B2331] rounded-xl text-[#8A9BB0] hover:text-white transition-colors"
          >
            <RotateCcw className="w-5 h-5" />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[1fr_260px] gap-6">
        {/* SVG canvas */}
        <div className="bg-[#0D1422] border border-[#1B2331] rounded-2xl overflow-hidden" style={{ height: 520 }}>
          <svg
            ref={svgRef}
            width="100%"
            height="100%"
            onMouseDown={handleMouseDown}
            onMouseMove={handleMouseMove}
            onMouseUp={handleMouseUp}
            onMouseLeave={handleMouseUp}
            style={{ cursor: isDragging ? "grabbing" : "grab" }}
          >
            <g transform={`translate(${pan.x}, ${pan.y}) scale(${zoom})`}>
              {/* Edges */}
              {NODES.map(node =>
                node.connections.map(targetId => {
                  const target = NODES.find(n => n.id === targetId);
                  if (!target || targetId < node.id) return null;
                  const isHighlighted = selected && (isConnected(node.id) && isConnected(targetId));
                  return (
                    <line
                      key={`${node.id}-${targetId}`}
                      x1={node.x} y1={node.y} x2={target.x} y2={target.y}
                      stroke={isHighlighted ? "#D1A84B" : "#1B2331"}
                      strokeWidth={isHighlighted ? 2 : 1}
                      strokeOpacity={selected && !isHighlighted ? 0.2 : 0.8}
                    />
                  );
                })
              )}

              {/* Nodes */}
              {NODES.map(node => {
                const r = CATEGORY_SIZES[node.category] || 20;
                const color = CATEGORY_COLORS[node.category] || "#8A9BB0";
                const isSelected = selected?.id === node.id;
                const isConn = selected ? isConnected(node.id) : true;
                return (
                  <g
                    key={node.id}
                    onClick={() => setSelected(selected?.id === node.id ? null : node)}
                    style={{ cursor: "pointer" }}
                  >
                    <circle
                      cx={node.x} cy={node.y} r={r}
                      fill={isSelected ? color : `${color}22`}
                      stroke={color}
                      strokeWidth={isSelected ? 3 : 1.5}
                      opacity={!isConn ? 0.25 : 1}
                    />
                    <text
                      x={node.x} y={node.y + r + 14}
                      textAnchor="middle"
                      fill={isConn ? "white" : "#4A5568"}
                      fontSize="11"
                      fontWeight={isSelected ? "700" : "500"}
                    >
                      {node.label}
                    </text>
                  </g>
                );
              })}
            </g>
          </svg>
        </div>

        {/* Info panel */}
        <div className="space-y-4">
          {/* Legend */}
          <div className="bg-[#0D1422] border border-[#1B2331] rounded-2xl p-5">
            <h3 className="text-white font-semibold mb-4 text-sm">Legend</h3>
            <div className="space-y-3">
              {Object.entries(CATEGORY_COLORS).map(([cat, color]) => (
                <div key={cat} className="flex items-center gap-3">
                  <div className="w-4 h-4 rounded-full border-2" style={{ borderColor: color, backgroundColor: `${color}33` }} />
                  <span className="text-[#8A9BB0] text-sm capitalize">{cat}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Selected node info */}
          {selected ? (
            <div className="bg-[#0D1422] border border-[#1B2331] rounded-2xl p-5">
              <div className="flex items-center gap-2 mb-3">
                <div className="w-3 h-3 rounded-full" style={{ backgroundColor: CATEGORY_COLORS[selected.category] }} />
                <span className="text-xs text-[#8A9BB0] capitalize">{selected.category}</span>
              </div>
              <h3 className="text-white font-bold text-lg mb-3">{selected.label}</h3>
              <div>
                <p className="text-[#8A9BB0] text-xs mb-2 uppercase tracking-wider">Connections</p>
                <div className="flex flex-wrap gap-2">
                  {selected.connections.map(connId => {
                    const n = NODES.find(x => x.id === connId);
                    return n ? (
                      <button
                        key={connId}
                        onClick={() => setSelected(n)}
                        className="px-2.5 py-1 bg-[#1B2331] hover:bg-[#D1A84B]/20 text-[#8A9BB0] hover:text-[#D1A84B] rounded-lg text-xs transition-colors"
                      >
                        {n.label}
                      </button>
                    ) : null;
                  })}
                </div>
              </div>
            </div>
          ) : (
            <div className="bg-[#0D1422] border border-[#1B2331] rounded-2xl p-5">
              <p className="text-[#8A9BB0] text-sm">Click any node to explore its connections and related concepts.</p>
            </div>
          )}

          <div className="bg-[#0D1422] border border-[#1B2331] rounded-2xl p-5">
            <p className="text-[#8A9BB0] text-xs leading-relaxed">
              This knowledge web shows pharmacological relationships across body systems. More connections will be added as the platform grows.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
