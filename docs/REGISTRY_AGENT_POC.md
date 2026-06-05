# KI-Agent für automatisierte Registry-Forensik (PoC)

## 1. Projektziel

Dieses Projekt baut einen **Proof-of-Concept (PoC)** für einen agentischen Assistenten, der die manuelle Analyse von Windows-Registry-Hives teilweise automatisiert.

Start-MVP:
- Upload einer Hive-Datei (z. B. `NTUSER.DAT`)
- Eingabe einer Frage in natuerlicher Sprache
- Agent fuehrt passende read-only Analyseschritte aus
- Ausgabe einer verstaendlichen Analyseantwort

Beispiel-Frage:
- "Wurden kürzlich vertrauliche Textdateien geöffnet?"

---

## 2. Scope für Version 1 (MVP)

### In Scope
- Fokus auf `NTUSER.DAT`
- Read-only Auslesen relevanter Schlüssel (z. B. `RecentDocs`)
- Agent mit ReAct-ähnlichem Ablauf (Plan -> Tool-Aufruf -> Interpretation)
- UI mit:
  - Datei-Upload
  - Prompt-Eingabe
  - Start-Button
  - Ergebnisanzeige (Befunde + kurze Schlussfolgerung)

### Out of Scope (später)
- Vollständige Multi-Hive-Korrelation (`SYSTEM`, `SOFTWARE`, `SAM`, `SECURITY`)
- Timeline über viele Artefaktquellen
- Vollautomatische Incident-Scorings
- Live-Analyse laufender Systeme

---

## 3. Architektur (PoC)

## 3.1 Komponenten
1. **Frontend (UI)**
- Nimmt Hive-Datei + Frage entgegen
- Zeigt Tool-Schritte (optional) und Endergebnis

2. **API/Orchestrator (Backend)**
- Validiert Input
- Speichert Upload temporär
- Startet Agent-Workflow
- Liefert Ergebnisse als JSON an UI

3. **LLM-Agent (Reasoning Layer)**
- Plant anhand der Nutzerfrage, welche Registry-Artefakte relevant sind
- Entscheidet, welche Tools aufgerufen werden
- Formuliert aus Rohdaten eine verstaendliche Analyseantwort

4. **Forensik-Tools (Action Layer)**
- Python-Funktionen für read-only Hive-Analyse
- Kernbibliothek: `python-registry`
- Beispiel-Tool: `read_recent_docs(ntuser_path)`
