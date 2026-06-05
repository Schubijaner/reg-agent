import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  AlertTriangle,
  BrainCircuit,
  ChevronDown,
  ChevronRight,
  Clock,
  Cpu,
  Database,
  Download,
  FileSearch,
  FileText,
  HardDrive,
  Loader2,
  Play,
  Search,
  ShieldAlert,
  Terminal,
  UploadCloud,
} from "lucide-react";

import { analyzeHive, generateReport, type AnalyzeResponse, type CaseMetadata, type Finding } from "../services/api";

type CaseForm = {
  caseId: string;
  investigator: string;
  targetSystem: string;
};

type ChatRole = "system" | "user" | "agent";

type ChatMessage = {
  role: ChatRole;
  content: string;
};

type EvidenceItem = {
  id: number;
  time: string | null;
  title: string;
  desc: string;
  icon: ReactNode;
  hive: string;
  keyPath: string;
  valueName: string;
  valueData: string;
  hexData: string;
  isAnomaly: boolean;
  anomalyReason?: string | null;
};

const initialCaseForm: CaseForm = {
  caseId: "",
  investigator: "",
  targetSystem: "",
};

function toCaseMetadata(form: CaseForm): CaseMetadata {
  return {
    caseId: form.caseId,
    investigator: form.investigator,
    targetSystem: form.targetSystem,
  };
}

function toHexPreview(value: string): string {
  return Array.from(value)
    .map((character) => character.charCodeAt(0).toString(16).toUpperCase().padStart(2, "0"))
    .join(" ");
}

function buildTimeline(findings: Finding[]): EvidenceItem[] {
  if (findings.length === 0) {
    return [];
  }

  return findings.map((finding, index) => {
    const isAnomaly = Boolean(finding.is_anomaly);

    return {
      id: index + 1,
      time: finding.timestamp ?? null,
      title: isAnomaly ? "Auffaelliger Treffer" : "Registry-Befund",
      desc: isAnomaly
        ? `Hervorgehobene Auffaelligkeit zu ${finding.item}.`
        : `Artefakt ${finding.artifact} verweist auf ${finding.item}.`,
      icon: isAnomaly ? <AlertTriangle size={16} /> : <FileText size={16} />,
      hive: "NTUSER.DAT",
      keyPath: finding.registry_path,
      valueName: finding.item,
      valueData: finding.item,
      hexData: toHexPreview(finding.item),
      isAnomaly,
      anomalyReason: finding.anomaly_reason ?? null,
    };
  });
}

function buildFallbackMessages(fileName: string | null): ChatMessage[] {
  if (!fileName) {
    return [
      {
        role: "system",
        content: "Lade zuerst ein NTUSER.DAT hoch, damit der Analyse-Agent mit der Frage starten kann.",
      },
    ];
  }

  return [
    {
      role: "system",
      content: `Hive ${fileName} erfolgreich importiert. Stelle jetzt Fragen direkt an das Profil.`,
    },
  ];
}

