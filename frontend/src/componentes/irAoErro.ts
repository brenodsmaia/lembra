import { useEffect, useState, type RefObject } from 'react';

/** Depois de uma tentativa de salvar com erro, leva a pessoa ao primeiro campo a corrigir (no celular ele pode estar fora da tela). */
export function useIrAoErro(formulario: RefObject<HTMLElement | null>) {
  const [tentativa, setTentativa] = useState(0);
  useEffect(() => {
    if (!tentativa) return;
    const alvo = formulario.current?.querySelector<HTMLElement>('[aria-invalid="true"], [role="alert"]');
    if (!alvo) return;
    (alvo.querySelector<HTMLElement>('[role="spinbutton"]') ?? alvo).focus({ preventScroll: true }); // campo de data: foca o dia
    alvo.scrollIntoView({ block: 'center' });
  }, [tentativa, formulario]);
  return () => setTentativa((n) => n + 1);
}
