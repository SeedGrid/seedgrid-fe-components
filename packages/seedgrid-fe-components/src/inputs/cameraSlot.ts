// Uma camera ligada por vez na pagina. Celulares so entregam imagem para uma: com varias abertas as outras
// ficam pretas ou congeladas. Quem chega primeiro liga; as demais esperam e podem tomar a vez.

type Listener = (live: boolean) => void;

const waiting: Listener[] = [];
let holder: Listener | null = null;

export type CameraSlot = {
  /** Passa a camera para esta instancia, desligando a que estava ligada. */
  take: () => void;
  /** Sai da fila; se estava com a camera, a proxima da fila liga sozinha. */
  leave: () => void;
};

export function joinCameraSlot(listener: Listener): CameraSlot {
  waiting.push(listener);
  holder ??= listener;
  listener(holder === listener);
  return {
    take: () => {
      if (holder === listener) return;
      const previous = holder;
      holder = listener;
      previous?.(false);
      listener(true);
    },
    leave: () => {
      const index = waiting.indexOf(listener);
      if (index < 0) return;
      waiting.splice(index, 1);
      if (holder !== listener) return;
      holder = waiting[0] ?? null;
      holder?.(true);
    }
  };
}
