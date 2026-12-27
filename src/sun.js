// Where the sun stands over Eslöv at a given moment, and how dark that makes it.
// The game is set in 1998, but the sun keeps the same times every year.

const LAT = 55.8377, LON = 13.3051, RAD = Math.PI / 180;     // the station

// Where the sun is: how high, in degrees over the horizon, and in which direction, in compass degrees. `ms` is a time as in Date.now(). Good to about 0.02 degrees (the formulas are the short ones of the Astronomical Almanac).
export function sunPlace(ms, lat = LAT, lon = LON) {
  const d = ms / 86400000 - 10957.5, g = (357.529 + 0.98560028 * d) * RAD, l = (280.459 + 0.98564736 * d + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * RAD, tilt = 23.439 * RAD;      // days since noon on 1 January 2000
  const right = Math.atan2(Math.cos(tilt) * Math.sin(l), Math.cos(l)), up = Math.asin(Math.sin(tilt) * Math.sin(l)), hour = (280.46062 + 360.98564737 * d + lon) * RAD - right;
  return { height: Math.asin(Math.sin(lat * RAD) * Math.sin(up) + Math.cos(lat * RAD) * Math.cos(up) * Math.cos(hour)) / RAD,
    way: ((Math.atan2(Math.sin(hour), Math.cos(hour) * Math.sin(lat * RAD) - Math.tan(up) * Math.cos(lat * RAD)) / RAD + 180) % 360 + 360) % 360 };
}
export const sunHeight = (...at) => sunPlace(...at).height;
// Early in the afternoon, for the day that lasts: the sun then stands in the south-west, where the light of the map comes from.
export const afternoon = ([month, day], year = new Date().getFullYear()) => sunPlace(Date.UTC(year, month - 1, day, 12, 50));

// From 0 (day) to 1 (night). It gets dark while the sun goes from just over the horizon to 6 degrees under it, where one no longer sees to read outdoors.
export const darkness = (height) => Math.max(0, Math.min(1, (1 - height) / 7));

const CLOCK = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Stockholm', hour: '2-digit', minute: '2-digit' });
export const clockTime = (ms) => CLOCK.format(ms);
// The sun is up as soon as its upper edge shows, and the air lifts it a little.
export const sunWords = (height) => (height > -0.83 ? 'the sun is up' : height > -6 ? 'twilight' : 'the sun is down');
