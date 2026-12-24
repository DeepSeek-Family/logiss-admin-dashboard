import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Loader2, MapPin } from "lucide-react";
import {
  newPlacesSessionToken,
  serverAutocomplete,
  serverPlaceDetails,
} from "@/utils/serverMaps";

const GOOGLE_MAPS_API_KEY = import.meta.env.VITE_GOOGLE_MAPS || "";

let googleMapsScriptPromise: Promise<void> | null = null;

const mapsApiReady = () => Boolean((window as any).google?.maps?.Map);

/** Fired when Google rejects the key for this website (QA-15). */
export const MAPS_AUTH_FAILURE_EVENT = "logiss:maps-auth-failure";
export const mapsAuthFailed = () => Boolean((window as any).__logissMapsAuthFailed);

export const loadGoogleMapsScript = (): Promise<void> => {
  if (typeof window === "undefined") return Promise.resolve();
  // Google calls this when the key is not allowed here (referrer, billing,
  // API not enabled): the map stays grey with no streets. Say so instead.
  if (!(window as any).gm_authFailure) {
    (window as any).gm_authFailure = () => {
      (window as any).__logissMapsAuthFailed = true;
      console.error(
        `[Maps] Google rejected the Maps API key for ${window.location.origin}. Allow this domain in the key's HTTP referrers and enable Maps JavaScript API (billing on). Address search, addresses and routes go through the server key; Places API (New) / Routes / Geocoding on this key are only a fallback.`,
      );
      window.dispatchEvent(new Event(MAPS_AUTH_FAILURE_EVENT));
    };
  }
  if (mapsApiReady()) return Promise.resolve();
  if (googleMapsScriptPromise) return googleMapsScriptPromise;

  googleMapsScriptPromise = new Promise((resolve, reject) => {
    if (!GOOGLE_MAPS_API_KEY) {
      console.warn("VITE_GOOGLE_MAPS key missing");
      resolve();
      return;
    }

    const ready = () => {
      if (mapsApiReady()) {
        resolve();
        return;
      }
      const started = Date.now();
      const tick = () => {
        if (mapsApiReady()) {
          resolve();
          return;
        }
        if (Date.now() - started > 8000) {
          reject(new Error("Google Maps failed to initialize"));
          return;
        }
        window.setTimeout(tick, 50);
      };
      tick();
    };

    const existingScript = document.getElementById(
      "google-maps-script",
    ) as HTMLScriptElement | null;
    if (existingScript) {
      if (mapsApiReady()) {
        resolve();
        return;
      }
      existingScript.addEventListener("load", ready);
      existingScript.addEventListener("error", (e) => reject(e));
      ready();
      return;
    }

    // No legacy `libraries=places`: address search loads Places API (New)
    // on demand through google.maps.importLibrary("places").
    const script = document.createElement("script");
    script.id = "google-maps-script";
    script.src = `https://maps.googleapis.com/maps/api/js?key=${GOOGLE_MAPS_API_KEY}&v=weekly`;
    script.async = true;
    script.defer = true;
    script.onload = ready;
    script.onerror = (err) => reject(err);
    document.head.appendChild(script);
  });

  return googleMapsScriptPromise;
};

// ---- Places API (New) ------------------------------------------------------

interface PlacesLibrary {
  AutocompleteSuggestion: {
    fetchAutocompleteSuggestions: (request: {
      input: string;
      sessionToken?: unknown;
    }) => Promise<{ suggestions: { placePrediction: PlacePrediction | null }[] }>;
  };
  AutocompleteSessionToken: new () => unknown;
  /** Place by id (used when the server picked the suggestion but its details call failed). */
  Place?: new (opts: { id: string }) => ReturnType<PlacePrediction["toPlace"]>;
}

interface PlacePrediction {
  placeId: string;
  text?: { text?: string };
  mainText?: { text?: string } | null;
  secondaryText?: { text?: string } | null;
  toPlace: () => {
    fetchFields: (req: { fields: string[] }) => Promise<unknown>;
    formattedAddress?: string | null;
    displayName?: string | null;
    location?: { lat: () => number; lng: () => number } | null;
  };
}

let placesLibraryPromise: Promise<PlacesLibrary | null> | null = null;

const loadPlacesLibrary = (): Promise<PlacesLibrary | null> => {
  if (!placesLibraryPromise) {
    placesLibraryPromise = loadGoogleMapsScript()
      .then(async () => {
        const importLibrary = (window as any).google?.maps?.importLibrary;
        if (typeof importLibrary !== "function") return null;
        return (await importLibrary("places")) as PlacesLibrary;
      })
      .catch((err) => {
        console.warn("Failed to load Google Places (New)", err);
        placesLibraryPromise = null;
        return null;
      });
  }
  return placesLibraryPromise;
};

/**
 * QA 23 Dec 2026 round 8 (P2): the suggestion list is portaled to <body>, so
 * it must sit above every modal overlay that holds an address field (Trip
 * details z-[100], side panels z-[300], focus mode z-[500]). PREVIOUS VALUE:
 * z-[90], under the Trip details overlay: inside the panel the list was
 * hidden, and the part below the panel showed through the backdrop, so a
 * click on a suggestion landed on the backdrop and closed the edit panel.
 */
