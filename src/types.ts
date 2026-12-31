export type GameMode = 'missions' | 'free';

export type TimeOfDay = 'morning' | 'golden' | 'dusk';

export type RoadClass = 'primary' | 'secondary' | 'local';

export interface LatLon {
  lat: number;
  lon: number;
}

export interface Point2D {
  x: number;
  z: number;
}

export interface OsmRoadWay {
  id: string;
  name?: string;
  highway: string;
  roadClass: RoadClass;
  width: number;
  points: LatLon[];
}

export interface OsmBuilding {
  id: string;
  name?: string;
  levels: number;
  polygon: LatLon[];
  buildingType?: string;
}

export interface BirtamodeMapData {
  source: 'overpass' | 'cache' | 'fallback';
  fetchedAt: number;
  roads: OsmRoadWay[];
  buildings: OsmBuilding[];
}

export interface WorldRoad {
  id: string;
  name: string;
  roadClass: RoadClass;
  width: number;
  points: Point2D[];
  totalLength: number;
}

export interface WorldBuilding {
  id: string;
  name?: string;
  center: Point2D;
  radius: number;
  height: number;
  polygon: Point2D[];
  buildingType?: string;
}

export interface BuildingCollider {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  cx: number;
  cz: number;
  rx: number;
  rz: number;
  angle: number;
  radius: number;
}

export interface LandmarkDef {
  id: string;
  name: string;
  nepaliName: string;
  description: string;
  lat: number;
  lon: number;
  color: string;
  kind: 'chowk' | 'hospital' | 'buspark' | 'mall' | 'gate' | 'junction' | 'school' | 'college';
  position: Point2D;
  ward?: string;
  roadLabel?: string;
  programs?: string;
  sector?: 'private' | 'public' | 'higher';
}

export interface ChargingStationDef {
  id: string;
  name: string;
  lat: number;
  lon: number;
  position: Point2D;
  radius: number;
}

export type MissionPhase =
  | 'idle'
  | 'offered'
  | 'to_pickup'
  | 'to_dropoff'
  | 'completed';

export interface RideMission {
  id: string;
  passengerName: string;
  passengerShirtColor: string;
  pickup: LandmarkDef;
  dropoff: LandmarkDef;
  estimatedFare: number;
  distanceMeters: number;
  targetTimeSec: number;
  elapsedSec: number;
  routeToPickup: Point2D[];
  routeToDropoff: Point2D[];
  lastSpeedBonus?: number;
  lastTotalFare?: number;
  lastRating?: number;
}

export interface SaveData {
  driverName: string;
  totalEarnings: number;
  tripsCompleted: number;
  ratingSum: number;
  ratingCount: number;
  discoveredLandmarks: string[];
  timeOfDay: TimeOfDay;
  muted: boolean;
}

export interface VehicleTelemetry {
  x: number;
  z: number;
  heading: number;
  speedMs: number;
  speedKmh: number;
  battery: number;
  isCharging: boolean;
  chargeProgress: number;
  isReversing: boolean;
  isHonking: boolean;
  cameraMode: 'third' | 'first';
}
