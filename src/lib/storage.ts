import { supabase } from './supabase';

export type Bucket = 'vehiculos' | 'documentos' | 'inspecciones';

export async function resizeImage(file: File, max = 1400): Promise<Blob> {
  try {
    const bmp = await createImageBitmap(file); const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
    const cv = document.createElement('canvas'); cv.width = Math.round(bmp.width * k); cv.height = Math.round(bmp.height * k);
    cv.getContext('2d')!.drawImage(bmp, 0, 0, cv.width, cv.height);
    return await new Promise<Blob>((res, rej) => cv.toBlob(b => (b ? res(b) : rej(new Error('No se pudo procesar la imagen'))), 'image/jpeg', 0.82));
  } catch { return file; }
}
export async function uploadImage(bucket: Bucket, file: File, folder: string): Promise<string> {
  const blob = await resizeImage(file);
  const path = `${folder}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.jpg`;
  const { error } = await supabase.storage.from(bucket).upload(path, blob, { contentType: 'image/jpeg', upsert: false });
  if (error) throw error;
  return path;
}
export const publicUrl = (bucket: Bucket, path: string) => supabase.storage.from(bucket).getPublicUrl(path).data.publicUrl;
const cache = new Map<string, { url: string; exp: number }>();
export async function signedUrl(bucket: Bucket, path: string): Promise<string | null> {
  const k = bucket + '/' + path; const c = cache.get(k); if (c && c.exp > Date.now()) return c.url;
  const { data } = await supabase.storage.from(bucket).createSignedUrl(path, 3600);
  if (!data) return null; cache.set(k, { url: data.signedUrl, exp: Date.now() + 3000 * 1000 }); return data.signedUrl;
}
export async function removeFile(bucket: Bucket, path: string) { await supabase.storage.from(bucket).remove([path]); }