export const SUGGESTION_LIST_Z_CLASS = "z-[1000]";

const MIN_CHARS = 2;
const DEBOUNCE_MS = 250;

interface Suggestion {
  id: string;
  main: string;
  secondary: string;
  /** Browser (Places library) suggestion; absent when it came from our server. */
  prediction?: PlacePrediction;
}

/** Browser Places (New) details for a suggestion: address text + [lat, lng]. */
const browserPlaceDetails = async (
  s: Suggestion,
): Promise<{ address: string | null; coords: [number, number] | null }> => {
  let place: ReturnType<PlacePrediction["toPlace"]> | null = null;
  if (s.prediction) {
    place = s.prediction.toPlace();
  } else {
    const places = await loadPlacesLibrary();
    if (places?.Place) place = new places.Place({ id: s.id });
  }
  if (!place) return { address: null, coords: null };
  await place.fetchFields({ fields: ["formattedAddress", "displayName", "location"] });
  const lat = Number(place.location?.lat());
  const lng = Number(place.location?.lng());
  return {
    address: place.formattedAddress || place.displayName || null,
    coords: Number.isFinite(lat) && Number.isFinite(lng) ? [lat, lng] : null,
  };
};

/**
 * Text to keep for a chosen suggestion. QA 24 Dec 2026: for some addresses
 * Google's details name only the street ("Iron Bridge Rd, Virginia, USA"), so
 * the house number and city shown in the list were lost. The suggestion's own
 * text is kept when the details drop its house number.
 */
export const chosenAddressText = (suggestion: string, details: string | null): string => {
  if (!details) return suggestion;
  const houseNumber = suggestion.match(/^\s*(\d+[a-z]?)\s/i)?.[1];
  if (!houseNumber) return details;
  return new RegExp(`(^|[^0-9a-z])${houseNumber}([^0-9a-z]|$)`, "i").test(details)
    ? details
    : suggestion;
};

interface GoogleAddressInputProps {
  value: string;
  onChange: (address: string) => void;
  onSelectCoords?: (coords: [number, number]) => void;
  placeholder?: string;
  className?: string;
  required?: boolean;
}