export function Home() {
  const [file, setFile] = useState<File | null>(null);
  const [caseForm, setCaseForm] = useState<CaseForm>(initialCaseForm);
  const [question, setQuestion] = useState("Analysiere auf USB-Datenexfiltration und finde verdächtige Dokumente.");
  const [chatLog, setChatLog] = useState<ChatMessage[]>(buildFallbackMessages(null));
  const [result, setResult] = useState<AnalyzeResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [reportLoading, setReportLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [thoughtExpanded, setThoughtExpanded] = useState(true);
  const [selectedEvidenceId, setSelectedEvidenceId] = useState<number | null>(null);
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  const timeline = useMemo(() => buildTimeline(result?.findings ?? []), [result]);
  const selectedEvidence = useMemo(
    () => timeline.find((item) => item.id === selectedEvidenceId) ?? timeline[0] ?? null,
    [selectedEvidenceId, timeline]
  );

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [chatLog, result, loading]);

  useEffect(() => {
    if (timeline.length > 0) {
      setSelectedEvidenceId(timeline[0].id);
      return;
    }

    setSelectedEvidenceId(null);
  }, [timeline]);

  const statusLabel = !file
    ? "UPLOAD"
    : loading
      ? "ANALYSIERT"
      : result
        ? "BEREIT"
        : "HIVE BEREIT";

  function updateCaseField(field: keyof CaseForm, value: string) {
    setCaseForm((previous) => ({ ...previous, [field]: value }));
  }

  function handleFileChange(selectedFile: File | null) {
    setFile(selectedFile);
    setResult(null);
    setError(null);
    setChatLog(buildFallbackMessages(selectedFile?.name ?? null));
  }

  async function onAnalyze() {
    if (!file) {
      setError("Bitte zuerst NTUSER.DAT hochladen.");
      return;
    }

    if (!question.trim()) {
      setError("Bitte eine Frage eingeben.");
      return;
    }

    try {
      setLoading(true);
      setError(null);

      const metadata = toCaseMetadata(caseForm);
      setChatLog((previous) => [
        ...previous,
        { role: "user", content: question },
        { role: "system", content: "Analyse-Agent startet die Tool-Auswahl und liest das Hive read-only aus." },
      ]);

      const data = await analyzeHive(file, question, metadata);
      setResult(data);
      const summary = data.summary?.trim();
      const hasDistinctSummary =
        Boolean(summary) && summary !== data.answer && !data.answer.includes(summary ?? "");
      const agentContent = hasDistinctSummary ? `${data.answer}\n\nKurzfassung:\n${summary}` : data.answer;
      setChatLog((previous) => [
        ...previous,
        {
          role: "agent",
          content: agentContent,
        },
      ]);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Unbekannter Fehler";
      setError(message);
    } finally {
      setLoading(false);
    }
  }

  async function onGenerateReport() {
    if (!file) {
      setError("Bitte zuerst NTUSER.DAT hochladen.");
      return;
    }

    if (!question.trim()) {
      setError("Bitte eine Frage eingeben.");
      return;
    }

    try {
      setReportLoading(true);
      setError(null);

      const metadata = toCaseMetadata(caseForm);
      const blob = await generateReport(file, question, metadata);
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `gesamtreport_${caseForm.caseId || "registry"}.md`;
      anchor.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Unbekannter Fehler";
      setError(message);
    } finally {
      setReportLoading(false);
    }
  }

  return (
    <div className="dashboard-shell">
      <header className="topbar">
        <div className="brand-block">
          <div className="brand-mark">
            <ShieldAlert size={28} />
          </div>
          <div>
            <h1>
              Forensic<span>AI</span>
            </h1>
            <p>Agentic Registry Analysis System</p>
          </div>
        </div>

        <div className="topbar-status">
          <div className="status-pill">
            <span className={`status-dot ${!file ? "amber" : loading ? "blue" : "green"}`} />
            Status: {statusLabel}
          </div>
          <button className="secondary top-action" onClick={onGenerateReport} disabled={reportLoading || !file}>
            {reportLoading ? <Loader2 size={16} className="spin" /> : <Download size={16} />} Gesamtreport generieren
          </button>
        </div>
      </header>

      <main className="dashboard-grid">
        <aside className="left-column">
          <section className="panel card-panel">
            <h2 className="section-title">
              <Database size={16} /> Falldaten
            </h2>
            <div className="case-card">
              <label>
                <span>Fall-ID</span>
                <input
                  type="text"
                  value={caseForm.caseId}
                  onChange={(event) => updateCaseField("caseId", event.target.value)}
                  placeholder=""
                />
              </label>
              <label>
                <span>Ermittler</span>
                <input
                  type="text"
                  value={caseForm.investigator}
                  onChange={(event) => updateCaseField("investigator", event.target.value)}
                  placeholder=""
                />
              </label>
              <label>
                <span>Zielsystem</span>
                <input
                  type="text"
                  value={caseForm.targetSystem}
                  onChange={(event) => updateCaseField("targetSystem", event.target.value)}
                  placeholder=""
                />
              </label>
            </div>
          </section>

          <section className="panel card-panel">
            <h2 className="section-title">
              <HardDrive size={16} /> Registry Hives
            </h2>

            <label className={`upload-zone ${file ? "loaded" : ""}`}>
              <input
                type="file"
                accept=".dat"
                onChange={(event) => handleFileChange(event.target.files?.[0] ?? null)}
              />
              <UploadCloud size={40} />
              <strong>{file ? "Hive geladen" : "Hives hier ablegen"}</strong>
              <span>{file ? file.name : "Klicken zum Laden von SYSTEM oder NTUSER.DAT"}</span>
            </label>

            {file ? (
              <div className="file-meta">
                <div>
                  <small>Datei</small>
                  <strong>{file.name}</strong>
                </div>
                <div>
                  <small>Groesse</small>
                  <strong>{Math.max(1, Math.round(file.size / 1024))} KB</strong>
                </div>
                <div>
                  <small>Status</small>
                  <strong>Read-only bereit</strong>
                </div>
              </div>
            ) : null}
          </section>
        </aside>

        <section className="center-column panel card-panel">
          <div className="panel-head">
            <h2 className="section-title">
              <BrainCircuit size={16} /> KI-Ermittler
            </h2>
            <div className="panel-head-meta">
              <span className="mini-badge">Chat mit Hive</span>
              <span className="mini-badge dark">{chatLog.length} Nachrichten</span>
            </div>
          </div>

          <div className="chat-body">
            {chatLog.map((message, index) => (
              <div key={`${message.role}-${index}`} className={`chat-row ${message.role}`}>
                <div className="avatar">
                  {message.role === "user" ? <Search size={14} /> : message.role === "system" ? <Database size={14} /> : <ShieldAlert size={14} />}
                </div>
                <div className="chat-bubble">
                  {message.content}
                </div>
              </div>
            ))}

            {loading ? (
              <div className="chat-row system">
                <div className="avatar">
                  <Cpu size={14} />
                </div>
                <div className="chat-bubble trace-bubble">
                  <div className="trace-title">
                    <Loader2 size={12} className="spin" /> Agenten-Gedankengang
                  </div>
                  <p>Analysiere das Hive read-only, rufe die Tools auf und leite eine direkte Antwort ab.</p>
                </div>
              </div>
            ) : null}

            <div ref={chatEndRef} />
          </div>

          <div className="analysis-trace">
            <button className="trace-toggle" onClick={() => setThoughtExpanded((previous) => !previous)}>
              <span className="trace-toggle-label">
                <Cpu size={14} /> Agenten-Trace
              </span>
              {thoughtExpanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
            </button>

            {thoughtExpanded ? (
              <div className="trace-content">
                {result ? (
                  <>
                    <p>
                      <strong>Direkte Antwort:</strong> {result.answer}
                    </p>
                    <p>
                      <strong>Zusammenfassung:</strong> {result.summary}
                    </p>
                    <div className="trace-list">
                      {result.tool_trace.map((trace, index) => (
                        <div key={`${trace.tool_name}-${index}`} className="trace-item">
                          <span>{trace.tool_name}</span>
                          <span>{trace.status}</span>
                          {trace.details ? <small>{trace.details}</small> : null}
                        </div>
                      ))}
                    </div>
                  </>
                ) : (
                  <p className="muted">Nach der ersten Analyse erscheinen hier Antwort, Zusammenfassung und Tool-Trace.</p>
                )}
              </div>
            ) : null}
          </div>

          <div className="query-bar">
            <div className="query-icon">
              <FileSearch size={16} />
            </div>
            <textarea
              value={question}
              onChange={(event) => setQuestion(event.target.value)}
              rows={3}
              disabled={!file || loading || reportLoading}
              placeholder={file ? "Frage fuer dein Hive" : "Bitte erst ein Hive hochladen"}
            />
            <button onClick={onAnalyze} disabled={!file || loading} className="primary analyze-button">
              {loading ? <Loader2 size={16} className="spin" /> : <Play size={16} fill="currentColor" />}
            </button>
          </div>

          {error ? <p className="error-banner">{error}</p> : null}
        </section>

        <aside className="right-column">
          <section className="panel card-panel timeline-panel">
            <h2 className="section-title">
              <Clock size={16} /> Forensische Zeitleiste
            </h2>

            {timeline.length === 0 ? (
              <div className="empty-state">
                <FileSearch size={44} />
                <p>Starte eine Analyse, um hier forensische Beweise und die Zeitleiste zu sehen.</p>
              </div>
            ) : (
              <div className="timeline-list">
                {timeline.map((item) => (
                  <button
                    key={item.id}
                    className={`timeline-item ${selectedEvidence?.id === item.id ? "active" : ""}`}
                    onClick={() => setSelectedEvidenceId(item.id)}
                  >
                    <span className="timeline-dot" />
                    <div className="timeline-main">
                      <span className="timeline-time">{item.time ?? "Zeitstempel nicht vorhanden"}</span>
                      <div className="timeline-title">
                        {item.icon} {item.title}
                      </div>
                      <p>{item.desc}</p>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </section>

          <section className="panel card-panel viewer-panel">
            <h2 className="section-title">
              <Terminal size={16} /> Raw Registry Viewer
            </h2>

            {selectedEvidence ? (
              <div className="viewer">
                <div className="viewer-header">
                  <span>
                    <Database size={14} /> Hive: <strong>{selectedEvidence.hive}</strong>
                  </span>
                  <span className="viewer-badge">Read-Only</span>
                </div>

                <div className="viewer-block">
                  <small>Key Path:</small>
                  <div className="viewer-value path">{selectedEvidence.keyPath}</div>
                </div>

                <div className="viewer-grid">
                  <div>
                    <small>Value Name:</small>
                    <div className="viewer-value">{selectedEvidence.valueName}</div>
                  </div>
                  <div>
                    <small>Data:</small>
                    <div className="viewer-value">{selectedEvidence.valueData}</div>
                  </div>
                </div>

                <div className="viewer-block">
                  <small>Hex View (Auszug):</small>
                  <div className="hex-box">{selectedEvidence.hexData || "—"}</div>
                </div>

                {selectedEvidence.isAnomaly ? (
                  <div className="anomaly-note">
                    <AlertTriangle size={14} />
                    <span>{selectedEvidence.anomalyReason ?? "Auffaelligkeit markiert"}</span>
                  </div>
                ) : null}
              </div>
            ) : (
              <div className="empty-viewer">
                <p>Kein Datensatz ausgewählt. Klicke auf ein Element in der Zeitleiste.</p>
              </div>
            )}
          </section>
        </aside>
      </main>
    </div>
  );
}
