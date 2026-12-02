import { systeminfo } from "@generated/wsprotocol_ts/ws-protocol";


import { ScreenController } from "./screen_controller";

import { UPLOAD_URL, PACKAGE_UPLOAD_URL } from "../utils/constants";

import { findChipModel, findChipFeatures, subtypeToString, otaStateToString } from "../utils/esp32";
import { html } from "lit-html";
import { Ref, createRef, ref } from "lit-html/directives/ref.js";
import { OkCancelDialog, OkDialog } from "../dialog_controller";
import { MyFavouriteDateTimeFormat, Severity } from "@klaus-liebler/commons";




export class SystemController extends ScreenController {
    private btnUpload:Ref<HTMLInputElement> = createRef();
    private inpPackage:Ref<HTMLInputElement> = createRef();
    private btnPackage:Ref<HTMLInputElement> = createRef();
    private lblPackage:Ref<HTMLSpanElement> = createRef();
    private inpOtafile:Ref<HTMLInputElement> = createRef();
    private lblProgress:Ref<HTMLInputElement> = createRef();
    private prgbProgress:Ref<HTMLInputElement> = createRef();
    private tblAppPartitions:Ref<HTMLTableSectionElement> = createRef();
    private tblDataPartitions:Ref<HTMLTableSectionElement> = createRef();
    private tblParameters:Ref<HTMLTableSectionElement> = createRef();

    private sendRequestRestart() {
        const bytes = systeminfo.RequestRestart.encode({}, 0);
        this.appManagement.SendFrame(systeminfo.NAMESPACE_ID, bytes);
    }

    private sendRequestSystemdata() {
        const bytes = systeminfo.RequestSystemData.encode({}, 0);
        this.appManagement.SendFrame(systeminfo.NAMESPACE_ID, bytes, 30000);
    }

    public OnMessage(namespaceId: number, messageTypeId: number, view: DataView): void {

        if(namespaceId!=systeminfo.NAMESPACE_ID){
            console.error(`system controller namespace problem: ${namespaceId}!=${systeminfo.NAMESPACE_ID}`)
            return;
        }
        if(messageTypeId!=systeminfo.ResponseSystemData.TYPE_ID) throw new Error("Unerwarteter Antworttyp");
        const sd = systeminfo.ResponseSystemData.decode(view, 0);
        this.tblParameters.value!.textContent = "";

        let secondsEpoch = sd.secondsEpoch;
        let localeDate = new Date(1000 * secondsEpoch).toLocaleString("de-DE", MyFavouriteDateTimeFormat);
        this.insertParameter("Uhrzeit", localeDate + " [" + secondsEpoch.toString() + " s seit 1970]");
        this.insertParameter("Laufzeit [s]", sd.secondsUptime.toString());
        this.insertParameter("Freier Heap [Byte]", sd.freeHeap);
        this.insertParameter("Flash", this.bytes2string(sd.flashSize));
        this.insertParameter("Interner RAM (frei / gesamt)", `${this.bytes2string(sd.freeInternalRam)} / ${this.bytes2string(sd.internalRamSize)}`);
        this.insertParameter("PSRAM (frei / gesamt)", sd.psramSize == 0 ? "keins" : `${this.bytes2string(sd.freePsram)} / ${this.bytes2string(sd.psramSize)}`);
        this.insertParameter("MAC-Adresse WLAN (Station)", this.mac6_2_string(sd.macAddressWifiSta));
        this.insertParameter("MAC-Adresse WLAN (Access Point)", this.mac6_2_string(sd.macAddressWifiSoftap));
        this.insertParameter("MAC-Adresse Bluetooth", this.mac6_2_string(sd.macAddressBt));
        this.insertParameter("MAC-Adresse Ethernet", this.mac6_2_string(sd.macAddressEth));
        this.insertParameter("MAC-Adresse IEEE 802.15.4", this.mac6_2_string(sd.macAddressIeee802154));
        this.insertParameter("Chip-Modell", findChipModel(sd.chipModel));
        this.insertParameter("Chip-Funktionen", findChipFeatures(sd.chipFeatures));
        this.insertParameter("Chip-Revision", sd.chipRevision);
        this.insertParameter("Prozessorkerne", sd.chipCores);
        this.insertParameter("Chip-Temperatur", sd.chipTemperature.toLocaleString() + "°C");

        this.tblAppPartitions.value!.textContent = "";
        for (const p of sd.partitions) {
            if (p.type != 0) continue;
            var row = this.tblAppPartitions.value!.insertRow();
            row.insertCell().textContent = p.label;
            row.insertCell().textContent = subtypeToString(p.type, p.subtype);
            row.insertCell().textContent = (p.size / 1024) + "k";
            row.insertCell().textContent = otaStateToString(p.type, p.subtype, p.otaState);
            row.insertCell().textContent = p.running ? "ja" : "nein";
            row.insertCell().textContent = p.appName;
            row.insertCell().textContent = p.appVersion;
            row.insertCell().textContent = p.appDate;
            row.insertCell().textContent = p.appTime;
        }
        this.tblDataPartitions.value!.textContent = "";
        for (const p of sd.partitions) {
            if (p.type != 1) continue;
            var row = this.tblDataPartitions.value!.insertRow();
            row.insertCell().textContent = p.label;
            row.insertCell().textContent = subtypeToString(p.type, p.subtype);
            row.insertCell().textContent = (p.size / 1024) + "k";
        }
    }

