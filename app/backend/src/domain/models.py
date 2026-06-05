from pydantic import BaseModel


class AnalysisRequestMeta(BaseModel):
    question: str
    hive_name: str
