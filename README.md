# reg-agent

Initiales Setup fuer den Registry-Agent-PoC gemaess Projektdoku.

## Enthalten
- FastAPI Backend mit `POST /analyze` und `GET /health`
- LangChain ReAct-Agent (OpenAI `gpt-4o`) fuer direkte Fragebeantwortung
- Registry-Analyse über `python-registry` (read-only)
- React/Vite Dashboard mit Falldaten, Hive-Upload, Chat und Ergebnisanzeige

## Projektstruktur
- `app/backend`: API, Agent und Forensik-Tools
- `app/frontend`: UI
- `docs`: Architektur- und Konzeptdoku
- `tests`: Platzhalter fuer Unit/Integration

## Voraussetzungen
- Python 3.11
- Node.js 20+

Hinweis: Die Backend-venv wird im Setup als `.venv311` erstellt, damit die Python-3.11-Interpreter-Version explizit bleibt.

## API-Key sicher ablegen
1. Kopiere `example.env` nach `.env` im Projekt-Root.
2. Trage in `.env` deinen echten OpenAI Key ein.

## Backend starten
```powershell
cd app/backend
py -3.11 -m venv .venv311
.\.venv311\Scripts\Activate.ps1
pip install -r requirements.txt
uvicorn src.main:app --reload --port 8000
```

Endpunkte:
- `POST /analyze` -> direkte Antwort des LangChain-Agenten plus echte Findings/Tool-Trace

## Frontend starten
Neues Terminal:
```powershell
cd app/frontend
npm install
npm run dev
```

Hinweis: Der Button `Gesamtreport generieren` ist aktuell nur ein Platzhalter (Backend-Endpoint nicht aktiv).

## API Beispiel
`POST /analyze` mit `multipart/form-data`:
- `hive_file`: `NTUSER.DAT`
- `question`: freie Frage
- `case_id`: optional
- `investigator`: optional
- `target_system`: optional

Response:
- `answer`
- `summary`
- `findings`
- `reasoning`
- `tool_trace`
- `limitations`

## Wichtige Hinweise
- MVP akzeptiert nur Dateiname `NTUSER.DAT`
- Analyse ist read-only
