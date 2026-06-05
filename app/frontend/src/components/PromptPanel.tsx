type PromptPanelProps = {
  question: string;
  onQuestionChange: (value: string) => void;
};

export function PromptPanel({ question, onQuestionChange }: PromptPanelProps) {
  return (
    <section className="card">
      <h2>Frage</h2>
      <textarea
        value={question}
        onChange={(event) => onQuestionChange(event.target.value)}
        rows={4}
        placeholder="Stelle eine Frage zu deinem Hive..."
      />
    </section>
  );
}
