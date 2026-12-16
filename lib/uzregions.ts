/** The 14 first-level divisions of Uzbekistan (12 viloyat, Karakalpakstan, Tashkent city), by the slugs the site uses. */
export const REGION_SLUGS = [
  'toshkent', 'toshkent-viloyati', 'andijon', 'namangan', 'fargona', 'sirdaryo', 'jizzax', 'samarqand', 'buxoro',
  'navoiy', 'qashqadaryo', 'surxondaryo', 'xorazm', 'qoraqalpogiston',
] as const
export type RegionSlug = (typeof REGION_SLUGS)[number]
