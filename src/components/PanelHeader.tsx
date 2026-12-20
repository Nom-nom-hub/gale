import type { ReactNode } from 'react';
import { X } from 'lucide-react';

type PanelHeaderProps = {
  eyebrow: string;
  title: string;
  tone?: 'mint' | 'aqua' | 'iris';
  right?: ReactNode;
  onClose: () => void;
  closeLabel?: string;
};

export function PanelHeader({
  eyebrow,
  title,
  tone = 'mint',
  right,
  onClose,
  closeLabel = 'Close panel',
}: PanelHeaderProps) {
  return (
    <div className="panel-head">
      <div className="panel-head__copy">
        <p className={`eyebrow eyebrow--${tone}`}>
          <span className="eyebrow__dot" />
          {eyebrow}
        </p>
        <h2 className="panel-head__title" key={title}>
          {title}
        </h2>
      </div>
      <div className="panel-head__right">
        {right}
        <button type="button" className="panel-close" onClick={onClose} aria-label={closeLabel} title={closeLabel}>
          <X size={17} strokeWidth={2.1} />
        </button>
      </div>
    </div>
  );
}
