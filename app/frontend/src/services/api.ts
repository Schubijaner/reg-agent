export type Finding = {
  artifact: string;
  item: string;
  registry_path: string;
  evidence_level: string;
  timestamp?: string | null;
  is_anomaly?: boolean;
  anomaly_reason?: string | null;
};

export type ToolTrace = {
  tool_name: string;
  status: string;
  details?: string;
};

export type AnalyzedTreeNode = {
  name: string;
  path?: string;
  type?: "registry" | "file";
  children?: AnalyzedTreeNode[];
};

export type AnalyzeResponse = {
  answer: string;
  summary: string;
  findings: Finding[];
  reasoning: string;
  tool_trace: ToolTrace[];
  limitations: string[];
  analyzed_tree?: AnalyzedTreeNode | null;
};

export type CaseMetadata = {
  caseId: string;
  investigator: string;
  targetSystem: string;
};

function appendCaseMetadata(body: FormData, metadata?: CaseMetadata) {
  if (!metadata) {
    return;
  }

  body.append("case_id", metadata.caseId);
  body.append("investigator", metadata.investigator);
  body.append("target_system", metadata.targetSystem);
}

export async function analyzeHive(
  file: File,
  question: string,
  metadata?: CaseMetadata
): Promise<AnalyzeResponse> {
  const body = new FormData();
  body.append("hive_file", file);
  body.append("question", question);
  appendCaseMetadata(body, metadata);

  const response = await fetch("/analyze", {
    method: "POST",
    body,
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(text || "Analyse fehlgeschlagen");
  }

  return (await response.json()) as AnalyzeResponse;
}

export async function generateReport(
  file: File,
  question: string,
  metadata?: CaseMetadata
): Promise<Blob> {
  const body = new FormData();
  body.append("hive_file", file);
  body.append("question", question);
  appendCaseMetadata(body, metadata);

  const response = await fetch("/report", {
    method: "POST",
    body,
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(text || "Report konnte nicht generiert werden");
  }

  return await response.blob();
}
