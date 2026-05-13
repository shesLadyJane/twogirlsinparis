'use client';

import { useEffect, useRef, useState } from 'react';

interface WeatherData {
  temperature: number;
  windspeed: number;
  weathercode: number;
  description: string;
  emoji: string;
}

interface LocationData {
  lat: number;
  lon: number;
}

interface ItineraryStop {
  time: string;
  period: string;
  name: string;
  category: string;
  neighborhood: string;
  address: string;
  description: string;
  tip?: string;
}

interface ItineraryData {
  theme: string;
  intro: string;
  stops: ItineraryStop[];
}

const QUICK_FILLS = [
  { label: 'Party', phrase: 'ready to dance until sunrise', color: 'bg-[#D4A8AE] text-[#3A1018]' },
  { label: 'Low Energy', phrase: 'hungover and need coffee and pastries', color: 'bg-[#B8C4B0] text-[#243020]' },
  { label: 'Vibes', phrase: 'wandering with no plans and good music', color: 'bg-[#C0B4CC] text-[#281C38]' },
  { label: 'Art', phrase: 'want to get lost in galleries and hidden bookshops', color: 'bg-[#CEC0A0] text-[#342810]' },
  { label: 'Adventure', phrase: "ready to explore somewhere we've never been", color: 'bg-[#A8C0C8] text-[#102830]' },
];

function getWeatherInfo(code: number): { description: string; emoji: string } {
  if (code === 0) return { description: 'Clear sky', emoji: '☀️' };
  if (code <= 3) return { description: 'Partly cloudy', emoji: '⛅' };
  if (code <= 48) return { description: 'Foggy', emoji: '🌫️' };
  if (code <= 55) return { description: 'Drizzle', emoji: '🌦️' };
  if (code <= 65) return { description: 'Rainy', emoji: '🌧️' };
  if (code <= 75) return { description: 'Snowy', emoji: '❄️' };
  if (code <= 82) return { description: 'Showers', emoji: '🌦️' };
  return { description: 'Stormy', emoji: '⛈️' };
}

function getCategoryEmoji(category: string): string {
  const map: Record<string, string> = {
    bar: '🍷',
    wine_bar: '🍷',
    bar_tabac: '☕',
    restaurant: '🍽️',
    cafe: '☕',
    museum: '🏛️',
    gallery: '🖼️',
    shop: '🛍️',
    market: '🛒',
    park: '🌿',
    viewpoint: '🗼',
  };
  const key = category.toLowerCase().replace(/\s+/g, '_');
  return map[key] ?? '✦';
}

