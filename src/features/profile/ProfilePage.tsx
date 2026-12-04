import { askConfirm } from '../../components/confirm';
import { useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Button, Card, PageHeader } from '../../components/ui';
import { db, getMeta, setMeta } from '../../local/db';
import { importBackupFile } from '../../import/applyImport';
import { cloudEnabled } from '../../sync/supabase';
import { deleteAccount, requestPasswordReset, runSync, signInWithPassword, signOut, signUpWithPassword, useSyncStore } from '../../sync/useSync';
import { retryRejected } from '../../sync/engine';
import { PRIVATE_TABLES, SHARED_TABLES } from '../../model/types';
import { Feedback } from './Feedback';
import { Link } from 'react-router-dom';
import { PRIVACY_VERSION } from '../../legal/operator';
import { supabase } from '../../sync/supabase';
import { Duplicates } from '../gyms/Duplicates';
import { CleanupHint } from '../exercises/ExerciseCleanupPage';
import { Tour } from '../../demo/Tour';
import { hasDemo, loadDemo, removeDemo } from '../../demo/demoData';

export function ProfilePage() {
  const [msg, setMsg] = useState('');
  const [tour, setTour] = useState(false);
  const demo = useLiveQuery(hasDemo, []);
  const hasOwnData = useLiveQuery(async () => (await db.sessions.count()) > 0, []);
  const file = useRef<HTMLInputElement>(null);

  const onImport = async (f: File) => {
    try {
      setMsg(await importBackupFile(JSON.parse(await f.text())));
    } catch (e) {
      setMsg(`Fehler: ${(e as Error).message}`);
    }
  };

  const exportJson = async () => {
    const tables: Record<string, unknown[]> = {};
    for (const t of [...SHARED_TABLES, ...PRIVATE_TABLES]) tables[t] = await db.table(t).toArray();
    tables.meta = await db.meta.toArray();
    const blob = new Blob([JSON.stringify({ format: 'gym-tracker-pro', version: 1, exportedAt: Date.now(), tables })], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `hoptrack-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
  };

  return (
    <>
      <PageHeader title="Profil" />
      <div className="space-y-4">
        <Account />

        <Card className="space-y-2">
          <h2 className="font-semibold">Daten</h2>
          <Duplicates />
          <CleanupHint />
          <Button variant="secondary" className="w-full" onClick={() => file.current?.click()}>
            Sicherung einlesen
          </Button>
          <input
            ref={file}
            type="file"
            accept="application/json,.json"
            className="hidden"
            data-testid="legacy-input"
            onChange={(e) => {
              if (e.target.files?.[0]) onImport(e.target.files[0]);
              e.target.value = '';
            }}
          />
          <p className="text-xs text-slate-500">HopTrack-Sicherung (hoptrack-….json oder hopset-….json) oder Backup der bisherigen App. Vorhandene Daten bleiben erhalten.</p>
          {msg && <p className="text-sm text-slate-300">{msg}</p>}
          <Button variant="secondary" className="w-full" onClick={exportJson}>
            Alle Daten exportieren (JSON)
          </Button>
        </Card>

        <Feedback />

        <Card className="space-y-2">
          <h2 className="font-semibold">Hilfe</h2>
          <Button variant="secondary" className="w-full" onClick={() => setTour(true)}>
            Rundgang ansehen
          </Button>
          {(demo || !hasOwnData) && (
            <Button
              variant="secondary"
              className="w-full"
              onClick={async () => (demo ? (await askConfirm('Beispieldaten entfernen?', { ok: 'Entfernen' })) && removeDemo() : loadDemo())}
            >
              {demo ? 'Beispieldaten entfernen' : 'Beispieldaten laden'}
            </Button>
          )}
        </Card>
        <Card className="space-y-1">
          <h2 className="font-semibold">Rechtliches</h2>
          <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-slate-400">
            {[
              ['datenschutz', 'Datenschutz'],
              ['gesundheit', 'Gesundheitshinweis'],
              ['nutzung', 'Nutzungsregeln'],
              ['impressum', 'Impressum'],
              ['lizenzen', 'Lizenzen'],
            ].map(([s, t]) => (
              <Link key={s} to={`/rechtliches?s=${s}`} className="underline">
                {t}
              </Link>
            ))}
          </div>
        </Card>
        {tour && <Tour onDone={() => setTour(false)} />}
      </div>
    </>
  );
}

function Account() {
  const { auth, state, error, lastSyncAt } = useSyncStore();
  const rejectedList = useLiveQuery(async () => (await getMeta<string[]>('syncRejected')) ?? [], []);
  const rejected = rejectedList?.length ?? 0;
  const [showRejected, setShowRejected] = useState(false);
  const pending = useLiveQuery(() => db.outbox.count(), []);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirmSent, setConfirmSent] = useState(false);
  const [resetSent, setResetSent] = useState(false);
  const [consent, setConsent] = useState(false);
  const [err, setErr] = useState('');
  const valid = /\S+@\S+\.\S+/.test(email) && password.length >= 6;
  const run = async (f: () => Promise<void>) => {
    setErr('');
    setBusy(true);
    try {
      await f();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  if (!cloudEnabled)
    return (
      <Card>
        <h2 className="font-semibold">Lokaler Modus</h2>
        <p className="mt-1 text-sm text-slate-500">
          Konten und Synchronisierung sind noch nicht eingerichtet. Deine Daten liegen nur auf diesem Gerät – exportiere sie regelmäßig.
        </p>
      </Card>
    );

  if (auth)
    return (
      <Card className="space-y-2">
        <h2 className="font-semibold">Konto</h2>
        <p className="text-sm">{auth.user.email}</p>
        {!auth.user.user_metadata?.consent_version && (
          <div className="space-y-2 rounded-xl bg-amber-500/10 p-3 text-xs text-amber-100">
            <p>
              Bitte bestätige: Ich willige ein, dass meine Trainings- und Körperdaten in meinem Konto gespeichert werden. Widerruf jederzeit durch Löschen des Kontos.{' '}
              <Link to="/rechtliches?s=datenschutz" className="underline">
                Datenschutzhinweise
              </Link>
            </p>
            <button
              type="button"
              className="font-semibold text-white underline"
              onClick={() => supabase?.auth.updateUser({ data: { consent_version: PRIVACY_VERSION, consent_at: new Date().toISOString() } })}
            >
              Einwilligen
            </button>
          </div>
        )}
        <p className="text-xs text-slate-500">
          {state === 'syncing'
            ? 'Synchronisiere …'
            : state === 'offline'
              ? 'Offline – wird nachgeholt'
              : state === 'error'
                ? `Fehler: ${error}`
                : lastSyncAt
                  ? `Zuletzt synchronisiert ${new Date(lastSyncAt).toLocaleTimeString('de-DE')}`
                  : ''}
          {pending ? ` · ${pending} Änderungen ausstehend` : ''}
          {rejected ? (
            <>
              {' · '}
              <button type="button" className="underline" onClick={() => setShowRejected(!showRejected)}>
                {rejected} vom Server abgelehnt
              </button>
            </>
          ) : (
            ''
          )}
        </p>
        {showRejected && rejectedList && (
          <div className="space-y-1 rounded-xl bg-black/40 p-2 text-[11px] text-slate-400">
            {rejectedList.map((r, i) => (
              <p key={i} className="break-all">
                {r}
              </p>
            ))}
            <div className="flex gap-4 pt-1">
              <button
                type="button"
                className="font-semibold text-slate-200 underline"
                onClick={async () => {
                  await retryRejected();
                  setShowRejected(false);
                  runSync();
                }}
              >
                Erneut senden
              </button>
              <button
                type="button"
                className="text-slate-300 underline"
                onClick={async () => {
                  await setMeta('syncRejected', []);
                  setShowRejected(false);
                }}
              >
                Liste leeren
              </button>
            </div>
          </div>
        )}
        <div className="flex gap-2">
          <Button variant="secondary" className="flex-1" onClick={() => runSync()}>
            Jetzt synchronisieren
          </Button>
          <Button
            variant="ghost"
            onClick={async () => (await askConfirm('Abmelden? Lokale Daten werden von diesem Gerät entfernt (sie bleiben im Konto).', { ok: 'Abmelden' })) && signOut()}
          >
            Abmelden
          </Button>
        </div>
        <button
          type="button"
          className="w-full pt-1 text-center text-xs text-slate-500 underline"
          onClick={async () => {
            if (
              !(await askConfirm(
                'Konto endgültig löschen? Alle Trainings, Pläne und Körperdaten werden auf dem Server und auf diesem Gerät gelöscht. Das lässt sich nicht rückgängig machen – exportiere deine Daten vorher, wenn du sie behalten willst. Von dir angelegte Gyms und Geräte bleiben für andere erhalten, ohne Bezug zu dir.',
                { ok: 'Endgültig löschen' },
              ))
            )
              return;
            try {
              await deleteAccount();
            } catch (e) {
              alert(`Löschen fehlgeschlagen: ${(e as Error).message}`);
            }
          }}
        >
          Konto löschen
        </button>
      </Card>
    );

  return (
    <Card className="space-y-2">
      <h2 className="font-semibold">Anmelden</h2>
      <p className="text-sm text-slate-500">Mit Konto werden deine Trainings auf allen Geräten synchronisiert. Bisher lokal erfasste Daten werden übernommen.</p>
      <input className="input" type="email" autoComplete="email" placeholder="E-Mail" value={email} onChange={(e) => setEmail(e.target.value)} />
      <input
        className="input"
        type="password"
        autoComplete="current-password"
        placeholder="Passwort (mind. 6 Zeichen)"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
      />
      <Button className="w-full" disabled={!valid || busy} onClick={() => run(() => signInWithPassword(email.trim(), password))}>
        Anmelden
      </Button>
      <Button
        variant="secondary"
        className="w-full"
        disabled={!valid || busy}
        onClick={() =>
          run(async () => {
            if (!consent) throw new Error('Bitte bestätige zuerst die Einwilligung unten.');
            const needsConfirm = await signUpWithPassword(email.trim(), password);
            setConfirmSent(needsConfirm);
          })
        }
      >
        Neues Konto erstellen
      </Button>
      <label className="flex items-start gap-2 text-xs text-slate-400">
        <input type="checkbox" className="mt-0.5 h-4 w-4 shrink-0 accent-white" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
        <span>
          Für ein neues Konto: Ich willige ein, dass meine Trainings- und Körperdaten (z. B. Körpergewicht) in meinem Konto gespeichert werden. Widerruf jederzeit durch Löschen des
          Kontos. Details in den{' '}
          <Link to="/rechtliches?s=datenschutz" className="underline">
            Datenschutzhinweisen
          </Link>
          .
        </span>
      </label>
      {confirmSent && (
        <p className="text-sm text-emerald-300">
          Fast geschafft: Wir haben dir eine E-Mail geschickt. Tippe auf den Link darin (öffnet sich im Browser, das ist okay) und melde dich dann hier mit E-Mail und Passwort an.
        </p>
      )}
      <button
        type="button"
        className="w-full pt-1 text-center text-sm text-slate-400 underline disabled:no-underline disabled:opacity-60"
        disabled={busy}
        onClick={() => {
          if (!/\S+@\S+\.\S+/.test(email)) return setErr('Gib oben deine E-Mail ein, dann schicken wir dir einen Link.');
          run(async () => {
            await requestPasswordReset(email.trim());
            setResetSent(true);
          });
        }}
      >
        Passwort vergessen?
      </button>
      {resetSent && (
        <p className="text-sm text-emerald-300">
          Falls es ein Konto mit dieser E-Mail gibt, ist ein Link unterwegs. Tippe darauf (öffnet sich im Browser, das ist okay), lege ein neues Passwort fest und melde dich dann
          hier an.
        </p>
      )}
      {err && <p className="text-sm text-red-400">{err}</p>}
    </Card>
  );
}
