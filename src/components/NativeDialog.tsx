import { useEffect, useId, useRef, type ReactNode } from 'react'
import { X } from 'lucide-react'

interface NativeDialogProps {
  open: boolean
  title: string
  onClose: () => void
  children: ReactNode
}

/**
 * Native <dialog> wrapper following Modern Web Guidance (`dialog`):
 * - Opens via showModal() so browser handles inert background, focus trap, Esc, and focus return.
 * - Uses closedby="any" with a pointer-coordinate light-dismiss fallback for browsers without closedBy.
 * - Uses <h1> inside dialog scope with aria-labelledby (no redundant role="dialog" or aria-modal).
 */
export function NativeDialog({ open, title, onClose, children }: NativeDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const titleId = useId()

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return

    if (open && !dialog.open) {
      if (typeof dialog.showModal === 'function') {
        dialog.showModal()
      } else {
        dialog.setAttribute('open', '')
      }
    } else if (!open && dialog.open) {
      dialog.close()
    }
  }, [open])

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return

    const handleClose = () => {
      dialog.returnValue = ''
      onClose()
    }

    dialog.addEventListener('close', handleClose)

    // Progressive light-dismiss fallback for browsers lacking HTMLDialogElement.prototype.closedBy
    let cleanupFallback: (() => void) | undefined
    if (typeof HTMLDialogElement !== 'undefined' && !('closedBy' in HTMLDialogElement.prototype)) {
      let pressedOutside = false
      const isOutside = (e: PointerEvent) => {
        const rect = dialog.getBoundingClientRect()
        return (
          e.clientX < rect.left ||
          e.clientX > rect.right ||
          e.clientY < rect.top ||
          e.clientY > rect.bottom
        )
      }
      const onPointerDown = (e: PointerEvent) => {
        pressedOutside = isOutside(e)
      }
      const onPointerUp = (e: PointerEvent) => {
        if (pressedOutside && isOutside(e) && dialog.open) {
          dialog.close()
        }
        pressedOutside = false
      }
      dialog.addEventListener('pointerdown', onPointerDown)
      dialog.addEventListener('pointerup', onPointerUp)
      cleanupFallback = () => {
        dialog.removeEventListener('pointerdown', onPointerDown)
        dialog.removeEventListener('pointerup', onPointerUp)
      }
    }

    return () => {
      dialog.removeEventListener('close', handleClose)
      cleanupFallback?.()
    }
  }, [onClose])

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      {...({ closedby: 'any' } as Record<string, string>)}
    >
      <div className="dialog-header">
        <h1 id={titleId}>{title}</h1>
        <button
          type="button"
          className="btn btn-sm"
          onClick={onClose}
          aria-label={`Close ${title}`}
        >
          <X size={16} aria-hidden="true" />
        </button>
      </div>
      <div className="dialog-body">{children}</div>
    </dialog>
  )
}