    private insertParameter(name: string, value: string | number) {
        var row = this.tblParameters.value!.insertRow();
        row.insertCell().textContent = name;
        row.insertCell().textContent = value.toString();
    }

    private bytes2string(b: number): string {
        if (b >= 1024 * 1024) return (b / (1024 * 1024)).toLocaleString("de-DE", { maximumFractionDigits: 2 }) + " MiB";
        return (b / 1024).toLocaleString("de-DE", { maximumFractionDigits: 1 }) + " KiB";
    }

    private mac6_2_string(mac: systeminfo.Mac6 | null): string {
        if (!mac) return "keine";
        return `${mac.v[0]}:${mac.v[1]}:${mac.v[2]}:${mac.v[3]}:${mac.v[4]}:${mac.v[5]}`;
    }

    private startUpload() {
        let otafiles = this.inpOtafile.value!.files!;
        if (otafiles.length == 0) {
            this.appManagement.ShowDialog(new OkDialog(Severity.WARN, "Keine Datei ausgewählt!"));
            return;
        }

        this.inpOtafile.value!.disabled = true;
        this.btnUpload.value!.disabled = true;

        var file = otafiles[0];
        var xhr = new XMLHttpRequest();
        xhr.onreadystatechange = (e: Event) => {
            console.info(`onreadystatechange: e:${e}; xhr:${xhr}; xhr.text:${xhr.responseText}; xhr.readyState:${xhr.readyState}`);
            if (xhr.readyState == 4) {
                if (xhr.status == 200) {
                    this.appManagement.ShowDialog(new OkDialog(Severity.SUCCESS, xhr.responseText));
                } else if (xhr.status == 0) {
                    console.error("Server hat die Verbindung unerwartet geschlossen!");
                } else {
                    console.error("Fehler!\n" + xhr.responseText);
                }
            }
        };


        xhr.upload.onprogress = (e: ProgressEvent) => {

            let percent = (e.loaded / e.total * 100).toFixed(0);
            this.lblProgress.value!.textContent = " " + percent + " %";
            this.prgbProgress.value!.value = percent;
        };
        console.log(`Trying to POST ${UPLOAD_URL}`);
        xhr.open("POST", UPLOAD_URL, true);
        xhr.send(file);

    }

    // Stationspaket hochladen: das Geraet prueft, ob es zur Firmware passt, und schaltet erst
    // danach um; anschliessend laedt sich die Seite mit der neuen Web-UI neu.
    private startPackageUpload() {
        const files = this.inpPackage.value!.files!;
        if (files.length == 0) {
            this.appManagement.ShowDialog(new OkDialog(Severity.WARN, "Keine Datei ausgewählt!"));
            return;
        }
        this.btnPackage.value!.disabled = true;
        this.lblPackage.value!.textContent = "Wird hochgeladen …";
        fetch(PACKAGE_UPLOAD_URL, { method: "POST", body: files[0] })
            .then(async (response) => {
                const text = await response.text();
                if (response.ok) {
                    // Paket mit Stationskonfiguration: das Geraet startet neu -> laenger warten
                    const restarting = text.includes("restart");
                    this.lblPackage.value!.textContent = text + (restarting ? " – Station startet neu, die Seite lädt in wenigen Sekunden neu …" : " – Seite lädt neu …");
                    setTimeout(() => window.location.reload(), restarting ? 12000 : 1500);
                } else {
                    this.lblPackage.value!.textContent = "";
                    this.btnPackage.value!.disabled = false;
                    this.appManagement.ShowDialog(new OkDialog(Severity.ERROR, `Paket abgelehnt: ${text}`));
                }
            })
            .catch((e) => {
                this.lblPackage.value!.textContent = "";
                this.btnPackage.value!.disabled = false;
                this.appManagement.ShowDialog(new OkDialog(Severity.ERROR, `Hochladen fehlgeschlagen: ${e}`));
            });
    }

