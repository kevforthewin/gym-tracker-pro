/**
 * Rechtliches: Gesundheitshinweis, Datenschutz, Nutzungsregeln, Meldestelle, Impressum, Lizenzen.
 * Abschnitt per ?s=<id> direkt ansteuerbar (z. B. /rechtliches?s=datenschutz).
 */
import { useEffect, type ReactNode } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Card, PageHeader } from '../../components/ui';
import { OPERATOR, operatorComplete, PRIVACY_VERSION } from '../../legal/operator';

const SECTIONS = [
  ['gesundheit', 'Gesundheitshinweis'],
  ['datenschutz', 'Datenschutz'],
  ['nutzung', 'Nutzungsregeln'],
  ['melden', 'Inhalte melden'],
  ['impressum', 'Impressum'],
  ['lizenzen', 'Quellen & Lizenzen'],
] as const;

function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <Card id={id} className="scroll-mt-4 space-y-2 text-sm leading-relaxed text-slate-300">
      <h2 className="text-base font-semibold text-white">{title}</h2>
      {children}
    </Card>
  );
}

const H = ({ children }: { children: ReactNode }) => <h3 className="pt-2 font-semibold text-white">{children}</h3>;

function Operator() {
  if (!operatorComplete()) return <p className="italic text-slate-500">Die Anbieterangaben werden vor dem offiziellen Start ergänzt.</p>;
  return (
    <p>
      {OPERATOR.name}
      {OPERATOR.address.map((l) => (
        <span key={l} className="block">
          {l}
        </span>
      ))}
      <span className="block">
        E-Mail:{' '}
        <a className="underline" href={`mailto:${OPERATOR.email}`}>
          {OPERATOR.email}
        </a>
      </span>
      {OPERATOR.phone && <span className="block">Telefon: {OPERATOR.phone}</span>}
    </p>
  );
}

