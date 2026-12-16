import React, { useEffect, useState } from 'react';

export type ModalOrigin = 'bottom' | 'top-right' | 'top' | 'center';

interface Props {
  open: boolean;
  origin?: ModalOrigin;
  compact?: boolean;
  bare?: boolean;
  onClose: () => void;
  children: React.ReactNode;
}

export const FloatingModal: React.FC<Props> = ({
  open,
  origin = 'bottom',
  compact = false,
  bare = false,
  onClose,
  children
}) => {
  const [rendered, setRendered] = useState(open);
  const [phase, setPhase] = useState<'enter' | 'exit'>('enter');

  useEffect(() => {
    if (open) {
      setRendered(true);
      setPhase('enter');
    } else if (rendered) {
      setPhase('exit');
      const timer = window.setTimeout(() => {
        setRendered(false);
      }, 250);
      return () => window.clearTimeout(timer);
    }
  }, [open, rendered]);

  if (!rendered) return null;

  return (
    <div
      className={`sheet-backdrop ${phase === 'exit' ? 'is-exiting' : ''}`}
      onClick={onClose}
    >
      {bare ? (
        <div
          className={`sheet-stack origin-${origin} ${
            phase === 'exit' ? 'is-exiting' : ''
          }`}
          onClick={(e) => e.stopPropagation()}
        >
          {children}
        </div>
      ) : (
        <div
          className={`sheet-panel ${compact ? 'compact' : ''} origin-${origin} ${
            phase === 'exit' ? 'is-exiting' : ''
          }`}
          onClick={(e) => e.stopPropagation()}
        >
          {children}
        </div>
      )}
    </div>
  );
};
