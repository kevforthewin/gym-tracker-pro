import { tr } from '../i18n';
/**
 * Eigener Bestätigungsdialog statt window.confirm – in der installierten iPhone-App (Home-Bildschirm)
 * erscheinen System-Dialoge nicht zuverlässig, dann passiert beim Tippen scheinbar nichts.
 * Verwendung: `if (!(await askConfirm('Wirklich löschen?'))) return;`
 */
import { useEffect, useState } from 'react';
import { Button, Modal } from './ui';

type Req = { message: string; ok: string; danger: boolean; resolve: (v: boolean) => void };
let push: ((r: Req) => void) | null = null;

export function askConfirm(message: string, opts: { ok?: string; danger?: boolean } = {}): Promise<boolean> {
  return new Promise((resolve) => {
    const r = { message, ok: opts.ok ?? 'Ja', danger: opts.danger ?? true, resolve };
    if (push) push(r);
    else resolve(window.confirm(message));
  });
}

/** einmal in der App einhängen */
export function ConfirmHost() {
  const [req, setReq] = useState<Req | null>(null);
  useEffect(() => {
    push = setReq;
    return () => {
      push = null;
    };
  }, []);
  const done = (v: boolean) => {
    req?.resolve(v);
    setReq(null);
  };
  return (
    <Modal open={!!req} onClose={() => done(false)} title={tr('Bist du sicher?')}>
      <p className="mb-4 text-[15px] leading-relaxed text-slate-300">{req?.message}</p>
      <div className="flex gap-2">
        <Button variant="secondary" className="flex-1" onClick={() => done(false)}>
          {tr('Abbrechen')}
        </Button>
        <Button className={`flex-1 ${req?.danger ? '!bg-red-500 !text-white' : ''}`} onClick={() => done(true)}>
          {req?.ok}
        </Button>
      </div>
    </Modal>
  );
}
