import { useEffect, useRef, useState } from 'react';
import { publicUrl, signedUrl, uploadImage, type Bucket } from '../lib/storage';
import { useUi } from './ui';
import { errMsg } from '../lib/supabase';

export function StorageImg({ bucket, path, className = '', contain = false }: { bucket: Bucket; path: string; className?: string; contain?: boolean }) {
  const [url, setUrl] = useState<string | null>(bucket === 'vehiculos' ? publicUrl(bucket, path) : null);
  useEffect(() => { if (bucket !== 'vehiculos') signedUrl(bucket, path).then(setUrl); }, [bucket, path]);
  if (!url) return <div className={`animate-pulse bg-slate-200 ${className}`} />;
  return <img src={url} alt="" className={`${contain ? 'object-contain' : 'object-cover'} ${className}`} loading="lazy" />;
}

export function PhotoField({ bucket, folder, value, onChange, disabled }: { bucket: Bucket; folder: string; value: string[]; onChange: (v: string[]) => void; disabled?: boolean }) {
  const { toast } = useUi(); const [busy, setBusy] = useState(false);
  const cam = useRef<HTMLInputElement>(null), gal = useRef<HTMLInputElement>(null);
  const add = async (files: FileList | null) => {
    if (!files?.length) return; setBusy(true); const out = [...value];
    for (const f of Array.from(files)) { try { out.push(await uploadImage(bucket, f, folder)); } catch (e) { toast('No se pudo subir la foto: ' + errMsg(e), true); } }
    onChange(out); setBusy(false);
  };
  return (
    <div>
      <div className="flex flex-wrap gap-2">
        {value.map((p, i) => (
          <div key={p} className="relative h-16 w-20 overflow-hidden rounded-lg border border-slate-200">
            <StorageImg bucket={bucket} path={p} className="h-full w-full" />
            {!disabled && <button type="button" onClick={() => onChange(value.filter((_, j) => j !== i))} className="absolute right-0.5 top-0.5 h-5 w-5 rounded-full bg-black/60 text-xs text-white">×</button>}
          </div>
        ))}
        {!value.length && <span className="text-xs text-slate-400">Sin fotos</span>}
      </div>
      {!disabled && (
        <div className="mt-2 flex flex-wrap gap-2">
          <button type="button" disabled={busy} onClick={() => cam.current?.click()} className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-navy hover:bg-slate-50">📷 Tomar foto</button>
          <button type="button" disabled={busy} onClick={() => gal.current?.click()} className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-navy hover:bg-slate-50">🖼 Subir desde galería</button>
          {busy && <span className="text-xs text-slate-500">Subiendo…</span>}
          <input ref={cam} type="file" accept="image/*" capture="environment" hidden onChange={e => { add(e.target.files); e.target.value = ''; }} />
          <input ref={gal} type="file" accept="image/*" multiple hidden onChange={e => { add(e.target.files); e.target.value = ''; }} />
        </div>
      )}
    </div>
  );
}
