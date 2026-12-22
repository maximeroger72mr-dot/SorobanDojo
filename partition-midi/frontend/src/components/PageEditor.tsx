import { useEffect, useRef } from 'react';
import { ReactCrop } from 'react-image-crop';
import 'react-image-crop/dist/ReactCrop.css';
import { NO_EDITS, render, type Edits, type Page } from '../lib/pages';

interface Props {
  page: Page;
  onChange: (edits: Edits) => void;
}

function Slider(props: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  onChange: (value: number) => void;
}) {
  const { label, value, min, max, step = 1, unit = '', onChange } = props;
  return (
    <label className="block">
      <span className="flex justify-between text-sm">
        <span className="font-medium">{label}</span>
        <span className="tabular-nums text-slate-600">
          {value.toLocaleString('fr-FR')}
          {unit}
        </span>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(event) => onChange(event.target.valueAsNumber)}
      />
    </label>
  );
}

export default function PageEditor({ page, onChange }: Props) {
  const holder = useRef<HTMLCanvasElement>(null);
  const { edits, source } = page;
  const { quarterTurns, tilt, contrast, brightness, blackAndWhite } = edits;
  const set = (change: Partial<Edits>) => onChange({ ...edits, ...change });

  // L'aperçu est calculé en taille réduite ; le recadrage est dessiné par-dessus.
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      const target = holder.current;
      if (!target) return;
      const preview = render(
        source,
        { quarterTurns, tilt, contrast, brightness, blackAndWhite },
        1200,
      );
      target.width = preview.width;
      target.height = preview.height;
      target.getContext('2d')!.drawImage(preview, 0, 0);
    });
    return () => cancelAnimationFrame(frame);
  }, [source, quarterTurns, tilt, contrast, brightness, blackAndWhite]);

  const turn = (by: number) => set({ quarterTurns: (quarterTurns + by + 4) % 4, crop: undefined });

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_17rem]">
      <div className="panel flex items-start justify-center overflow-hidden bg-slate-200 p-3">
        <ReactCrop
          crop={edits.crop}
          onChange={(_, crop) => set({ crop })}
          // Un simple clic laisse un cadre minuscule : on l'écarte au relâchement. Pas dans
          // onComplete, que la bibliothèque appelle aussi dès le début du tracé.
          onDragEnd={() => {
            const { crop } = edits;
            if (crop && (crop.width < 1 || crop.height < 1)) set({ crop: undefined });
          }}
          ariaLabels={{
            cropArea: 'Zone conservée, déplaçable avec les flèches',
            nwDragHandle: 'Coin haut gauche',
            nDragHandle: 'Bord haut',
            neDragHandle: 'Coin haut droit',
            eDragHandle: 'Bord droit',
            seDragHandle: 'Coin bas droit',
            sDragHandle: 'Bord bas',
            swDragHandle: 'Coin bas gauche',
            wDragHandle: 'Bord gauche',
          }}
        >
          <canvas
            ref={holder}
            role="img"
            aria-label={`Aperçu : ${page.name}`}
            className="max-h-[70vh] max-w-full"
          />
        </ReactCrop>
      </div>

      <div className="space-y-5">
        <div>
          <p className="text-sm font-medium">Rotation</p>
          <div className="mt-1 grid grid-cols-2 gap-2">
            <button className="btn-secondary" onClick={() => turn(-1)}>
              <span aria-hidden>↺</span> Gauche
            </button>
            <button className="btn-secondary" onClick={() => turn(1)}>
              <span aria-hidden>↻</span> Droite
            </button>
          </div>
        </div>
        <Slider
          label="Inclinaison"
          unit="°"
          min={-10}
          max={10}
          step={0.5}
          value={tilt}
          onChange={(value) => set({ tilt: value })}
        />
        <Slider
          label="Contraste"
          min={-50}
          max={100}
          value={contrast}
          onChange={(value) => set({ contrast: value })}
        />
        <Slider
          label="Luminosité"
          min={-50}
          max={50}
          value={brightness}
          onChange={(value) => set({ brightness: value })}
        />
        <label className="flex min-h-11 items-center gap-3">
          <input
            type="checkbox"
            className="size-5 accent-teal-800"
            checked={blackAndWhite}
            onChange={(event) => set({ blackAndWhite: event.target.checked })}
          />
          <span className="font-medium">Noir et blanc</span>
        </label>
        <p className="text-sm text-slate-600">
          Pour recadrer, tracez un rectangle autour des portées. Le serveur redresse la page et
          efface les ombres tout seul : ne retouchez que si l’image reste difficile à lire.
        </p>
        <button className="btn-secondary w-full" onClick={() => onChange(NO_EDITS)}>
          Annuler les retouches
        </button>
      </div>
    </div>
  );
}