    OnCreate(): void {
        this.appManagement.RegisterNamespace(this, systeminfo.NAMESPACE_ID);

    }
    OnFirstStart(): void {
        this.sendRequestSystemdata();
    }
    OnRestart(): void {
        this.sendRequestSystemdata();
    }
    OnPause(): void {
    }

    public Template = () => html`
            <h1>Firmware-Partitionen</h1>
        <table>
            <thead>
                <tr>
                    <th>Name</th>
                    <th>Untertyp</th>
                    <th>Größe</th>
                    <th>OTA-Zustand</th>
                    <th>Aktiv</th>
                    <th>Projekt</th>
                    <th>Version</th>
                    <th>Erstellt am</th>
                    <th>Erstellt um</th>
                </tr>
            </thead>
            <tbody ${ref(this.tblAppPartitions)}></tbody>
        </table>
        <h1>Daten-Partitionen</h1>
        <table>
            <thead>
                <tr>
                    <th>Name</th>
                    <th>Untertyp</th>
                    <th>Größe</th>
                </tr>
            </thead>
            <tbody ${ref(this.tblDataPartitions)}></tbody>
        </table>
        <h1>Kennwerte</h1>
        <table>
            <thead>
                <tr>
                    <th style="width: 200px;">Kennwert</th>
                    <th>Wert</th>
                </tr>
            </thead>
            <tbody ${ref(this.tblParameters)}></tbody>
        </table>


        <div class="danger-zone">
        <h1 class="dangerous">Achtung: Eingriffe in die Station</h1>
        <h2>Stationspaket (Konfiguration und Weboberfläche)</h2>
        <table>
            <tbody>
                <tr>
                    <td>1. Paketdatei (.pkg) wählen</td>
                    <td><input type="file" ${ref(this.inpPackage)} name="pkgfile" accept=".pkg"></td>
                </tr>
                <tr>
                    <td>2. Hochladen</td>
                    <td><input @click=${()=>this.startPackageUpload()} ${ref(this.btnPackage)} type="button" class="primary" value="Stationspaket hochladen" /> <span ${ref(this.lblPackage)}></span></td>
                </tr>
                <tr>
                    <td>Hinweis</td>
                    <td>Die Station nimmt nur Pakete an, die für sie und für ihre Firmware gebaut wurden, und startet danach neu. Nach einer Änderung am Hausmodell genügt ein neues Paket, die Firmware bleibt. Bringt ein Firmware-Update neue App-Typen, Kommandos oder Konfigurationsfelder, passt das bisherige Paket nicht mehr: Die Station läuft dann ohne Apps im Sicherheitsmodus, bis das dazu gebaute Paket hochgeladen ist.</td>
                </tr>
            </tbody>
        </table>
        <h2>Firmware-Update</h2>
        <table>
            <tbody>
                <tr>
                    <td>1. Firmware-Datei (.bin) wählen</td>
                    <td><input type="file" ${ref(this.inpOtafile)} name="otafile" accept=".bin"></td>
                </tr>
                <tr>
                    <td>2. Hochladen</td>
                    <td><input @click=${()=>this.startUpload()} ${ref(this.btnUpload)} type="button" class="primary" value="Firmware-Update starten" /></td>
                </tr>
                <tr>
                    <td>3. Fortschritt</td>
                    <td><progress ${ref(this.prgbProgress)} value="0" max="100">0</progress><span ${ref(this.lblProgress)}></span></td>
                </tr>
                <tr>
                    <td>4. Warten</td>
                    <td>Nach dem Hochladen startet die Station automatisch neu. Die Seite nach etwa einer Minute neu laden. Passt das Stationspaket nicht zur neuen Firmware, danach das dazu gebaute Paket hochladen.</td>
                </tr>

            </tbody>
        </table>
        <h2>Neustart</h2>
        <table>
            <tbody>
                <tr>
                    <td>Station neu starten</td>
                    <td><input @click=${()=>{this.appManagement.ShowDialog(new OkCancelDialog(Severity.WARN, "Station wirklich neu starten?", (s) => { if (s) this.sendRequestRestart(); }));}} type="button" class="danger" value="Neu starten" /></td>
                </tr>
            </tbody>
        </table>
        </div>

    `

}
