/**
 * Kurzname eines Studios für Fließtext („Dieselbe Maschine wie in EVO Belgisches Viertel?“):
 * Stadt weglassen, bei langen Namen Füllwörter der Kette („Fitness“, „Gym“ …) streichen.
 */
const FILLER = /\b(fitness|gym|club|studio|sports?|center|centre|studios)\b/gi;

export function shortGymName(g: { name: string; chain?: string; city?: string }, max = 24): string {
  let name = g.name.trim();
  const city = g.city?.trim();
  if (city) {
    name = name
      .replace(new RegExp(`\\s*[-–]?\\s*\\b${city}\\b\\s*[-–]?\\s*`, 'i'), ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }
  if (!name) return g.name;
  if (name.length <= max) return name;
  const chain = g.chain?.trim();
  if (chain && name.toLowerCase().startsWith(chain.toLowerCase())) {
    const rest = name.slice(chain.length).trim();
    const short = chain.replace(FILLER, '').replace(/\s+/g, ' ').trim() || chain;
    return rest ? `${short} ${rest}` : short;
  }
  return name.replace(FILLER, '').replace(/\s+/g, ' ').trim() || name;
}