export default function Home() {
  const [location, setLocation] = useState<LocationData | null>(null);
  const [weather, setWeather] = useState<WeatherData | null>(null);
  const [neighborhoodName, setNeighborhoodName] = useState<string | null>(null);
  const [moodText, setMoodText] = useState('');
  const [submittedMood, setSubmittedMood] = useState<string | null>(null);
  const [itinerary, setItinerary] = useState<ItineraryData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [locationDenied, setLocationDenied] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!navigator.geolocation) {
      setLocationDenied(true);
      setLocation({ lat: 48.8566, lon: 2.3522 });
      return;
    }
    navigator.geolocation.getCurrentPosition(
      ({ coords: { latitude, longitude } }) => {
        setLocation({ lat: latitude, lon: longitude });
      },
      () => {
        setLocationDenied(true);
        setLocation({ lat: 48.8566, lon: 2.3522 });
      },
      { timeout: 8000 }
    );
  }, []);

  useEffect(() => {
    if (!location || locationDenied) return;
    const { lat, lon } = location;
    fetch(
      `https://nominatim.openstreetmap.org/reverse?lat=${lat}&lon=${lon}&format=json`,
      { headers: { 'User-Agent': 'TwoGirlsInParis/1.0' } }
    )
      .then((r) => r.json())
      .then((data) => {
        const addr = data.address ?? {};
        const name = addr.neighbourhood ?? addr.suburb ?? addr.quarter ?? addr.city_district ?? null;
        setNeighborhoodName(name);
      })
      .catch(() => {});
  }, [location, locationDenied]);

  useEffect(() => {
    if (!location) return;
    const { lat, lon } = location;
    fetch(
      `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current_weather=true`
    )
      .then((r) => r.json())
      .then((data) => {
        const cw = data.current_weather;
        const { description, emoji } = getWeatherInfo(cw.weathercode);
        setWeather({
          temperature: Math.round(cw.temperature),
          windspeed: Math.round(cw.windspeed),
          weathercode: cw.weathercode,
          description,
          emoji,
        });
      })
      .catch(() => {});
  }, [location]);

  const handleSubmit = async (mood: string) => {
    const trimmed = mood.trim();
    if (!trimmed) return;

    setSubmittedMood(trimmed);
    setItinerary(null);
    setError(null);
    setLoading(true);

    try {
      const res = await fetch('/api/itinerary', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mood: trimmed, weather, location, neighborhoodName }),
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || 'Failed to generate itinerary');
      }

      const data: ItineraryData = await res.json();
      setItinerary(data);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Something went wrong. Try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') handleSubmit(moodText);
  };

  return (
    <main className="min-h-screen bg-[#6B1C2F]">

      {/* Header */}
      <header className="text-center pt-14 pb-10 px-4">
        <div className="max-w-xl mx-auto">
          <div className="border-t border-[#F5EFE6]/20 mb-5" />
          <p className="text-[#F5EFE6]/50 text-[9px] tracking-[0.45em] uppercase mb-4 font-sans">
            ✦ &nbsp; let&apos;s play &nbsp; ✦
          </p>
          <h1 className="font-serif text-5xl md:text-6xl text-[#F5EFE6] tracking-[0.04em] leading-[1.08]">
            Two Girls in Paris
          </h1>
          <p className="mt-3 text-[#F5EFE6]/40 text-[10px] tracking-[0.35em] uppercase font-sans">
            — your day, curated —
          </p>
          <div className="border-b border-[#F5EFE6]/20 mt-5" />
        </div>
      </header>

      {/* Weather — inline */}
      <section className="max-w-xl mx-auto px-4 mb-10">
        <div className="flex items-center justify-center gap-3 text-sm font-sans flex-wrap">
          {weather ? (
            <>
              <span className="text-xl leading-none">{weather.emoji}</span>
              <span className="font-serif text-[#F5EFE6] text-base">{weather.temperature}°C</span>
              <span className="text-[#F5EFE6]/25">·</span>
              <span className="text-[#F5EFE6]/60">{weather.description}</span>
              <span className="text-[#F5EFE6]/25">·</span>
              <span className="text-[#F5EFE6]/60">{weather.windspeed} km/h</span>
              {locationDenied ? (
                <>
                  <span className="text-[#F5EFE6]/25">·</span>
                  <span className="text-[#F5EFE6]/50 italic text-xs">Paris center</span>
                </>
              ) : neighborhoodName ? (
                <>
                  <span className="text-[#F5EFE6]/25">·</span>
                  <span className="text-[#F5EFE6]/50 italic text-xs">{neighborhoodName}</span>
                </>
              ) : null}
            </>
          ) : (
            <span className="text-[#F5EFE6]/40 italic text-xs">
              {location ? 'Reading the skies…' : 'Finding your corner of Paris…'}
            </span>
          )}
        </div>
      </section>

      {/* Mood Input */}
      <section className="max-w-xl mx-auto px-4 mb-4">
        <p className="text-center text-[#F5EFE6]/50 text-[9px] tracking-[0.4em] uppercase mb-5 font-sans">
          what&apos;s the feeling today?
        </p>

        {/* Free-form input row */}
        <div className="flex gap-0">
          <input
            ref={inputRef}
            type="text"
            value={moodText}
            onChange={(e) => setMoodText(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="feeling like dancing until 4am…"
            disabled={loading}
            className={[
              'flex-1 bg-[#F5EFE6] border-0',
              'px-4 py-3 text-sm font-sans text-[#1C1008] placeholder-[#A89880]',
              'focus:outline-none focus:bg-[#EDE5D8]',
              'transition-colors duration-200',
              'disabled:opacity-50',
            ].join(' ')}
          />
          <button
            onClick={() => handleSubmit(moodText)}
            disabled={loading || !moodText.trim()}
            className={[
              'px-6 py-3 bg-[#F5EFE6] text-[#6B1C2F]',
              'font-sans text-[10px] tracking-[0.3em] uppercase',
              'border-l border-[#C9B8A4]',
              'hover:bg-[#EDE5D8] transition-colors duration-200',
              'disabled:opacity-40 disabled:cursor-not-allowed',
            ].join(' ')}
          >
            Go
          </button>
        </div>

        {/* Quick-fill suggestion pills */}
        <div className="flex flex-wrap gap-2 mt-4 justify-center">
          {QUICK_FILLS.map(({ label, phrase, color }) => (
            <button
              key={label}
              onClick={() => {
                setMoodText(phrase);
                inputRef.current?.focus();
              }}
              disabled={loading}
              className={[
                color,
                'px-3 py-1.5 text-[11px] font-sans',
                'transition-opacity duration-150 hover:opacity-75',
                'disabled:opacity-40 disabled:cursor-not-allowed',
              ].join(' ')}
            >
              {label}
            </button>
          ))}
        </div>
      </section>

      {/* Section divider */}
      <div className="max-w-xl mx-auto px-4 mt-10 mb-10">
        <div className="flex items-center gap-3">
          <div className="flex-1 border-t border-[#F5EFE6]/15" />
          <span className="text-[#F5EFE6]/30 text-[10px]">✦</span>
          <div className="flex-1 border-t border-[#F5EFE6]/15" />
        </div>
      </div>

      {/* Itinerary */}
      <section className="max-w-xl mx-auto px-4 pb-24">

        {/* Loading */}
        {loading && (
          <div className="text-center py-16">
            <div className="inline-block w-4 h-4 border border-[#F5EFE6]/60 border-t-transparent rounded-full animate-spin mb-5" />
            <p className="font-serif text-xl text-[#F5EFE6] italic">Finding your day…</p>
            {submittedMood && (
              <p className="text-[#F5EFE6]/50 text-xs mt-2 font-sans">&ldquo;{submittedMood}&rdquo;</p>
            )}
          </div>
        )}

        {/* Error */}
        {error && !loading && (
          <div className="bg-[#F5EFE6] px-8 py-8 text-center">
            <p className="text-[#6B1C2F] text-sm font-sans italic">{error}</p>
            <button
              onClick={() => submittedMood && handleSubmit(submittedMood)}
              className="mt-4 text-xs text-[#8A7068] underline underline-offset-2 font-sans hover:text-[#6B1C2F] transition-colors"
            >
              try again
            </button>
          </div>
        )}

        {/* Itinerary cards */}
        {itinerary && !loading && (
          <div className="space-y-5">

            {/* Theme card — cream on burgundy background */}
            <div className="bg-[#F5EFE6] px-8 py-8">
              <p className="font-serif text-2xl text-[#6B1C2F] leading-snug italic mb-3">
                {itinerary.theme}
              </p>
              <div className="border-t border-[#C9B8A4] mb-4" />
              <p className="text-[#8A7068] text-sm leading-relaxed font-sans">{itinerary.intro}</p>
            </div>

            {/* Stop cards */}
            {itinerary.stops.map((stop, i) => (
              <div
                key={i}
                className="bg-[#EDE5D8] border-l-2 border-[#4A1020] pl-6 pr-6 py-6"
              >
                {/* Period badge + time + category icon */}
                <div className="flex items-center gap-3 mb-4">
                  <span className="bg-[#6B1C2F] text-[#F5EFE6] text-[9px] tracking-[0.3em] uppercase px-2.5 py-1 font-sans">
                    {stop.period}
                  </span>
                  <span className="text-[#8A7068] text-xs font-sans">{stop.time}</span>
                  <span className="ml-auto text-base leading-none" aria-hidden>
                    {getCategoryEmoji(stop.category)}
                  </span>
                </div>

                {/* Venue name + address */}
                <h3 className="font-serif text-xl text-[#1C1008] leading-snug mb-0.5">
                  {stop.name}
                </h3>
                <p className="text-[#8A7068] text-xs font-sans mb-4">
                  {stop.neighborhood}
                  {stop.address ? <> &middot; {stop.address}</> : null}
                </p>

                {/* Description */}
                <p className="text-[#2C1810] text-sm leading-relaxed font-sans italic">
                  {stop.description}
                </p>

                {/* Insider tip */}
                {stop.tip && (
                  <div className="flex items-start gap-2 mt-4 pt-4 border-t border-[#C9B8A4]">
                    <span className="text-[#6B1C2F] text-xs font-sans mt-0.5 shrink-0">—</span>
                    <p className="text-[#8A7068] text-xs leading-relaxed font-sans">{stop.tip}</p>
                  </div>
                )}
              </div>
            ))}

            <div className="text-center pt-4 pb-2">
              <p className="text-[#F5EFE6]/30 text-[10px] tracking-[0.5em] font-sans">✦ ✦ ✦</p>
            </div>
          </div>
        )}
      </section>
    </main>
  );
}
