import React from "react";

type Props = {
  visible: boolean;
  onClose: () => void;
  title?: string;
  children?: React.ReactNode;
};

export default function DetailModal({ visible, onClose, title, children }: Props) {
  if (!visible) return null;
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <h3>{title ?? "Details"}</h3>
          <button className="secondary" onClick={onClose}>
            Schließen
          </button>
        </div>
        <div className="modal-body">{children}</div>
      </div>
    </div>
  );
}
