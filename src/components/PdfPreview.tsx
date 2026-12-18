import { useEffect, useRef, useState } from 'react';
import { downloadBlob, type PdfFile } from '../utils/pdf';

/** Vista previa del PDF: dibuja cada página en pantalla (funciona en celular y computadora). */
export default function PdfPreview({ file, onClose }: { file: PdfFile; onClose(): void }) {
  const box = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<'loading' | 'ok' | 'err'>('loading');

  useEffect(() => {
    let dead = false;
    (async () => {
      try {
        const pdfjs = await import('pdfjs-dist');
        const worker = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default;
        pdfjs.GlobalWorkerOptions.workerSrc = worker;
        const pdf = await pdfjs.getDocument({ data: new Uint8Array(await file.blob.arrayBuffer()) }).promise;
        const el = box.current;
        if (!el || dead) return;
        el.innerHTML = '';
        const width = Math.min(el.clientWidth - 16, 900);
        const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
        for (let i = 1; i <= pdf.numPages; i++) {
          const page = await pdf.getPage(i);
          const scale = width / page.getViewport({ scale: 1 }).width;
          const vp = page.getViewport({ scale: scale * dpr });
          const c = document.createElement('canvas');
          c.width = vp.width; c.height = vp.height;
          c.style.width = width + 'px'; c.style.height = vp.height / dpr + 'px'; c.className = 'pdfpage';
          el.appendChild(c);
          await page.render({ canvasContext: c.getContext('2d')!, viewport: vp }).promise;
          if (dead) return;
        }
        setState('ok');
      } catch {
        if (!dead) setState('err');
      }
    })();
    return () => { dead = true; };
  }, [file]);

  return (
    <div className="pvwrap">
      <div className="pvbar">
        <b>{file.name}</b>
        <button className="btn primary small" onClick={() => downloadBlob(file)}>⬇ Descargar</button>
        <button className="btn small" onClick={onClose}>✕ Cerrar</button>
      </div>
      <div className="pvbody">
        {state === 'loading' && <div className="pvmsg">Preparando vista previa…</div>}
        {state === 'err' && <div className="pvmsg">No se pudo mostrar la vista previa, pero puedes descargar el PDF con el botón de arriba.</div>}
        <div ref={box} />
      </div>
    </div>
  );
}
