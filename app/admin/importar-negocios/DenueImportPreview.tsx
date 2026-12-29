'use client';

import { useState } from 'react';

import { parsePreparedDenue, states, type Row, type State } from './preparedDenue';
import { listDenueBatches, openDenueBatch, saveDenueBatch } from './actions';

export default function DenueImportPreview() {
  const [rows, setRows] = useState<Row[]>([]);
  const [state, setState] = useState<State | 'all'>('all');
  const [error, setError] = useState('');
  const [reading, setReading] = useState(false);
  const [csv, setCsv] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [batches, setBatches] = useState<Awaited<ReturnType<typeof listDenueBatches>>>();

  async function run(operation: () => Promise<void>) {
    setError('');
    setNotice('');
    setBusy(true);
    try {
      await operation();
    } catch {
      setError('No se pudo completar la operación. Revisa tu sesión e intenta de nuevo.');
    } finally {
      setBusy(false);
    }
  }

  const filtered = state === 'all' ? rows : rows.filter((row) => row.state === state);

  return (
    <section className="mx-auto max-w-5xl space-y-5">
      <header>
        <h1 className="text-2xl font-bold text-slate-900">Importar negocios</h1>
        <p className="mt-1 text-sm text-slate-600">Revisa un CSV preparado del DENUE. Puedes guardar el lote para revisión. Las fichas no se publican desde esta pantalla.</p>
      </header>
      <div className="rounded-xl border border-slate-200 bg-white p-4">
        <label className="block text-sm font-semibold" htmlFor="denue-file">Archivo CSV del DENUE</label>
        <input id="denue-file" type="file" accept=".csv,text/csv" disabled={reading || busy} className="mt-2 block w-full text-sm"
          onChange={async (event) => {
            const file = event.currentTarget.files?.[0];
            setError('');
            setRows([]);
            setCsv('');
            setNotice('');
            setState('all');
            if (!file) return;
            setReading(true);
            try {
              if (file.size > 2 * 1024 * 1024) throw new Error('El archivo debe pesar menos de 2 MB.');
              const text = await file.text();
              setRows(parsePreparedDenue(text));
              setCsv(text);
            } catch (problem) {
              setError(problem instanceof Error ? problem.message : 'No se pudo leer el archivo.');
            } finally {
              setReading(false);
            }
          }} />
        {error && <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}
      </div>
      <div className="flex flex-wrap gap-2">
        {csv && rows.length <= 50 && (
          <button type="button" disabled={reading || busy} className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
            onClick={() => void run(async () => {
              const result = await saveDenueBatch(csv);
              if (!result.ok) { setError(result.message); return; }
              setCsv('');
              setNotice(result.existing ? 'Este lote ya estaba guardado.' : 'Lote guardado para revisión.');
              setBatches(await listDenueBatches());
            })}>Guardar lote para revisión</button>
        )}
        <button type="button" disabled={reading || busy} className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold disabled:opacity-60"
          onClick={() => void run(async () => setBatches(await listDenueBatches()))}>Lotes guardados</button>
      </div>
      {csv && rows.length > 50 && <p className="text-sm text-slate-600">Para guardar, usa un lote de hasta 50 registros.</p>}
      {notice && <p role="status" className="text-sm text-emerald-700">{notice}</p>}
      {batches && (
        <section aria-label="Lotes guardados">
          {batches.length === 0 && <p className="text-sm text-slate-600">Aún no hay lotes guardados.</p>}
          {batches.map((batch) => (
            <button key={batch.id} type="button" disabled={reading || busy}
              className="block min-h-11 rounded p-2 text-left text-sm font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-60"
              onClick={() => void run(async () => {
                setRows(await openDenueBatch(batch.id));
                setState('all');
                setCsv('');
                setNotice('Lote guardado abierto.');
              })}>{batch.date} · {batch.count} registros · {batch.id.slice(0, 8)}</button>
          ))}
        </section>
      )}
      {rows.length > 0 && (
        <div className="space-y-3">
          <label className="flex flex-wrap items-center gap-2 text-sm font-semibold">
            Estado
            <select className="rounded-lg border border-slate-300 bg-white p-2" value={state}
              onChange={(event) => setState(event.target.value as State | 'all')}>
              <option value="all">Todos ({rows.length})</option>
              {Object.entries(states).map(([value, label]) => (
                <option key={value} value={value}>{label} ({rows.filter((row) => row.state === value).length})</option>
              ))}
            </select>
          </label>
          <p aria-live="polite" className="text-sm text-slate-600">
            {filtered.length > 50 ? `Primeros 50 de ${filtered.length} registros.` : `${filtered.length} registros.`}
          </p>
          <ul className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white">
            {filtered.slice(0, 50).map((row) => (
              <li key={row.id} className="space-y-1 p-4 text-sm text-slate-700">
                <p className="font-semibold text-slate-900">{row.name || 'Sin nombre comercial'}</p>
                <p>{[row.activity, row.address].filter(Boolean).join(' · ')}</p>
                <p>{states[row.state]}{row.match && ` · ${row.match}`}</p>
                {row.state === "candidato" && <p className="text-slate-500">Propiedad y actividad sin confirmar</p>}
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
