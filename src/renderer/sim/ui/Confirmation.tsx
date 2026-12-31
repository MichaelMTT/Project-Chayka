import { useId, useLayoutEffect, useRef } from "react";
import { fail, useFranchise, type Ask } from "./store";

export function Confirmation({ request }: { request: Ask & { origin: HTMLElement | null } }) {
  const label = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const confirm = useRef<HTMLButtonElement>(null);
  const cancel = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    const element = dialog.current!;
    element.showModal();
    cancel.current?.focus({ preventScroll: true });
    return () => {
      element.close();
      if (request.origin?.isConnected) request.origin.focus({ preventScroll: true });
    };
  }, [request]);

  const dismiss = () => useFranchise.setState({ ask: null });
  return (
    <dialog
      ref={dialog}
      className="fx-message"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby={label}
      onCancel={(event) => {
        event.preventDefault();
        dismiss();
      }}
      onKeyDown={(event) => {
        event.stopPropagation();
        if (event.key !== "Tab") return;
        event.preventDefault();
        (document.activeElement === cancel.current ? confirm : cancel).current?.focus();
      }}
    >
      <span id={label}>{request.text}</span>
      <button
        ref={confirm}
        onClick={async () => {
          if (useFranchise.getState().ask !== request) return;
          dismiss();
          try {
            await request.run();
          } catch (error) {
            fail(error);
          }
        }}
      >
        {request.yes}
      </button>
      <button ref={cancel} onClick={dismiss}>
        Cancel
      </button>
    </dialog>
  );
}
