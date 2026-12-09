import { actions } from 'astro:actions';
import { useState, type ChangeEvent } from 'react';
import { Banner, Button, Modal } from '@/components/ui';
import { CSV_MAX_BYTES, CSV_MAX_ROWS, type CsvRowError } from './csv';
import { CICLO_LABELS, DIA_LABELS, type RegistroInput } from './registroSchema';

export interface ImportarCsvModalProps {
  open: boolean;
  onClose: () => void;
}

interface PreviewRow extends RegistroInput {
  rowNumber: number;
}

interface PreviewData {
  ok: boolean;
  totalFilas: number;
  filasValidas: number;
  errores: CsvRowError[];
  totalErrores: number;
  muestra: PreviewRow[];
}

export function ImportarCsvModal({ open, onClose }: ImportarCsvModalProps) {
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<PreviewData | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [confirming, setConfirming] = useState(false);

  const resetState = () => {
    setSelectedFile(null);
    setPreview(null);
    setErrorMessage(null);
    setLoadingPreview(false);
    setConfirming(false);
  };

  const handleClose = () => {
    if (confirming) return;
    resetState();
    onClose();
  };

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0] ?? null;
    setPreview(null);
    setErrorMessage(null);

    if (!file) {
      setSelectedFile(null);
      return;
    }

    if (file.size === 0) {
      setSelectedFile(null);
      setErrorMessage('El archivo seleccionado está vacío.');
      return;
    }

    if (file.size > CSV_MAX_BYTES) {
      setSelectedFile(null);
      setErrorMessage('El archivo supera el límite máximo de 1 MB.');
      return;
    }

    setSelectedFile(file);
  };

  const handlePreview = async () => {
    if (!selectedFile || loadingPreview) return;

    setLoadingPreview(true);
    setErrorMessage(null);
    setPreview(null);

    try {
      const formData = new FormData();
      formData.append('archivo', selectedFile);
      formData.append('modo', 'previsualizar');

      const { data, error } = await actions.registro.importar(formData);
      if (error || !data) {
        setErrorMessage(error?.message || 'No se pudo analizar el archivo CSV.');
        return;
      }

      if (data.modo === 'previsualizar') {
        setPreview({
          ok: data.ok,
          totalFilas: data.totalFilas,
          filasValidas: data.filasValidas,
          errores: data.errores,
          totalErrores: data.totalErrores,
          muestra: data.muestra,
        });
      }
    } catch {
      setErrorMessage('Sin conexión: no se pudo previsualizar el archivo CSV.');
    } finally {
      setLoadingPreview(false);
    }
  };

  const handleConfirmImport = async () => {
    if (!selectedFile || !preview?.ok || confirming) return;

    setConfirming(true);
    setErrorMessage(null);

    try {
      const formData = new FormData();
      formData.append('archivo', selectedFile);
      formData.append('modo', 'confirmar');

      const { data, error } = await actions.registro.importar(formData);
      if (error || !data || data.modo !== 'confirmar') {
        setErrorMessage(error?.message || 'No se pudo completar la importación.');
        return;
      }

      window.location.assign(`/progreso?importadas=${data.importadas}`);
    } catch {
      setErrorMessage('Sin conexión: no se pudo importar el archivo CSV.');
    } finally {
      setConfirming(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={handleClose}
      title="Importar registros desde CSV"
      subtitle={`Compatible con la plantilla oficial (06_registro_progreso.csv). Límite: 1 MB y ${CSV_MAX_ROWS} filas. Se inserta en una sola transacción.`}
      maxWidthClass="max-w-3xl"
    >
      <div className="space-y-4">
        <div>
          <label htmlFor="csv-import-file" className="text-navy block text-sm font-bold">
            Archivo CSV (.csv)
          </label>
          <input
            id="csv-import-file"
            name="archivo"
            type="file"
            accept=".csv,text/csv"
            onChange={handleFileChange}
            disabled={loadingPreview || confirming}
            className="border-border text-text mt-1.5 block w-full rounded-lg border bg-white px-3 py-2 text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-slate-100 file:px-3 file:py-1.5 file:text-xs file:font-bold file:text-slate-800 hover:file:bg-slate-200"
          />
          {selectedFile && (
            <p className="text-muted mt-1 text-xs">
              Seleccionado: <strong className="text-navy">{selectedFile.name}</strong> (
              {(selectedFile.size / 1024).toFixed(1)} kB)
            </p>
          )}
        </div>

        {errorMessage && (
          <Banner variant="error" title="Error:">
            <span>{errorMessage}</span>
          </Banner>
        )}

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="secondary"
            disabled={!selectedFile || loadingPreview || confirming}
            onClick={() => void handlePreview()}
          >
            {loadingPreview ? 'Analizando CSV...' : 'Previsualizar CSV'}
          </Button>
          {preview?.ok && (
            <Button
              variant="primary"
              disabled={confirming}
              onClick={() => void handleConfirmImport()}
            >
              {confirming
                ? 'Importando...'
                : `Confirmar importación (${preview.filasValidas} filas)`}
            </Button>
          )}
        </div>

        {preview && (
          <div className="space-y-4 border-t border-slate-200 pt-4">
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-2.5">
                <div className="text-muted text-[0.7rem] font-bold uppercase">Total filas</div>
                <div className="text-navy text-lg font-extrabold">{preview.totalFilas}</div>
              </div>
              <div className="border-teal/30 rounded-xl border bg-[#F0FDFA] p-2.5">
                <div className="text-[0.7rem] font-bold text-[#115E59] uppercase">Válidas</div>
                <div className="text-lg font-extrabold text-[#115E59]">{preview.filasValidas}</div>
              </div>
              <div
                className={`rounded-xl border p-2.5 ${
                  preview.totalErrores > 0
                    ? 'border-red-200 bg-red-50'
                    : 'border-slate-200 bg-slate-50'
                }`}
              >
                <div
                  className={`text-[0.7rem] font-bold uppercase ${
                    preview.totalErrores > 0 ? 'text-red-800' : 'text-muted'
                  }`}
                >
                  Errores
                </div>
                <div
                  className={`text-lg font-extrabold ${
                    preview.totalErrores > 0 ? 'text-red-800' : 'text-navy'
                  }`}
                >
                  {preview.totalErrores}
                </div>
              </div>
            </div>

            {preview.errores.length > 0 && (
              <div className="rounded-xl border border-red-200 bg-red-50 p-3">
                <p className="text-xs font-extrabold text-red-900">
                  Errores detectados (corrige el archivo antes de importar):
                </p>
                <ul className="mt-2 max-h-44 list-disc space-y-1 overflow-y-auto pl-5 text-xs text-red-900">
                  {preview.errores.map((err, idx) => (
                    <li key={`${err.rowNumber}-${idx}`}>
                      <strong>Fila {err.rowNumber}</strong>
                      {err.field ? ` (${err.field})` : ''}: {err.message}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {preview.muestra.length > 0 && (
              <div className="space-y-2">
                <p className="text-navy text-xs font-extrabold">
                  Vista previa ({preview.muestra.length} de {preview.filasValidas} filas válidas):
                </p>
                <div className="border-border max-h-60 overflow-auto rounded-xl border">
                  <table className="w-full border-collapse text-left text-xs">
                    <thead className="sticky top-0 bg-slate-100 font-extrabold text-slate-700">
                      <tr>
                        <th className="px-2.5 py-2">Fila</th>
                        <th className="px-2.5 py-2">Sem / Fase</th>
                        <th className="px-2.5 py-2">Ciclo</th>
                        <th className="px-2.5 py-2">Día</th>
                        <th className="px-2.5 py-2">Sesión</th>
                        <th className="px-2.5 py-2">Min / RPE</th>
                      </tr>
                    </thead>
                    <tbody className="divide-border divide-y bg-white">
                      {preview.muestra.map((row) => (
                        <tr key={row.rowNumber}>
                          <td className="text-muted px-2.5 py-1.5 font-semibold">
                            {row.rowNumber}
                          </td>
                          <td className="px-2.5 py-1.5 font-semibold whitespace-nowrap">
                            Sem {row.semanaNum} · F{row.fase}
                          </td>
                          <td className="px-2.5 py-1.5 whitespace-nowrap">
                            {CICLO_LABELS[row.ciclo]}
                          </td>
                          <td className="px-2.5 py-1.5 whitespace-nowrap">{DIA_LABELS[row.dia]}</td>
                          <td className="px-2.5 py-1.5 font-bold">{row.tipoSesion}</td>
                          <td className="px-2.5 py-1.5 whitespace-nowrap">
                            {row.duracionMin !== null ? `${row.duracionMin}m` : '—'} /{' '}
                            {row.rpe !== null ? `RPE ${row.rpe}` : '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        )}

        <div className="flex justify-end border-t border-slate-200 pt-3">
          <Button variant="secondary" onClick={handleClose} disabled={confirming}>
            Cerrar
          </Button>
        </div>
      </div>
    </Modal>
  );
}
