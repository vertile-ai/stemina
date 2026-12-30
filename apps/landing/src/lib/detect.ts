// Which state's calculator to open when the URL names none: guessed from the browser's time zone. The server picks from
// the visitor's IP first (middleware.ts); this runs when it did not (local dev, no location, outside Australia).
const ZONES: Record<string, string> = {
  'Australia/Sydney': 'nsw',
  'Australia/NSW': 'nsw',
  'Australia/Broken_Hill': 'nsw',
  'Australia/Yancowinna': 'nsw',
  'Australia/Canberra': 'act',
  'Australia/ACT': 'act',
  'Australia/Melbourne': 'vic',
  'Australia/Victoria': 'vic',
  'Australia/Brisbane': 'qld',
  'Australia/Lindeman': 'qld',
  'Australia/Queensland': 'qld',
  'Australia/Adelaide': 'sa',
  'Australia/South': 'sa',
  'Australia/Darwin': 'sa',
  'Australia/North': 'sa',
  'Australia/Perth': 'wa',
  'Australia/West': 'wa',
  'Australia/Eucla': 'wa',
  'Australia/Hobart': 'tas',
  'Australia/Tasmania': 'tas',
  'Australia/Currie': 'tas',
};

/** State slug for an IANA time zone (NT is 'sa'); undefined when the zone is not an Australian state's. */
export const stateForTimeZone = (zone: string): string | undefined => ZONES[zone];

/** Calculator slug for an IANA time zone; NSW when the zone is not an Australian state's. */
export const slugForTimeZone = (zone: string) => stateForTimeZone(zone) ?? 'nsw';
