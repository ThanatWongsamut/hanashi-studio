import { useLayoutEffect, useRef, type ComponentProps } from 'react';
import { createPortal } from 'react-dom';
import type { LucideIcon } from 'lucide-react';

export function Icon({ as: Symbol }: { as: LucideIcon }) {
  return (
    <i aria-hidden="true">
      <Symbol />
    </i>
  );
}

type ModalProps = Omit<ComponentProps<'dialog'>, 'open' | 'onClose'> & { onDismiss?: () => void };
export function Modal({ onDismiss, children, ...props }: ModalProps) {
  const target = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const dialog = target.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return createPortal(
    <dialog
      {...props}
      ref={target}
      onCancel={(event) => {
        event.preventDefault();
        onDismiss?.();
      }}
    >
      {children}
    </dialog>,
    document.body
  );
}
