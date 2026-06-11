import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  AlertTriangle,
  BrainCircuit,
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
import AnalyzedTreeD3 from "../components/AnalyzedTreeD3";
import DetailModal from "../components/DetailModal";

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
  if (!findings || findings.length === 0) return [];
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

export default function Home() {
  const [file, setFile] = useState<File | null>(null);
  const [caseForm, setCaseForm] = useState<CaseForm>(initialCaseForm);
  const [question, setQuestion] = useState("");
  const [chatLog, setChatLog] = useState<ChatMessage[]>(buildFallbackMessages(null));
  const [result, setResult] = useState<AnalyzeResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [reportLoading, setReportLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedEvidenceId, setSelectedEvidenceId] = useState<number | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [modalContent, setModalContent] = useState<Finding | null>(null);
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

  const statusLabel = !file ? "UPLOAD" : loading ? "ANALYSIERT" : result ? "BEREIT" : "HIVE BEREIT";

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
      const hasDistinctSummary = Boolean(summary) && summary !== data.answer && !data.answer.includes(summary ?? "");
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
                <input type="text" value={caseForm.caseId} onChange={(e) => updateCaseField("caseId", e.target.value)} />
              </label>
              <label>
                <span>Ermittler</span>
                <input type="text" value={caseForm.investigator} onChange={(e) => updateCaseField("investigator", e.target.value)} />
              </label>
              <label>
                <span>Zielsystem</span>
                <input type="text" value={caseForm.targetSystem} onChange={(e) => updateCaseField("targetSystem", e.target.value)} />
              </label>
            </div>
          </section>

          <section className="panel card-panel">
            <h2 className="section-title">
              <HardDrive size={16} /> Registry Hives
            </h2>

            <label className={`upload-zone ${file ? "loaded" : ""}`}>
              <input type="file" accept=".dat" onChange={(event) => handleFileChange(event.target.files?.[0] ?? null)} />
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
                <div className="chat-bubble">{message.content}</div>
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

          <div className="query-bar">
            <div className="query-icon">
              <FileSearch size={16} />
            </div>
            <textarea value={question} onChange={(e) => setQuestion(e.target.value)} rows={3} disabled={!file || loading || reportLoading} placeholder={file ? "Frage fuer dein Hive" : "Bitte erst ein Hive hochladen"} />
            <button onClick={onAnalyze} disabled={!file || loading} className="primary analyze-button">
              {loading ? <Loader2 size={16} className="spin" /> : <Play size={16} fill="currentColor" />}
            </button>
          </div>

          {error ? <p className="error-banner">{error}</p> : null}
        </section>

        <aside className="right-column">
          <section className="panel card-panel timeline-panel">
            <h2 className="section-title">
              <Clock size={16} /> Befunde
            </h2>

            {timeline.length === 0 ? (
              <div className="empty-state">
                <FileSearch size={44} />
                <p>Starte eine Analyse, um hier passende Befunde anzuzeigen.</p>
              </div>
            ) : (
              <div className="timeline-list">
                {timeline.map((item) => {
                  const finding = result?.findings?.[item.id - 1] ?? null;
                  return (
                    <div key={item.id} className={`timeline-item ${selectedEvidence?.id === item.id ? "active" : ""}`} onClick={() => setSelectedEvidenceId(item.id)}>
                      <span className="timeline-dot" />
                      <div className="timeline-main">
                        <span className="timeline-time">{item.time ?? "Zeitstempel nicht vorhanden"}</span>
                        <div className="timeline-title">{item.icon} {item.title}</div>
                        <p>{item.desc}</p>
                        <div style={{ marginTop: 8 }}>
                          <button className="secondary" onClick={(e) => { e.stopPropagation(); setModalContent(finding); setModalOpen(true); }}>Details</button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          <section className="panel card-panel tree-panel">
            <h2 className="section-title"><Terminal size={16} /> Analyzed Tree</h2>
            {result?.analyzed_tree ? (
              <AnalyzedTreeD3 tree={result.analyzed_tree as any} onNodeClick={(node) => {
                if ((node as any).path) {
                  setModalContent({ artifact: (node as any).type === "file" ? "File" : "RegistryNode", item: (node as any).name ?? (node as any).path ?? "", registry_path: (node as any).path ?? "", evidence_level: "derived" } as unknown as Finding);
                  setModalOpen(true);
                }
              }} />
            ) : (
              <div className="empty-viewer"><p>Keine Baumdaten verfügbar. Führe eine Analyse aus.</p></div>
            )}
          </section>
        </aside>

        <DetailModal visible={modalOpen} onClose={() => setModalOpen(false)} title="Detailansicht">
          {modalContent ? (
            <div style={{ display: "grid", gap: 8 }}>
              <div><strong>Artifact:</strong> {modalContent.artifact}</div>
              <div><strong>Item:</strong> {modalContent.item}</div>
              <div><strong>Registry Path / Path:</strong> {modalContent.registry_path ?? "—"}</div>
              <div><strong>Evidence Level:</strong> {modalContent.evidence_level}</div>
              {modalContent.anomaly_reason ? <div><strong>Anomaly Reason:</strong> {modalContent.anomaly_reason}</div> : null}
            </div>
          ) : (<div>Keine Details</div>)}
        </DetailModal>
      </main>
    </div>
  );
}
