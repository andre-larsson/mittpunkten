// The kinds of weather, and how the forecast of SMHI becomes one of them.
//
// This file only has the rules, so that they can be tested without a screen.
// src/weather.js draws them.

// Colours are bytes. `day` and `dark` are the sky at the horizon and the fog, `top` and `topDark` the sky overhead (without them it is all one grey).
// `air` is what daylight does to every colour, `cover` how much of the sky has clouds, `sight` how far one sees against a grey day and `near` where
// the haze begins, as a share of that. `sun` is how much of the sun comes through. `rain`, `snow`, `wet` (the ground) and `white` (snow that lies) go from 0 to 1. Wind is in m/s, `from` in compass degrees.
const GREY = { words: 'grey', day: [168, 172, 172], dark: [13, 15, 21], air: [1, 1, 1], cover: 0, sun: 0, sight: 1, near: 0.08, rain: 0, snow: 0, wet: 0, white: 0, wind: 4, from: 240, thunder: false };
const kind = (own) => { const k = { ...GREY, ...own }; return { ...k, top: k.top ?? k.day, topDark: k.topDark ?? k.dark }; };
export const KINDS = {
  grey: kind({}),                                            // the game as it is meant to be
  clear: kind({ words: 'clear', day: [190, 206, 219], top: [84, 132, 188], dark: [12, 15, 27], topDark: [5, 7, 17], air: [1.02, 1.02, 1.01], sun: 1, sight: 2.5, near: 0.25, wind: 2 }),
  clouds: kind({ words: 'broken clouds', day: [184, 197, 207], top: [98, 140, 186], dark: [13, 16, 25], topDark: [7, 9, 18], air: [1.01, 1.01, 1.01], cover: 0.5, sun: 0.7, sight: 2, near: 0.2 }),
  fog: kind({ words: 'fog', day: [184, 187, 186], dark: [22, 24, 29], air: [0.97, 0.98, 0.98], sight: 0.3, near: 0, wind: 0.5 }),
  rain: kind({ words: 'rain', day: [140, 146, 150], dark: [12, 14, 19], air: [0.84, 0.87, 0.91], sight: 0.8, rain: 0.65, wet: 1, wind: 6 }),
  thunder: kind({ words: 'thunder', day: [98, 105, 114], dark: [9, 11, 16], air: [0.66, 0.7, 0.77], sight: 0.75, rain: 1, wet: 1, wind: 9, thunder: true }),
  sleet: kind({ words: 'sleet', day: [152, 157, 161], dark: [17, 19, 25], air: [0.88, 0.91, 0.95], sight: 0.7, rain: 0.35, snow: 0.4, wet: 1, white: 0.3, wind: 5 }),
  snow: kind({ words: 'snow', day: [188, 192, 197], dark: [30, 33, 42], air: [0.95, 0.97, 1.02], sight: 0.6, snow: 0.65, white: 1, wind: 2 }),
};
export const ORDER = ['grey', 'clear', 'clouds', 'fog', 'rain', 'thunder', 'sleet', 'snow'];

// What the 27 weather symbols of SMHI mean, from 1: the kind, how hard it falls, and the words for it.
const FALLS = [[0.35, 'light '], [0.65, ''], [1, 'heavy ']], falling = (name, what) => FALLS.map(([much, word]) => [name, much, word + what]);
export const SYMBOLS = [
  ['clear', 0, 'clear'], ['clear', 0, 'nearly clear'], ['clouds', 0, 'some clouds'], ['clouds', 0, 'broken clouds'], ['grey', 0, 'cloudy'], ['grey', 0, 'overcast'], ['fog', 0, 'fog'],
  ...falling('rain', 'rain showers'), ['thunder', 1, 'thunder showers'], ...falling('sleet', 'sleet showers'), ...falling('snow', 'snow showers'),
  ...falling('rain', 'rain'), ['thunder', 1, 'thunder'], ...falling('sleet', 'sleet'), ...falling('snow', 'snow'),
];

// The forecast for one point, by the model that SMHI runs anew every hour. The point is the station; the answer is for the nearest square of 2.5 km.
export const SOURCE = 'https://opendata-download-metfcst.smhi.se/api/category/snow1g/version/1/geotype/point/lon/13.3051/lat/55.8377/data.json';

// The weather at a moment, or null if the forecast does not reach that far. Each row tells about the hour that ends at its time.
export function readForecast(json, ms) {
  const row = json?.timeSeries?.find((r) => Date.parse(r.time) >= ms), d = row?.data, symbol = SYMBOLS[d?.symbol_code - 1]; if (!symbol) return null;
  const value = (name, other) => (Number.isFinite(d[name]) && d[name] !== 9999 ? d[name] : other), [name, much, words] = symbol, k = KINDS[name], cold = value('air_temperature', null), miles = value('visibility_in_air', 10);
  return { ...k, name, words, temperature: cold, wind: value('wind_speed', k.wind), from: value('wind_from_direction', k.from),
    rain: name === 'sleet' ? 0.5 * much : k.rain && much, snow: name === 'sleet' ? 0.6 * much : k.snow && much,
    white: name === 'snow' ? (cold !== null && cold > 1 ? 0.35 : 0.55 + 0.45 * much) : k.white,      // it melts on warm ground
    sight: k.sight * (name === 'fog' ? 1 : miles < 2 ? 0.6 : miles < 5 ? 0.85 : 1) };                    // kilometres
}

const ROSE = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'];
export const windWords = ({ wind, from }) => (wind < 0.5 ? 'no wind' : `wind ${Math.round(wind)} m/s from the ${ROSE[Math.round(from / 45) % 8]}`);
// Which way the wind blows, as x and z. North is -z.
export const blows = ({ wind, from }) => [-Math.sin(from * Math.PI / 180) * wind, Math.cos(from * Math.PI / 180) * wind];
