import { NextRequest, NextResponse } from 'next/server';
import Anthropic from '@anthropic-ai/sdk';
import { readFileSync } from 'fs';
import { join } from 'path';

const client = new Anthropic();

const MOOD_TAGS: Record<string, string[]> = {
  Party: ['party', 'late_night', 'drinks', 'vibes'],
  Art: ['art', 'culture', 'jazz', 'views', 'vibes'],
  'Low Energy': ['low_energy', 'romantic', 'food', 'drinks', 'day_trip'],
  Vibes: ['vibes', 'drinks', 'food', 'jazz', 'culture'],
  Adventure: ['adventure', 'outdoor', 'day_trip', 'views', 'culture'],
};

const KEYWORD_RULES: { keywords: string[]; tags: string[] }[] = [
  { keywords: ['danc', 'club', 'sunrise', '4am', 'midnight', 'late night', 'party', 'nightlife'], tags: ['party', 'late_night', 'drinks', 'vibes'] },
  { keywords: ['hungover', 'hangover', 'coffee', 'pastry', 'pastries', 'slow', 'lazy', 'cozy', 'gentle', 'quiet', 'brunch', 'croissant'], tags: ['low_energy', 'food', 'drinks', 'romantic'] },
  { keywords: ['gallery', 'galleries', 'museum', 'art', 'bookshop', 'book', 'culture', 'exhibition', 'proust', 'literary'], tags: ['art', 'culture', 'views', 'vibes'] },
  { keywords: ['wander', 'drift', 'music', 'jazz', 'vibe', 'chill', 'no plan', 'aimless', 'stroll'], tags: ['vibes', 'drinks', 'food', 'jazz', 'culture'] },
  { keywords: ['explore', 'adventure', 'hidden', 'discover', 'unknown', 'off the beaten', 'never been', 'find'], tags: ['adventure', 'outdoor', 'day_trip', 'views', 'culture'] },
];

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function inferTagsFromMood(mood: string): string[] {
  const lower = mood.toLowerCase();
  const matched = new Set<string>();
  for (const { keywords, tags } of KEYWORD_RULES) {
    if (keywords.some((k) => lower.includes(k))) {
      tags.forEach((t) => matched.add(t));
    }
  }
  return [...matched];
}

export async function POST(req: NextRequest) {
  try {
    const { mood, weather, location, neighborhoodName } = await req.json();

    const raw = readFileSync(join(process.cwd(), 'paris_recommendations.json'), 'utf-8');
    const data = JSON.parse(raw);
    const allRecs: Record<string, unknown>[] = data.recommendations;

    const moodTags = MOOD_TAGS[mood as string] ?? inferTagsFromMood(mood as string);

    let filtered =
      moodTags.length > 0
        ? allRecs.filter((r) => (r.tags as string[])?.some((t) => moodTags.includes(t)))
        : [...allRecs];

    if (filtered.length < 15) {
      const extras = allRecs.filter(
        (r) => !filtered.includes(r) && (r.tags as string[])?.includes('vibes')
      );
      filtered = [...filtered, ...extras];
    }

    if (location) {
      const { lat, lon } = location as { lat: number; lon: number };
      filtered.sort((a, b) => {
        const ca = a.coordinates as { lat: number; lng: number } | undefined;
        const cb = b.coordinates as { lat: number; lng: number } | undefined;
        if (!ca) return 1;
        if (!cb) return -1;
        return haversineKm(lat, lon, ca.lat, ca.lng) - haversineKm(lat, lon, cb.lat, cb.lng);
      });
    }

    filtered = filtered.slice(0, 35);

    const weatherStr = weather
      ? `${(weather as Record<string, unknown>).temperature}°C, ${(weather as Record<string, unknown>).description}, wind ${(weather as Record<string, unknown>).windspeed} km/h`
      : 'weather unknown';

    const coordStr = location
      ? `${(location as Record<string, number>).lat.toFixed(4)}, ${(location as Record<string, number>).lon.toFixed(4)}`
      : 'unknown';

    const prompt = `You are a personal Parisian day planner for two stylish women visiting Paris.

Current conditions:
- Mood: ${mood}
- Weather: ${weatherStr}
- User location: ${neighborhoodName ? `${neighborhoodName}, Paris` : 'Paris'} (coordinates: ${coordStr})

Below are personally vetted Paris recommendations. These are your PRIMARY source — only suggest places from this list:

${JSON.stringify(filtered, null, 2)}

Create a curated day itinerary with 4–6 stops. Return ONLY valid JSON (no markdown, no code fences, no explanation outside the JSON):

{
  "theme": "A short evocative phrase capturing the day (e.g. 'A golden afternoon adrift in the Marais')",
  "intro": "2–3 sentences setting the mood and tone, considering the weather and the specific mood described",
  "stops": [
    {
      "time": "10:00",
      "period": "Morning",
      "name": "exact venue name from the recommendations list",
      "category": "category value from the recommendations",
      "neighborhood": "neighborhood value from the recommendations",
      "address": "address value from the recommendations",
      "description": "2–3 sentences on why this place fits the mood, what to order or do, what makes it special",
      "tip": "one insider tip — use the 'note' or 'special' field from the recommendations when available"
    }
  ]
}

Rules:
- Only use venues that appear in the provided list — never invent places
- Interpret the mood freely and literally — if they say 'hungover and need coffee', lean into restorative cafes
- Consider the weather when balancing indoor vs outdoor choices
- The user is currently in ${neighborhoodName ? neighborhoodName : 'Paris'} — start the day nearby and create a logical geographic flow from there
- Use Morning, Afternoon, Evening (or Night for late spots) as period labels
- Surface the 'note' and 'special' fields from recommendations as tips whenever possible`;

    const message = await client.messages.create({
      model: 'claude-sonnet-4-5',
      max_tokens: 2048,
      messages: [{ role: 'user', content: prompt }],
    });

    const text = message.content[0].type === 'text' ? message.content[0].text : '';

    let itinerary;
    try {
      itinerary = JSON.parse(text);
    } catch {
      const match = text.match(/\{[\s\S]*\}/);
      if (match) {
        itinerary = JSON.parse(match[0]);
      } else {
        throw new Error('Could not parse itinerary from model response');
      }
    }

    return NextResponse.json(itinerary);
  } catch (err: unknown) {
    console.error('Itinerary API error:', err);
    const message = err instanceof Error ? err.message : 'Internal error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
