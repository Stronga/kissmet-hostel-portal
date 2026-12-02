import type { ReactNode } from "react";
import { Modal } from "../../design-system/react/Modal";

export function ConfirmDialog({
  open,
  title,
  description,
  children,
  footer,
  size = "default",
  showCloseButton = false,
  onClose
}: {
  open: boolean;
  title: string;
  description?: string;
  children: ReactNode;
  footer?: ReactNode;
  size?: "default" | "wide";
  showCloseButton?: boolean;
  onClose: () => void;
}) {
  return (
    <Modal open={open} title={title} description={description} onClose={onClose} showCloseButton={showCloseButton} size={size} footer={footer}>
      {children}
    </Modal>
  );
}
