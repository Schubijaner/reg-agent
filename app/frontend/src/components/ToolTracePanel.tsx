import type { ToolTrace } from "../services/api";

type ToolTracePanelProps = {
  entries: ToolTrace[];
};

export function ToolTracePanel({ entries }: ToolTracePanelProps) {
  if (entries.length === 0) {
    return null;
  }

  return (
    <section className="card">
      <h2>Tool Trace</h2>
      <ul>
        {entries.map((entry, idx) => (
          <li key={`${entry.tool_name}-${idx}`}>
            <strong>{entry.tool_name}</strong>: {entry.status}
            {entry.details ? ` (${entry.details})` : ""}
          </li>
        ))}
      </ul>
    </section>
  );
}
