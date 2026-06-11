import React, { useRef, useEffect, useState } from "react";
import Tree from "react-d3-tree";
import type { AnalyzedTreeNode } from "../services/api";

type Props = {
  tree?: AnalyzedTreeNode | null;
  onNodeClick?: (node: AnalyzedTreeNode) => void;
};

export default function AnalyzedTreeD3({ tree, onNodeClick }: Props) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [dimensions, setDimensions] = useState<{ width: number; height: number }>({ width: 800, height: 500 });

  useEffect(() => {
    function update() {
      if (!containerRef.current) return;
      const rect = containerRef.current.getBoundingClientRect();
      setDimensions({ width: Math.max(320, rect.width), height: Math.max(240, rect.height) });
    }
    update();
    const observer = new ResizeObserver(update);
    if (containerRef.current) {
      observer.observe(containerRef.current);
    }
    window.addEventListener("resize", update);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", update);
    };
  }, []);

  if (!tree) return <div className="empty-state">Kein Baum verfügbar</div>;

  const data = [tree as any];

  const renderNode = ({ nodeDatum, toggleNode }: any) => {
    const name = nodeDatum.name ?? "";
    const type = nodeDatum.type ?? "registry";
    const count = nodeDatum.count ?? 0;
    return (
      <g>
        <circle r={10} fill={type === "file" ? "#6EE7B7" : "#cbd5e1"} stroke="#111827" strokeWidth={1} />
        <foreignObject x={-100} y={16} width={200} height={60} style={{ overflow: "visible" }}>
          <div className="tree-node" onClick={() => onNodeClick?.(nodeDatum)}>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              <div className="tree-node-title" title={name}>{name}</div>
              {count > 0 ? <div className="tree-node-badge">{count}</div> : null}
            </div>
            <div className="tree-node-meta">{type}</div>
          </div>
        </foreignObject>
      </g>
    );
  };

  return (
    <div className="tree-d3-container" ref={containerRef}>
      <Tree
        data={data}
        dimensions={dimensions}
        orientation="vertical"
        translate={{ x: dimensions.width / 2, y: Math.max(40, Math.round(dimensions.height * 0.18)) }}
        nodeSize={{ x: 220, y: 140 }}
        separation={{ siblings: 1.1, nonSiblings: 1.4 }}
        pathFunc="elbow"
        zoomable={true}
        collapsible={true}
        initialDepth={2}
        renderCustomNodeElement={renderNode}
      />
    </div>
  );
}
