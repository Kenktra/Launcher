import { useEffect, useState } from 'react';
import { useCustomizerStore } from './customizer/store';
import { useToastStore } from '@/stores/toastStore';

const SECRET_CODE = 'dedsec';

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return Boolean(target.closest('input, textarea, select, [contenteditable="true"]'));
}

/**
 * Easter egg DedSec : taper « dedsec » au clavier, hors d’un champ de saisie.
 * Le thème et le fond secret apparaissent dans les galeries après le déblocage.
 */
export function DedSecEasterEgg() {
  const unlockDedsec = useCustomizerStore((state) => state.unlockDedsec);
  const [burst, setBurst] = useState(false);

  useEffect(() => {
    let buffer = '';
    let timer = 0;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
      if (event.isComposing || isEditableTarget(event.target)) return;
      if (event.key.length !== 1) return;

      buffer = `${buffer}${event.key.toLowerCase()}`.slice(-SECRET_CODE.length);
      if (buffer !== SECRET_CODE) return;
      buffer = '';
      if (useCustomizerStore.getState().dedsecUnlocked) return;

      unlockDedsec();
      setBurst(true);
      timer = window.setTimeout(() => setBurst(false), 1900);

      // Le déblocage applique directement le thème pour montrer la scène.
      const state = useCustomizerStore.getState();
      if (state.accounts[state.activeAccount]) state.selectTheme('dedsec');

      useToastStore.getState().pushToast({
        tone: 'success',
        title: 'Signal pirate détecté',
        description:
          'Easter egg débloqué : le thème DedSec et son fond secret sont maintenant disponibles.',
      });
    };

    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      if (timer) window.clearTimeout(timer);
    };
  }, [unlockDedsec]);

  if (!burst) return null;

  return (
    <div className="dedsec-unlock" aria-hidden="true">
      <span className="dedsec-unlock-scan" />
      <span className="dedsec-unlock-tear dedsec-unlock-tear-a" />
      <span className="dedsec-unlock-tear dedsec-unlock-tear-b" />
      <span className="dedsec-unlock-tear dedsec-unlock-tear-c" />
      <p className="dedsec-unlock-label">SIGNAL ACQUIS // DEDSEC</p>
    </div>
  );
}
