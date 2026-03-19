import { useState, useEffect } from 'react'
import type FacturaBackendService from '../../services/facturaBackendService'
import type { Factura } from '../../types/facturaWidget'
import { showSuccess, showError } from '../../utils/sweetAlert'

interface ModalVerFacturaProps {
  isOpen: boolean
  onClose: () => void
  factura: Factura | null
  apiService: FacturaBackendService | null
  onCfdiCancel?: (message: string) => void
  onModificarCorreo?: () => void
}

const ModalVerFactura = ({ isOpen, onClose, factura, apiService, onCfdiCancel, onModificarCorreo }: ModalVerFacturaProps) => {
  const [pdfUrl, setPdfUrl] = useState<string | null>(null)
  const [loadingPreview, setLoadingPreview] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [sending, setSending] = useState(false)
  const [confirmEnvio, setConfirmEnvio] = useState(false)
  const [envioMessage, setEnvioMessage] = useState<string | null>(null)
  const [cancelMotivo, setCancelMotivo] = useState<'01' | '02' | '03' | '04'>('02')
  const [cancelFolioSustituto, setCancelFolioSustituto] = useState('')
  const [cancelConfirm, setCancelConfirm] = useState(false)
  const [cancelSending, setCancelSending] = useState(false)
  const [cancelMessage, setCancelMessage] = useState<string | null>(null)

  useEffect(() => {
    if (!isOpen || !factura || !apiService) return
    
    if (!factura.id) {
      setError('La factura no tiene un identificador de CFDI. Puede que no haya sido timbrada aún.')
      setLoadingPreview(false)
      return
    }

    let cancelado = false

    const cargarPdf = async () => {
      setLoadingPreview(true)
      setError(null)
      try {
        const blob = await apiService.descargarCfdiPdf(factura.id as string)
        if (cancelado) return
        const url = URL.createObjectURL(blob)
        setPdfUrl((prev) => {
          if (prev) URL.revokeObjectURL(prev)
          return url
        })
      } catch (err) {
        if (!cancelado) {
          setError(err instanceof Error ? err.message : 'Error desconocido al cargar el PDF')
        }
      } finally {
        if (!cancelado) setLoadingPreview(false)
      }
    }

    cargarPdf()

    return () => {
      cancelado = true
    }
  }, [isOpen, factura, apiService])

  if (!isOpen || !factura) return null

  // Genera el nombre del archivo basado en serie y folio
  const generarNombreArchivo = (extension: string): string => {
    if (factura.serie && factura.folio) {
      return `${factura.serie}-${factura.folio}.${extension}`
    } else if (factura.folio) {
      return `${factura.folio}.${extension}`
    } else {
      return `cfdi-${factura.id}.${extension}`
    }
  }

  const handleDescargarPdf = async () => {
    if (!apiService) {
      setError('No se puede obtener el PDF: el servicio de API no está disponible.')
      return
    }
    if (!factura.id) {
      setError('No se puede obtener el PDF: falta el identificador del CFDI. La factura puede no haber sido timbrada aún.')
      console.error('Factura sin ID:', factura)
      return
    }
    setError(null)
    try {
      const blob = await apiService.descargarCfdiPdf(factura.id)
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = generarNombreArchivo('pdf')
      document.body.appendChild(a)
      a.click()
      document.body.removeChild(a)
      URL.revokeObjectURL(url)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error desconocido al descargar el PDF')
    }
  }

  const handleDescargarXml = async () => {
    if (!apiService) {
      setError('No se puede obtener el XML: el servicio de API no está disponible.')
      return
    }
    if (!factura.id) {
      setError('No se puede obtener el XML: falta el identificador del CFDI. La factura puede no haber sido timbrada aún.')
      return
    }
    try {
      const blob = await apiService.descargarCfdiXml(factura.id)
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = generarNombreArchivo('xml')
      document.body.appendChild(a)
      a.click()
      document.body.removeChild(a)
      URL.revokeObjectURL(url)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error desconocido al descargar el XML')
    }
  }

  // Recopilar todos los emails del cliente (principal + secundarios)
  const obtenerEmailsCliente = (): string[] => {
    const emails: string[] = []
    if (factura.cliente?.email) emails.push(factura.cliente.email)
    if (factura.cliente?.email2) emails.push(factura.cliente.email2)
    if (factura.cliente?.email3) emails.push(factura.cliente.email3)
    return emails
  }

  const emailsCliente = obtenerEmailsCliente()
  const emailsParaEnviar = emailsCliente

  const handleEnviarEmail = async () => {
    if (!apiService || !factura.id) {
      setError('No se puede enviar el CFDI: falta el servicio o el identificador del CFDI.')
      return
    }
    setSending(true)
    setError(null)
    setEnvioMessage(null)
    try {
      if (emailsParaEnviar.length > 1) {
        const result = await apiService.enviarCfdiEmailMultiple(factura.id, emailsParaEnviar)
        if (result.success) {
          setEnvioMessage(result.message || 'CFDI enviado correctamente.')
          await showSuccess(result.message || 'CFDI enviado correctamente.')
        } else {
          setError(result.error || 'Error al enviar CFDI por correo.')
          await showError(result.error || 'Error al enviar CFDI por correo.')
        }
      } else {
        const result = await apiService.enviarCfdiEmail(factura.id, emailsParaEnviar[0])
        if (result.success) {
          setEnvioMessage(result.message || 'CFDI enviado correctamente por correo.')
          await showSuccess(result.message || 'CFDI enviado correctamente por correo.')
        } else {
          setError(result.error || 'Error al enviar CFDI por correo.')
          await showError(result.error || 'Error al enviar CFDI por correo.')
        }
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Error desconocido al enviar CFDI por correo'
      setError(msg)
      await showError(msg)
    } finally {
      setSending(false)
    }
  }

  const handleCancelarCfdi = async () => {
    if (!apiService || !factura.id) {
      setError('No se puede cancelar el CFDI: falta el servicio o el identificador del CFDI.')
      return
    }
    setCancelSending(true)
    setCancelMessage(null)
    setError(null)
    try {
      const result = await apiService.cancelarFactura(
        factura.id,
        cancelMotivo,
        cancelMotivo === '01' ? cancelFolioSustituto : undefined,
      )
      if (result.success) {
        const msg = result.message || 'CFDI cancelado correctamente.'
        setCancelMessage(msg)
        if (onCfdiCancel) {
          onCfdiCancel(msg)
        }
      } else {
        setError(result.error || 'Error al cancelar CFDI.')
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error desconocido al cancelar CFDI')
    } finally {
      setCancelSending(false)
    }
  }

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/40 dark:bg-black/60">
      <div className="bg-white dark:bg-dark-elevated rounded-xl shadow-xl max-w-4xl w-full h-[80vh] flex flex-col">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-dark-border">
          <div>
            <h3 className="text-sm font-medium text-slate-900 dark:text-dark-text">
              CFDI {factura.serie && factura.folio ? `${factura.serie}-${factura.folio}` : factura.id}
            </h3>
            <p className="text-xs text-slate-500 dark:text-dark-muted">
              Receptor: {factura.cliente?.nombre || 'Sin nombre'} ({factura.cliente?.rfc || 'Sin RFC'})
            </p>
          </div>
          <button
            onClick={onClose}
            className="text-slate-500 dark:text-dark-muted hover:text-slate-700 dark:hover:text-dark-subtle text-sm"
          >
            Cerrar
          </button>
        </div>
        <div className="flex flex-col gap-2 px-6 py-3 border-b border-slate-200 dark:border-dark-border">
          <div className="flex items-center justify-between gap-3">
            <div className="flex gap-3">
              <button
                onClick={handleDescargarPdf}
                className="px-4 py-2 bg-slate-900 text-white rounded-lg text-xs font-medium hover:bg-slate-800 disabled:opacity-50"
              >
                Descargar PDF
              </button>
              <button
                onClick={handleDescargarXml}
                className="px-4 py-2 bg-white dark:bg-dark-elevated border border-slate-200 dark:border-dark-border text-slate-700 dark:text-dark-subtle rounded-lg text-xs font-medium hover:bg-slate-50 dark:hover:bg-dark-hover"
              >
                Descargar XML
              </button>
            </div>
            {error && (
              <p className="text-xs text-red-600">{error}</p>
            )}
          </div>
          <div className="flex flex-col gap-2 mt-1 pt-2 border-t border-slate-100 dark:border-dark-border">
            <div className="flex flex-wrap items-center gap-2">
              {onModificarCorreo && (
                <button
                  type="button"
                  onClick={onModificarCorreo}
                  className="px-3 py-1.5 bg-white dark:bg-dark-elevated border border-slate-200 dark:border-dark-border text-slate-700 dark:text-dark-subtle rounded-lg text-xs font-medium hover:bg-slate-50 dark:hover:bg-dark-hover"
                >
                  Modificar correo
                </button>
              )}
            </div>
            <div className="flex items-center justify-between gap-3">
              <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-dark-muted">
                <input
                  type="checkbox"
                  checked={confirmEnvio}
                  onChange={(e) => setConfirmEnvio(e.target.checked)}
                  className="rounded border-slate-300 dark:border-dark-border text-slate-900 focus:ring-slate-900"
                />
                <span>
                  Confirmo que deseo enviar este CFDI
                  {emailsParaEnviar.length > 0 ? (
                    emailsParaEnviar.length === 1
                      ? ` al correo: ${emailsParaEnviar[0]}`
                      : ` a ${emailsParaEnviar.length} correos`
                  ) : ' (modifica el correo del cliente si no tiene ninguno)'}.
                </span>
              </label>
              <button
                onClick={handleEnviarEmail}
                disabled={!confirmEnvio || sending || emailsParaEnviar.length === 0}
                className="px-4 py-2 bg-emerald-600 text-white rounded-lg text-xs font-medium hover:bg-emerald-700 disabled:opacity-50"
              >
                {sending ? 'Enviando...' : `Enviar${emailsParaEnviar.length > 1 ? ` (${emailsParaEnviar.length})` : ''}`}
              </button>
            </div>
            {emailsParaEnviar.length > 0 && (
              <div className="text-xs text-slate-500 dark:text-dark-muted ml-6">
                Se enviará a: {emailsParaEnviar.join(', ')}
              </div>
            )}
          </div>
          {envioMessage && (
            <p className="text-xs text-emerald-700">{envioMessage}</p>
          )}
          {factura.estado !== 'cancelada' && (
            <div className="mt-3 pt-2 border-t border-slate-100 dark:border-dark-border space-y-2">
              <div className="flex items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600 dark:text-dark-muted">
                  <span className="font-medium text-slate-700 dark:text-dark-subtle">Cancelar CFDI</span>
                  <select
                    value={cancelMotivo}
                    onChange={(e) => setCancelMotivo(e.target.value as any)}
                    className="px-2 py-1 border border-slate-200 dark:border-dark-border rounded-md text-xs bg-white dark:bg-dark-input dark:text-dark-text"
                  >
                    <option value="01">01 - Comprobante emitido con errores con relación</option>
                    <option value="02">02 - Comprobante emitido con errores sin relación</option>
                    <option value="03">03 - No se llevó a cabo la operación</option>
                    <option value="04">04 - Operación nominativa relacionada en la factura global</option>
                  </select>
                  {cancelMotivo === '01' && (
                    <input
                      type="text"
                      value={cancelFolioSustituto}
                      onChange={(e) => setCancelFolioSustituto(e.target.value)}
                      placeholder="UID/UUID sustituto"
                      className="px-2 py-1 border border-slate-200 dark:border-dark-border rounded-md text-xs bg-white dark:bg-dark-input dark:text-dark-text w-52"
                    />
                  )}
                </div>
                <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-dark-muted">
                  <input
                    type="checkbox"
                    checked={cancelConfirm}
                    onChange={(e) => setCancelConfirm(e.target.checked)}
                    className="rounded border-slate-300 dark:border-dark-border text-slate-900 focus:ring-slate-900"
                  />
                  <span>Confirmo que deseo cancelar este CFDI.</span>
                </label>
                <button
                  onClick={handleCancelarCfdi}
                  disabled={cancelSending || !cancelConfirm}
                  className="px-4 py-2 bg-red-600 text-white rounded-lg text-xs font-medium hover:bg-red-700 disabled:opacity-50"
                >
                  {cancelSending ? 'Cancelando...' : 'Cancelar CFDI'}
                </button>
              </div>
              {cancelMessage && (
                <p className="text-xs text-red-700">{cancelMessage}</p>
              )}
            </div>
          )}
        </div>
        <div className="flex-1 bg-slate-50 dark:bg-dark-surface">
          {pdfUrl ? (
            <iframe
              src={pdfUrl}
              title="Vista previa CFDI PDF"
              className="w-full h-full border-0"
            />
          ) : loadingPreview ? (
            <div className="h-full flex items-center justify-center text-sm text-slate-500 dark:text-dark-muted">
              Cargando vista previa del PDF...
            </div>
          ) : (
            <div className="h-full flex items-center justify-center text-sm text-slate-500 dark:text-dark-muted">
              No se pudo cargar automáticamente el PDF.
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

export default ModalVerFactura

