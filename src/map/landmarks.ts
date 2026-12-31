import type { ChargingStationDef, LandmarkDef } from '../types';
import { latLonToWorld } from './projection';

const RAW_LANDMARKS: Omit<LandmarkDef, 'position'>[] = [
  {
    id: 'mukti-chowk',
    name: 'Mukti Chowk',
    nepaliName: 'मुक्ति चोक',
    description: 'Heart of Birtamode at the Mahendra Highway & Bhadrapur Road crossroads',
    lat: 26.6430,
    lon: 87.9910,
    color: '#f59e0b',
    kind: 'chowk',
  },
  {
    id: 'bc-hospital',
    name: 'B&C Medical College Teaching Hospital',
    nepaliName: 'बी एन्ड सी अस्पताल',
    description: 'Major eastern Nepal teaching hospital and medical complex',
    lat: 26.6454,
    lon: 87.9980,
    color: '#0ea5e9',
    kind: 'hospital',
  },
  {
    id: 'sainik-mode',
    name: 'Sainik Mode',
    nepaliName: 'सैनिक मोड',
    description: 'Busy eastern Mahendra Highway junction and local market hub',
    lat: 26.6395,
    lon: 87.9990,
    color: '#f97316',
    kind: 'junction',
  },
  {
    id: 'urbashi-chowk',
    name: 'Urbashi Chowk',
    nepaliName: 'उर्वशी चोक',
    description: 'Lively stop along Bhadrapur Road south of Mukti Chowk',
    lat: 26.6378,
    lon: 87.9905,
    color: '#a855f7',
    kind: 'chowk',
  },
  {
    id: 'kankai-hospital',
    name: 'Kankai Hospital',
    nepaliName: 'कन्काई अस्पताल',
    description: 'Well-known western highway medical stop in Birtamode',
    lat: 26.6435,
    lon: 87.9830,
    color: '#06b6d4',
    kind: 'hospital',
  },
  {
    id: 'birtamode-bus-park',
    name: 'Birtamode Bus Park',
    nepaliName: 'बिर्तामोड बसपार्क',
    description: 'Main transit bay serving buses across Jhapa and eastern Nepal',
    lat: 26.6410,
    lon: 87.9855,
    color: '#eab308',
    kind: 'buspark',
  },
  {
    id: 'hanuman-central',
    name: 'Hanuman Central / City Center',
    nepaliName: 'हनुमान सेन्ट्रल / सिटी सेन्टर',
    description: 'Premier commercial shopping plaza near central Birtamode',
    lat: 26.6422,
    lon: 87.9935,
    color: '#ec4899',
    kind: 'mall',
  },
  {
    id: 'anarmani-charpane',
    name: 'Anarmani / Charpane',
    nepaliName: 'अनारमनी / चारपाने',
    description: 'Historic western town gateway welcoming travelers on Mahendra Highway',
    lat: 26.6445,
    lon: 87.9775,
    color: '#10b981',
    kind: 'gate',
  },
];

export const LANDMARKS: LandmarkDef[] = RAW_LANDMARKS.map((lm) => ({
  ...lm,
  position: latLonToWorld(lm.lat, lm.lon),
}));

export const CHARGING_STATIONS: ChargingStationDef[] = [
  {
    id: 'charge-mukti',
    name: 'Mukti Chowk EV Bay',
    lat: 26.64332,
    lon: 87.99052,
    position: latLonToWorld(26.64332, 87.99052),
    radius: 7.5,
  },
  {
    id: 'charge-buspark',
    name: 'Bus Park EV Station',
    lat: 26.64122,
    lon: 87.98512,
    position: latLonToWorld(26.64122, 87.98512),
    radius: 8.5,
  },
];
