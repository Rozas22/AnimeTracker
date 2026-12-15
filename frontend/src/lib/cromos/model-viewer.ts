// Carga perezosa del visor 3D (<model-viewer>) para modelos .glb de Meshy.
// Lo comparten el sobre 3D (PackViewer3D) y el emblema de Maestría
// (MasteryEmblem3D): solo se descarga cuando hay un modelo que enseñar.

let loader: Promise<boolean> | null = null;

/** Carga model-viewer una vez (y el descompresor Draco desde este dominio). */
export function loadModelViewer(): Promise<boolean> {
  if (!loader) {
    loader = import('@google/model-viewer')
      .then((mod) => {
        const MV = (mod as unknown as { ModelViewerElement?: { dracoDecoderLocation: string } }).ModelViewerElement;
        if (MV) MV.dracoDecoderLocation = '/decoders/draco/';
        return true;
      })
      .catch(() => false);
  }
  return loader;
}

/** Comprueba si el .glb está subido antes de pedir el visor (sin él no se carga nada). */
const modelExists = new Map<string, Promise<boolean>>();
export function checkModel(src: string): Promise<boolean> {
  if (!modelExists.has(src)) {
    modelExists.set(
      src,
      fetch(src, { method: 'HEAD' })
        .then((r) => r.ok && !String(r.headers.get('content-type') ?? '').includes('text/html'))
        .catch(() => false)
    );
  }
  return modelExists.get(src)!;
}
