import { sensact } from "@generated/wsprotocol_ts/ws-protocol"
import { ApplicationId } from "@generated/sensact_applicationids/applicationIds";

export function GetTechnologyFromApplicationId(id: ApplicationId){
    return ApplicationId[id].split("_").filter(a=>a.length>0)[0]
}

export function GetLevelFromApplicationId(id: ApplicationId){
    return ApplicationId[id].split("_").filter(a=>a.length>0)[1]
}

export function GetRoomFromApplicationId(id: ApplicationId){
    return ApplicationId[id].split("_").filter(a=>a.length>0)[2]
}

// Lesbare Namen fuer die Bestandteile der App-Namen (TYP__EBENE_RAUM_GERAET, s. sensact/docs/konzepte/02-hausmodell.md).
// Unbekannte Kuerzel werden unveraendert angezeigt.
const TECHNOLOGY_NAMES: Record<string, string> = {
    BLIND: "Rollläden und Markisen", POWIT: "Schaltausgänge", PWM: "Dimmer", RGBW: "Farblicht", SIGNL: "Signalleuchten",
    SOUND: "Klingel und Ton", PUMP: "Pumpen", STDBY: "Netzteile", PUSHB: "Taster", ROTAR: "Drehgeber", LIBAR: "Bewegungsmelder",
    REMOT: "Fernbedienungen", FINGR: "Fingerabdruck", SNSCT: "Stationen", DEVCE: "Geräte", VALVE: "Ventile",
    STEMP: "Temperatur", SBRGH: "Helligkeit", SRAIN: "Regen", SWIND: "Wind", SPRES: "Luftdruck", SMOKE: "Rauchmelder",
    SDOOR: "Türkontakte", SCLIM: "Raumklima", PVINV: "Photovoltaik",
};
const LEVEL_NAMES: Record<string, string> = { L0: "KG", L1: "EG", L2: "OG", L3: "DG", LX: "außen", LS: "Treppenhaus" };
const ROOM_NAMES: Record<string, string> = {
    BACK: "Garten/Terrasse", BATH: "Bad", BEDR: "Schlafzimmer", CARP: "Carport", CORR: "Flur", FRON: "Eingang",
    JONA: "Jonas", KLAR: "Klara", SIMO: "Simon",
    GARA: "Garage", KTCH: "Küche", LEFT: "Seite links", LVNG: "Wohnen", PRTY: "Partyraum", RGHT: "Seite rechts",
    ROOF: "Dach", STRS: "Treppe", TECH: "Technik", UTIL: "Hauswirtschaft", WELL: "Wellness", WORK: "Arbeiten",
};

export function TechnologyDisplayName(technology: string): string {
    return TECHNOLOGY_NAMES[technology] ?? technology;
}

/** z. B. ("LVNG", "L1") -> "Wohnen · EG" */
export function RoomDisplayName(room: string, level: string): string {
    return `${ROOM_NAMES[room] ?? room} · ${LEVEL_NAMES[level] ?? level}`;
}
