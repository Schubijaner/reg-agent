from pydantic import BaseModel, Field


class Finding(BaseModel):
    artifact: str
    item: str
    registry_path: str
    evidence_level: str = "direct"
    timestamp: str | None = None
    anomaly_reason: str | None = None
    is_anomaly: bool | None = None


class ToolTraceEntry(BaseModel):
    tool_name: str
    status: str
    details: str | None = None


class AnalyzeResponse(BaseModel):
    answer: str
    summary: str
    findings: list[Finding] = Field(default_factory=list)
    reasoning: str
    tool_trace: list[ToolTraceEntry] = Field(default_factory=list)
    limitations: list[str] = Field(default_factory=list)
    analyzed_tree: dict | None = None
