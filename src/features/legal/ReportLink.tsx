/** „Melden“ für geteilte Inhalte (Gyms, Geräte) – landet in der Tabelle feedback (Meldeweg nach DSA) */
import { useState } from 'react';
import { Button, Field, Modal } from '../../components/ui';
import { supabase } from '../../sync/supabase';
import { useSyncStore } from '../../sync/useSync';

const REASONS = ['Falsche Angaben', 'Beleidigend oder unangemessen', 'Persönliche Daten (z. B. Privatadresse)', 'Verletzt Rechte (z. B. Marke, Urheberrecht)', 'Sonstiges'];

export function ReportLink({ kind, id, name }: { kind: 'Gym' | 'Gerät'; id: string; name: string }) {
  const { auth } = useSyncStore();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState(REASONS[0]);
  const [text, setText] = useState('');
  const [state, setState] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');
  const [err, setErr] = useState('');

  const send = async () => {
    const message = `[Meldung] ${kind} ${id} „${name}“ – ${reason}${text.trim() ? `: ${text.trim()}` : ''}`;
    setState('sending');
    if (supabase) {
      const { error } = await supabase.from('feedback').insert({
        user_id: auth ? auth.user.id : null,
        email: auth?.user.email ?? null,
        message,
        app_version: __APP_VERSION__,
        user_agent: navigator.userAgent,
      });
      if (error) {
        setErr(error.message);
        setState('error');
      } else setState('sent');
      return;
    }
    try {
      if (navigator.share) await navigator.share({ title: 'Meldung zu HopTrack', text: message });
      else await navigator.clipboard.writeText(message);
      setState('sent');
    } catch {
      setState('idle');
    }
  };

  return (
    <>
      <button type="button" className="text-xs text-slate-500 underline" onClick={() => setOpen(true)}>
        {kind} melden
      </button>
      {open && (
        <Modal open onClose={() => setOpen(false)} title={`${kind} melden`}>
          {state === 'sent' ? (
            <div className="space-y-3 text-sm">
              <p className="text-emerald-400">Danke! Wir schauen uns das an.</p>
              <Button className="w-full" onClick={() => setOpen(false)}>
                Schließen
              </Button>
            </div>
          ) : (
            <div className="space-y-3 text-sm">
              <p className="text-slate-400">„{name}“</p>
              <Field label="Grund">
                <select className="input" value={reason} onChange={(e) => setReason(e.target.value)}>
                  {REASONS.map((r) => (
                    <option key={r}>{r}</option>
                  ))}
                </select>
              </Field>
              <Field label="Details (optional)">
                <textarea className="input" rows={3} maxLength={2000} value={text} onChange={(e) => setText(e.target.value)} placeholder="Was stimmt nicht?" />
              </Field>
              <Button className="w-full" disabled={state === 'sending'} onClick={send}>
                {state === 'sending' ? 'Sende …' : 'Meldung senden'}
              </Button>
              {state === 'error' && <p className="text-red-400">{err}</p>}
            </div>
          )}
        </Modal>
      )}
    </>
  );
}