export function LegalPage() {
  const [params] = useSearchParams();
  const nav = useNavigate();
  const s = params.get('s');
  useEffect(() => {
    if (s) document.getElementById(s)?.scrollIntoView();
  }, [s]);

  return (
    <>
      <PageHeader title="Rechtliches" back={() => nav('/profile')} />
      <nav className="mb-4 flex flex-wrap gap-2">
        {SECTIONS.map(([id, t]) => (
          <a
            key={id}
            href={`#${id}`}
            onClick={(e) => {
              e.preventDefault();
              document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });
            }}
            className="rounded-full bg-slate-900 px-3 py-1.5 text-xs text-slate-300"
          >
            {t}
          </a>
        ))}
      </nav>
      <div className="space-y-4">
        <Section id="gesundheit" title="Gesundheitshinweis">
          <p>
            HopTrack ist ein Trainingstagebuch und ersetzt keine ärztliche, physiotherapeutische oder trainerische Beratung. Gewichtsvorschläge, Schätzungen und Technik-Animationen
            sind eine Orientierung – keine Anweisung und keine Diagnose.
          </p>
          <ul className="list-disc space-y-1 pl-5">
            <li>Steigere Gewichte vorsichtig und achte auf saubere Technik. Lass dir Geräte im Zweifel vom Studiopersonal einstellen.</li>
            <li>Brich eine Übung ab, wenn Schmerzen, Schwindel oder ein ungutes Gefühl auftreten.</li>
            <li>Bei Vorerkrankungen, Verletzungen, in der Schwangerschaft oder nach längerer Pause: vorher ärztlich abklären.</li>
          </ul>
          <p>Das Training erfolgt auf eigene Verantwortung.</p>
        </Section>

        <Section id="datenschutz" title="Datenschutz">
          <p className="text-xs text-slate-500">Stand: {PRIVACY_VERSION}</p>
          <H>Verantwortlich</H>
          <Operator />
          <H>Kurz gesagt</H>
          <ul className="list-disc space-y-1 pl-5">
            <li>Keine Werbung, keine Tracker, keine Analyse-Tools, kein Verkauf von Daten.</li>
            <li>Ohne Konto bleiben deine Daten ausschließlich auf deinem Gerät.</li>
            <li>Mit Konto werden sie verschlüsselt übertragen und auf Servern in der EU (Irland) gespeichert. Nur du kannst deine Trainings sehen.</li>
            <li>Du kannst alles jederzeit exportieren und dein Konto in der App löschen.</li>
          </ul>
          <H>Nutzung ohne Konto</H>
          <p>
            Trainings, Pläne, Gyms und Einstellungen werden nur im Speicher deines Browsers bzw. deines Geräts abgelegt. Wir erhalten davon nichts. Wenn du die App im Browser
            nutzt, wird sie über GitHub Pages (GitHub Inc., USA) ausgeliefert; dabei verarbeitet GitHub technisch notwendig deine IP-Adresse (Art. 6 Abs. 1 lit. f DSGVO). GitHub
            ist unter dem EU-US Data Privacy Framework zertifiziert.
          </p>
          <H>Konto und Synchronisierung</H>
          <p>
            Für Konto und Synchronisierung nutzen wir Supabase (Supabase Inc.) als Auftragsverarbeiter, mit Datenspeicherung in der EU (Irland). Gespeichert werden: E-Mail-Adresse,
            Passwort (nur als sicherer Hash), deine Trainings, Sätze, Pläne, Notizen, Cardio-Einheiten, Körpergewicht sowie die Gyms und Geräte, die du nutzt. Zweck ist die
            Bereitstellung der App und die Synchronisierung zwischen deinen Geräten (Art. 6 Abs. 1 lit. b DSGVO).
          </p>
          <p>
            Trainings- und Körperdaten können Gesundheitsdaten sein. Diese speichern wir nur mit deiner ausdrücklichen Einwilligung (Art. 9 Abs. 2 lit. a DSGVO), die du beim
            Erstellen des Kontos gibst. Du kannst sie jederzeit widerrufen, indem du dein Konto löschst; die Rechtmäßigkeit der bis dahin erfolgten Verarbeitung bleibt unberührt.
          </p>
          <p>Für Bestätigungs- und Passwort-Mails verarbeitet Supabase deine E-Mail-Adresse.</p>
          <H>Geteilte Inhalte</H>
          <p>
            Gyms und Geräte, die du anlegst, sind für alle angemeldeten Nutzer sichtbar, damit andere die Geräteliste übernehmen können – ohne Namen, E-Mail oder sonstigen Bezug zu
            dir. Trag dort keine persönlichen Daten ein (z. B. Privatadressen). Deine Trainings, Gewichte, Notizen und selbst angelegten Übungen sind nicht geteilt.
          </p>
          <H>Feedback und Meldungen</H>
          <p>
            Wenn du Feedback oder eine Meldung schickst, speichern wir den Text, App-Version und Browserkennung, mit Konto zusätzlich deine Nutzer-ID und E-Mail-Adresse, damit wir
            antworten können (Art. 6 Abs. 1 lit. f DSGVO – Verbesserung der App, Bearbeitung von Meldungen).
          </p>
          <H>Speicherdauer</H>
          <p>
            Deine Kontodaten speichern wir, bis du dein Konto löschst. Beim Löschen werden alle privaten Daten und der Login sofort entfernt; Feedback wird anonymisiert, von dir
            angelegte Gyms und Geräte bleiben ohne Bezug zu dir erhalten. Technische Protokolle der Dienstleister werden nach deren Fristen gelöscht.
          </p>
          <H>Deine Rechte</H>
          <p>
            Du hast das Recht auf Auskunft, Berichtigung, Löschung, Einschränkung der Verarbeitung, Datenübertragbarkeit (Profil → „Alle Daten exportieren“), Widerspruch gegen
            Verarbeitungen auf Grundlage berechtigter Interessen und Widerruf erteilter Einwilligungen. Außerdem kannst du dich bei einer Datenschutz-Aufsichtsbehörde beschweren,
            etwa der in deinem Bundesland.
          </p>
          <H>Sicherheit</H>
          <p>Alle Verbindungen sind verschlüsselt (TLS). Zugriffsregeln in der Datenbank stellen sicher, dass nur du deine privaten Daten lesen und ändern kannst.</p>
        </Section>

        <Section id="nutzung" title="Nutzungsregeln">
          <p>
            HopTrack ist kostenlos. Wir bemühen uns um eine zuverlässige App, können aber keine ständige Verfügbarkeit oder Fehlerfreiheit zusagen – exportiere wichtige Daten
            regelmäßig.
          </p>
          <p>Wenn du Gyms oder Geräte anlegst oder benennst:</p>
          <ul className="list-disc space-y-1 pl-5">
            <li>nur zutreffende Angaben, keine Werbung,</li>
            <li>keine persönlichen Daten (z. B. Privatadressen, Namen von Personen),</li>
            <li>nichts Beleidigendes oder Rechtswidriges, keine Rechte Dritter verletzen (z. B. fremde Logos oder Fotos).</li>
          </ul>
          <p>
            Wir dürfen Inhalte, die gegen diese Regeln verstoßen, entfernen oder korrigieren und Konten bei wiederholten Verstößen sperren. Du kannst dein Konto jederzeit selbst
            löschen.
          </p>
          <p>
            Gerätenamen und Herstellerbezeichnungen sowie Namen von Studios und Studioketten sind Marken bzw. Namen ihrer Inhaber und dienen nur der Beschreibung. HopTrack steht
            mit ihnen in keiner Verbindung.
          </p>
        </Section>

        <Section id="melden" title="Inhalte melden">
          <p>
            Falsche, unangemessene oder rechtswidrige Angaben zu einem Gym oder Gerät kannst du direkt melden: auf der Gym-Seite unten über „Gym melden“ bzw. im Gerät über „Gerät
            melden“. Wir prüfen jede Meldung zeitnah und entfernen rechtswidrige Inhalte.
          </p>
          {operatorComplete() && (
            <p>
              Alternativ per E-Mail an{' '}
              <a className="underline" href={`mailto:${OPERATOR.email}`}>
                {OPERATOR.email}
              </a>{' '}
              (auch Kontaktstelle nach dem Digital Services Act; Deutsch oder Englisch).
            </p>
          )}
        </Section>

        <Section id="impressum" title="Impressum">
          <p className="text-xs text-slate-500">Angaben gemäß § 5 DDG</p>
          <Operator />
        </Section>

        <Section id="lizenzen" title="Quellen & Lizenzen">
          <ul className="list-disc space-y-1 pl-5">
            <li>3D-Figur: MakeHuman – CC0</li>
            <li>
              Muskelmodelle: BodyParts3D, © The Database Center for Life Science (DBCLS) – CC BY-SA 2.1 JP. Die daraus abgeleiteten Muskeldaten in HopTrack stehen unter derselben
              Lizenz.
            </li>
            <li>Software: React, React Router, three.js, Recharts, supabase-js (MIT) · Dexie (Apache 2.0) · Lucide Icons (ISC)</li>
          </ul>
        </Section>
      </div>
    </>
  );
}
