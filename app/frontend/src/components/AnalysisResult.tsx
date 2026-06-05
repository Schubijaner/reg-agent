import type { AnalyzeResponse } from "../services/api";

type AnalysisResultProps = {
  result: AnalyzeResponse | null;
};

export function AnalysisResult({ result }: AnalysisResultProps) {
  if (!result) {
    return null;
  }

  const summary = result.summary?.trim();
  const hasDistinctSummary =
    Boolean(summary) && summary !== result.answer && !result.answer.includes(summary ?? "");

  return (
    <section className="card">
      <h2>Ergebnis</h2>
      <h3>Direkte Antwort</h3>
      <p>{result.answer}</p>
      {hasDistinctSummary ? (
        <>
          <h3>Kurzfassung</h3>
          <p>{summary}</p>
        </>
      ) : null}

      <h3>Reasoning</h3>
      <p>{result.reasoning}</p>

      <h3>Findings</h3>
      {result.findings.length === 0 ? (
        <p className="muted">Keine Findings im aktuellen Scope.</p>
      ) : (
        <ul>
          {result.findings.map((finding, idx) => (
            <li key={`${finding.registry_path}-${idx}`} className={finding.is_anomaly ? "highlight" : ""}>
              <strong>{finding.item}</strong> ({finding.artifact}) - {finding.registry_path}
              {finding.is_anomaly ? <span className="badge">Anomalie</span> : null}
              {finding.anomaly_reason ? <div className="muted">{finding.anomaly_reason}</div> : null}
            </li>
          ))}
        </ul>
      )}

      <h3>Limitations</h3>
      <ul>
        {result.limitations.map((limitation, idx) => (
          <li key={idx}>{limitation}</li>
        ))}
      </ul>
    </section>
  );
}
