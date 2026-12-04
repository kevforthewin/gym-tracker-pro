/**
 * Anbieterangaben für Impressum und Datenschutzerklärung (§ 5 DDG, Art. 13 DSGVO).
 * Vor dem öffentlichen Start ausfüllen – solange leer, zeigt die App „Angaben folgen“.
 */
export const OPERATOR = {
  name: '',
  /** Zeilen der ladungsfähigen Anschrift, z. B. ['Musterstraße 1', '50667 Köln'] */
  address: [] as string[],
  email: '',
  /** zweiter schneller Kontaktweg (Telefon) – optional, wenn ein Kontaktformular angeboten wird */
  phone: '',
};

export const operatorComplete = () => !!(OPERATOR.name && OPERATOR.address.length && OPERATOR.email);

/** Version der Datenschutzhinweise – wird mit der Einwilligung im Konto gespeichert */
export const PRIVACY_VERSION = '2026-12';
