/**
 * Uzbek — the reference language. Written in the new Uzbek Latin
 * alphabet (ö ğ ç ş), as everything else on the site is.
 *
 * Keys are `area.thing`. Add a key here first; the English and Arabic
 * files must then have it too or `npm test` fails.
 */
export const uz = {
  // ---- the sky
  'weather.clear': 'Oçiq',
  'weather.partly': 'Qisman bulutli',
  'weather.cloudy': 'Bulutli',
  'weather.fog': 'Tuman',
  'weather.drizzle': 'Yengil yömğir',
  'weather.rain': 'Yömğir',
  'weather.downpour': 'Jala',
  'weather.snow': 'Qor',
  'weather.heavysnow': 'Qalin qor',
  'weather.thunder': 'Momaqaldiroq',
  'weather.windy': 'Şamolli',
  'weather.dust': 'Çang-tözon',
  'weather.now': 'Hozir {city}da',
  'weather.feels': 'his etiladi {temp}',
  'weather.wind': 'şamol {speed} km/s',
  'weather.credit': 'Havo maʼlumoti',
  'clock.verified': 'Qurilma soati tarmoq vaqti bilan mos',
  'theme.toggle': 'Kunduzgi va tungi köriniş',
  'theme.toggleNow': 'Hozir: {mode}',
  'theme.day': 'kunduz',
  'theme.night': 'tun',
} as const
