type UploadPanelProps = {
  file: File | null;
  onFileChange: (file: File | null) => void;
};

export function UploadPanel({ file, onFileChange }: UploadPanelProps) {
  return (
    <section className="card">
      <h2>Hive Upload</h2>
      <p className="muted">Aktuell wird nur NTUSER.DAT unterstuetzt.</p>
      <input
        type="file"
        accept=".dat"
        onChange={(event) => {
          const selected = event.target.files?.[0] ?? null;
          onFileChange(selected);
        }}
      />
      <p className="file-label">{file ? `Ausgewaehlt: ${file.name}` : "Keine Datei ausgewaehlt"}</p>
    </section>
  );
}
