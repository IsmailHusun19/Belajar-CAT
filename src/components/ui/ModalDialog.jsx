import { useEffect, useId, useRef } from 'react'
import { X } from 'lucide-react'

/**
 * Dialog modal menggunakan elemen native <dialog> + showModal().
 * Browser menangani focus trap, Esc, top-layer, backdrop, dan pengembalian fokus.
 */
export default function ModalDialog({
  open,
  onClose,
  title,
  description,
  children,
  actions,
  maxWidth = 'max-w-md',
}) {
  const ref = useRef(null)
  const titleId = useId()

  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    if (open && !dialog.open) {
      dialog.showModal()
    } else if (!open && dialog.open) {
      dialog.close()
    }
  }, [open])

  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    const handleCancel = (e) => {
      e.preventDefault()
      onClose?.()
    }
    const handleClose = () => {
      dialog.returnValue = ''
      onClose?.()
    }
    dialog.addEventListener('cancel', handleCancel)
    dialog.addEventListener('close', handleClose)
    return () => {
      dialog.removeEventListener('cancel', handleCancel)
      dialog.removeEventListener('close', handleClose)
    }
  }, [onClose])

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      className={`m-auto max-h-[calc(100dvh-1.5rem)] w-[calc(100%-1.5rem)] overflow-y-auto rounded-2xl border border-line-strong bg-surface p-0 text-fg shadow-2xl sm:max-h-[calc(100dvh-3rem)] sm:w-[calc(100%-2rem)] ${maxWidth}`}
    >
      <div className="p-4 sm:p-6">
        <div className="flex items-start justify-between gap-3">
          <h1 id={titleId} className="min-w-0 text-base font-semibold tracking-tight text-fg sm:text-lg">
            {title}
          </h1>
          <button
            type="button"
            onClick={() => onClose?.()}
            aria-label="Tutup dialog"
            className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg text-muted transition hover:bg-elevated hover:text-fg"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        {description && <p className="mt-2 text-xs leading-relaxed text-muted sm:text-sm">{description}</p>}
        {children && <div className="mt-3.5 sm:mt-4">{children}</div>}
        {actions && <div className="mt-5 flex flex-wrap justify-end gap-2.5 sm:mt-6">{actions}</div>}
      </div>
    </dialog>
  )
}