export const GoogleAddressInput: React.FC<GoogleAddressInputProps> = ({
  value,
  onChange,
  onSelectCoords,
  placeholder = "Search address or location...",
  className = "",
  required = false,
}) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const onChangeRef = useRef(onChange);
  const onSelectCoordsRef = useRef(onSelectCoords);
  const sessionTokenRef = useRef<unknown>(null);
  /** Session token for the server (string); the browser one above is an object. */
  const serverSessionRef = useRef<string | null>(null);
  const requestIdRef = useRef(0);
  const debounceRef = useRef<number | undefined>(undefined);

  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [highlight, setHighlight] = useState(-1);
  const [box, setBox] = useState<{ top: number; left: number; width: number } | null>(null);

  useEffect(() => {
    onChangeRef.current = onChange;
    onSelectCoordsRef.current = onSelectCoords;
  });

  useEffect(
    () => () => {
      window.clearTimeout(debounceRef.current);
      requestIdRef.current += 1;
    },
    [],
  );

  const close = useCallback(() => {
    setOpen(false);
    setHighlight(-1);
  }, []);

  const search = useCallback((text: string) => {
    window.clearTimeout(debounceRef.current);
    const query = text.trim();
    const requestId = ++requestIdRef.current;
    if (query.length < MIN_CHARS) {
      setSuggestions([]);
      setLoading(false);
      setOpen(false);
      return;
    }
    setLoading(true);
    setOpen(true);
    debounceRef.current = window.setTimeout(async () => {
      // 1) Our server (backend key: works whatever APIs the browser key allows).
      if (!serverSessionRef.current) serverSessionRef.current = newPlacesSessionToken();
      const fromServer = await serverAutocomplete(query, serverSessionRef.current);
      if (requestId !== requestIdRef.current) return;
      if (fromServer) {
        const next: Suggestion[] = fromServer.map((p) => ({
          id: p.placeId,
          main: p.main || p.text || "",
          secondary: p.secondary || "",
        }));
        setSuggestions(next);
        setHighlight(next.length ? 0 : -1);
        setLoading(false);
        return;
      }
      // 2) Fallback: Places (New) in the browser with the browser key.
      const places = await loadPlacesLibrary();
      if (requestId !== requestIdRef.current) return;
      if (!places) {
        setLoading(false);
        setOpen(false);
        return;
      }
      try {
        if (!sessionTokenRef.current) {
          sessionTokenRef.current = new places.AutocompleteSessionToken();
        }
        const { suggestions: raw } =
          await places.AutocompleteSuggestion.fetchAutocompleteSuggestions({
            input: query,
            sessionToken: sessionTokenRef.current,
          });
        if (requestId !== requestIdRef.current) return;
        const next: Suggestion[] = [];
        for (const s of raw) {
          const p = s.placePrediction;
          if (!p) continue;
          next.push({
            id: p.placeId,
            main: p.mainText?.text || p.text?.text || "",
            secondary: p.secondaryText?.text || "",
            prediction: p,
          });
        }
        setSuggestions(next);
        setHighlight(next.length ? 0 : -1);
      } catch (err) {
        if (requestId !== requestIdRef.current) return;
        console.warn("Google Places (New) autocomplete failed", err);
        setSuggestions([]);
      } finally {
        if (requestId === requestIdRef.current) setLoading(false);
      }
    }, DEBOUNCE_MS);
  }, []);

  const select = useCallback(
    async (s: Suggestion) => {
      requestIdRef.current += 1;
      window.clearTimeout(debounceRef.current);
      close();
      setSuggestions([]);
      setLoading(false);
      const fallback = [s.main, s.secondary].filter(Boolean).join(", ");
      const serverSession = serverSessionRef.current;
      try {
        let address: string | null = null;
        let coords: [number, number] | null = null;
        if (!s.prediction && serverSession) {
          const details = await serverPlaceDetails(s.id, serverSession);
          if (details) {
            address = details.formattedAddress || details.displayName || null;
            if (Number.isFinite(details.lat) && Number.isFinite(details.lng)) {
              coords = [Number(details.lat), Number(details.lng)];
            }
          }
        }
        if (!address && !coords) {
          ({ address, coords } = await browserPlaceDetails(s));
        }
        // Text first: parents clear the old coordinates when the text changes.
        onChangeRef.current(chosenAddressText(fallback, address));
        if (onSelectCoordsRef.current && coords) {
          onSelectCoordsRef.current(coords);
        }
      } catch (err) {
        console.warn("Google Places (New) place details failed", err);
        onChangeRef.current(fallback);
      } finally {
        // One session = typing + one details call (Google bills it as one).
        sessionTokenRef.current = null;
        serverSessionRef.current = null;
      }
    },
    [close],
  );

  // The list sits on <body> so modals with overflow:hidden don't clip it.
  const measure = useCallback(() => {
    const el = inputRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    setBox({ top: r.bottom + 6, left: r.left, width: r.width });
  }, []);

  useLayoutEffect(() => {
    if (!open) return;
    measure();
    window.addEventListener("resize", measure);
    window.addEventListener("scroll", measure, true);
    return () => {
      window.removeEventListener("resize", measure);
      window.removeEventListener("scroll", measure, true);
    };
  }, [open, measure]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!open || !suggestions.length) {
      if (e.key === "Escape") close();
      return;
    }
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setHighlight((h) => (h + 1) % suggestions.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setHighlight((h) => (h <= 0 ? suggestions.length - 1 : h - 1));
    } else if (e.key === "Enter" && highlight >= 0) {
      // Pick the suggestion instead of submitting the form.
      e.preventDefault();
      void select(suggestions[highlight]);
    } else if (e.key === "Escape") {
      e.preventDefault();
      close();
    }
  };

  const showList = open && box && (loading || suggestions.length > 0);

  return (
    <>
      <input
        ref={inputRef}
        type="text"
        value={value}
        onChange={(e) => {
          onChange(e.target.value);
          search(e.target.value);
        }}
        onKeyDown={handleKeyDown}
        onBlur={close}
        placeholder={placeholder}
        className={className}
        required={required}
        autoComplete="off"
        role="combobox"
        aria-expanded={Boolean(showList)}
        aria-autocomplete="list"
      />
      {showList &&
        createPortal(
          <div
            role="listbox"
            style={{ top: box.top, left: box.left, width: box.width }}
            className={`fixed ${SUGGESTION_LIST_Z_CLASS} border border-line-2 rounded-xl bg-white shadow-md max-h-64 overflow-y-auto p-1 custom-scrollbar`}
            // Keep focus in the input so blur doesn't close before the click.
            onMouseDown={(e) => e.preventDefault()}
          >
            {loading && !suggestions.length ? (
              <div className="flex items-center justify-center gap-2 p-3 text-xs text-ink-3">
                <Loader2 size={16} className="animate-spin text-primary" />
                <span>Searching addresses...</span>
              </div>
            ) : (
              suggestions.map((s, i) => (
                <button
                  key={s.id}
                  type="button"
                  role="option"
                  aria-selected={i === highlight}
                  onMouseEnter={() => setHighlight(i)}
                  onClick={() => void select(s)}
                  className={`w-full text-left p-2.5 rounded-lg transition-colors flex items-start gap-2.5 ${
                    i === highlight ? "bg-bg" : "hover:bg-bg"
                  }`}
                >
                  <MapPin size={16} className="text-ink-4 mt-0.5 shrink-0" />
                  <span className="min-w-0">
                    <span className="block text-sm text-ink truncate">{s.main}</span>
                    {s.secondary && (
                      <span className="block text-xs text-ink-4 truncate">{s.secondary}</span>
                    )}
                  </span>
                </button>
              ))
            )}
            {/* Google requires attribution when predictions are shown without a map. */}
            <p className="px-2.5 pt-1.5 pb-1 text-right text-xs text-ink-4">powered by Google</p>
          </div>,
          document.body,
        )}
    </>
  );
};
