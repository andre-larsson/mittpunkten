// Where the sun stands over Eslöv at a given moment, and how dark that makes it.
// The game is set in 1998, but the sun keeps the same times every year.

const LAT = 55.8377, LON = 13.3051, RAD = Math.PI / 180;     // the station

// How high the sun is, in degrees over the horizon. `ms` is a time as in Date.now(). Good to about 0.02 degrees (the formulas are the short ones of the Astronomical Almanac).
export function sunHeight(ms, lat = LAT, lon = LON) {
  const d = ms / 86400000 - 10957.5, g = (357.529 + 0.98560028 * d) * RAD, l = (280.459 + 0.98564736 * d + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * RAD, tilt = 23.439 * RAD;      // days since noon on 1 January 2000
  const right = Math.atan2(Math.cos(tilt) * Math.sin(l), Math.cos(l)), up = Math.asin(Math.sin(tilt) * Math.sin(l)), hour = (280.46062 + 360.98564737 * d + lon) * RAD - right;
  return Math.asin(Math.sin(lat * RAD) * Math.sin(up) + Math.cos(lat * RAD) * Math.cos(up) * Math.cos(hour)) / RAD;
}

// From 0 (day) to 1 (night). It gets dark while the sun goes from just over the horizon to 6 degrees under it, where one no longer sees to read outdoors.
export const darkness = (height) => Math.max(0, Math.min(1, (1 - height) / 7));

const CLOCK = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Stockholm', hour: '2-digit', minute: '2-digit' });
export const clockTime = (ms) => CLOCK.format(ms);
// The sun is up as soon as its upper edge shows, and the air lifts it a little.
export const sunWords = (height) => (height > -0.83 ? 'the sun is up' : height > -6 ? 'twilight' : 'the sun is down');
