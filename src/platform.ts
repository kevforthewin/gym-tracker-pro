/**
 * Läuft HopTrack als native App (Capacitor-Hülle für App Store / Play Store) oder im Browser?
 * In der nativen App ist location.origin z. B. capacitor://localhost – für Links nach außen
 * (E-Mail-Bestätigung, Passwort zurücksetzen, Plan teilen) wird deshalb die Web-Adresse genutzt.
 */
import { Capacitor } from '@capacitor/core';

export const isNative = Capacitor.isNativePlatform();

export const WEB_URL = 'https://kevforthewin.github.io/hoptrack/';

/** Öffentliche Adresse der App, unter der Links aus E-Mails und geteilte Pläne öffnen */
export function publicAppUrl(): string {
  return isNative ? WEB_URL : window.location.origin + window.location.pathname;
}
