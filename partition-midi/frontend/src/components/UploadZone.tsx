import { useRef, useState, type DragEvent } from 'react';

interface Props {
  onFiles: (files: File[]) => void;
  busy: boolean;
}

const ACCEPT = 'image/jpeg,image/png,application/pdf,.jpg,.jpeg,.png,.pdf';

export default function UploadZone({ onFiles, busy }: Props) {
  const fileInput = useRef<HTMLInputElement>(null);
  const cameraInput = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);

  const drop = (event: DragEvent) => {
    event.preventDefault();
    setOver(false);
    if (!busy) onFiles([...event.dataTransfer.files]);
  };
  const input = (ref: typeof fileInput, camera: boolean) => (
    <input
      ref={ref}
      type="file"
      hidden
      accept={camera ? 'image/*' : ACCEPT}
      multiple={!camera}
      capture={camera ? 'environment' : undefined}
      onChange={(event) => {
        onFiles([...(event.target.files ?? [])]);
        event.target.value = ''; // permet de choisir deux fois le même fichier
      }}
    />
  );

  return (
    <div
      onDragOver={(event) => {
        event.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={drop}
      className={`relative overflow-hidden rounded-xl border-2 border-dashed px-6 py-16 text-center transition-colors ${
        over ? 'border-teal-700 bg-teal-50' : 'border-slate-300 bg-white'
      }`}
    >
      {/* Une portée vide, en guise d'invitation. */}
      <div aria-hidden className="absolute inset-x-0 top-6 space-y-1.5 opacity-60">
        {[0, 1, 2, 3, 4].map((line) => (
          <div key={line} className="h-px bg-slate-200" />
        ))}
      </div>
      <p className="relative mt-4 text-lg font-medium">
        {busy ? 'Ouverture du fichier…' : 'Déposez votre partition ici'}
      </p>
      <p className="mt-1 text-slate-600">JPG, PNG ou PDF, jusqu’à 10 pages</p>
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        <button className="btn-primary" disabled={busy} onClick={() => fileInput.current?.click()}>
          Choisir des fichiers
        </button>
        <button
          className="btn-secondary hidden pointer-coarse:inline-flex"
          disabled={busy}
          onClick={() => cameraInput.current?.click()}
        >
          Prendre une photo
        </button>
      </div>
      {input(fileInput, false)}
      {input(cameraInput, true)}
    </div>
  );
}
