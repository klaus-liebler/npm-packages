import { TemplateResult, html } from "lit-html";
import { Ref, createRef, ref } from "lit-html/directives/ref.js";
import { Severity, severity2class, severity2symbol } from "@klaus-liebler/commons";
import { unsafeSVG } from "lit-html/directives/unsafe-svg.js";
import folderOpen from '../svgs/solid/folder-open.svg?raw'
import trash from '../svgs/solid/trash.svg?raw'

/** Ueberschrift eines Meldungsdialogs je Schweregrad */
const SEVERITY_HEADING: Record<Severity, string> = {
    [Severity.SUCCESS]: "Erfolg",
    [Severity.INFO]: "Hinweis",
    [Severity.WARN]: "Achtung",
    [Severity.ERROR]: "Fehler",
};

export abstract class DialogController {

    public abstract Template(): TemplateResult<1>;
    protected dialog: Ref<HTMLDialogElement> = createRef();
    public Show(): void { this.dialog.value!.showModal(); }
}

export abstract class SimpleDialogController extends DialogController {
    protected abstract footerTemplate(): TemplateResult<1>;
    protected abstract mainTemplate(): TemplateResult<1>;


    constructor(protected headingStr: string, protected severity: Severity, protected handler: ((ok: boolean, value: string) => any) | undefined) {
        super()
    }

    protected cancelHandler() {
        this.dialog.value!.close('Cancel')
        this.handler?.(false, '')
    }

    protected okHandler(value:string) {
        this.dialog.value!.close('Ok')
        this.handler?.(true, value);
    }

    protected backdropClickedHandler(e: MouseEvent) {
        if (e.target === this.dialog) {
            this.cancelHandler();
        }
    }

    public Template() {
        return html`
    <dialog class="simple" @cancel=${() => this.cancelHandler()} @click=${(e: MouseEvent) => this.backdropClickedHandler(e)} ${ref(this.dialog)}>
        <header>
            <span>${this.headingStr}</span>
            <button @click=${() => this.dialog.value!.close("cancelled")} type="button">&times;</button>
        </header>
        <main>
            <section><span class=${severity2class(this.severity)}>${severity2symbol(this.severity)}</span></section>
            <section>${this.mainTemplate()}</section>
        </main>
        <footer>${this.footerTemplate()}</footer>
    </dialog>`}
}

export abstract class SimpleDialogWithInputController extends SimpleDialogController {
    constructor(headingStr: string, protected messageText: string, handler?: ((ok: boolean, value: string) => any)) {
        super(headingStr, Severity.INFO, handler)
    }
    protected inputElement: Ref<HTMLInputElement> = createRef();
    protected inpTextKeyup(e: KeyboardEvent) {
        if (e.key == 'Enter') {
            this.okHandler(this.inputElement.value!.value)
        }
    }


    protected footerTemplate() { return html`<input @click=${() => this.okHandler(this.inputElement.value!.value)} type="button" value="OK"></input><input @click=${() => this.cancelHandler()} type="button" value="Abbrechen"></input>` }
}

export class FilenameDialog extends SimpleDialogWithInputController {

    constructor(messageText: string, handler?: ((ok: boolean, value: string) => any), private predefinedTextContent:string="") {
        super("Name eingeben", messageText, handler)
    }

    protected mainTemplate() { return html`<p> ${this.messageText}</p><p><input ${ref(this.inputElement)} @keyup=${(e: KeyboardEvent) => this.inpTextKeyup(e)} type="text" pattern="^[A-Za-z0-9]{1,10}$" value="${this.predefinedTextContent}"></input></p>` }
}

export class PasswordDialog extends SimpleDialogWithInputController {

    constructor(messageText: string, handler?: ((ok: boolean, value: string) => any)) {
        super("Kennwort eingeben", messageText, handler)
    }

    protected mainTemplate() { return html`<p> ${this.messageText}</p><p><input ${ref(this.inputElement)} @keyup=${(e: KeyboardEvent) => this.inpTextKeyup(e)} type="password"></input></p>` }
}

/** Dialog "Kennwort ändern": aktuelles Kennwort, neues Kennwort und Wiederholung. Prüft Länge (8..63) und
 *  Übereinstimmung selbst; submit schickt die Änderung und liefert null bei Erfolg, sonst die Meldung, die
 *  der Dialog anzeigt (er bleibt dann offen). Nach Erfolg schließt er und ruft done auf. */
export class ChangePasswordDialog extends DialogController {
    private current: Ref<HTMLInputElement> = createRef();
    private next: Ref<HTMLInputElement> = createRef();
    private repeat: Ref<HTMLInputElement> = createRef();
    private error: Ref<HTMLParagraphElement> = createRef();
    private busy = false;

    constructor(private username: string, private loginDisabled: boolean,
        private submit: (current: string, next: string) => Promise<string | null>, private done?: () => void) {
        super()
    }

    private showError(text: string) {
        this.error.value!.textContent = text;
        this.error.value!.hidden = text === "";
    }

    private async okHandler() {
        if (this.busy) return;
        const current = this.current.value!.value, next = this.next.value!.value, repeat = this.repeat.value!.value;
        if (next.length < 8) return this.showError("Das neue Kennwort braucht mindestens 8 Zeichen.");
        if (next.length > 63) return this.showError("Das neue Kennwort darf höchstens 63 Zeichen haben.");
        if (next !== repeat) return this.showError("Die beiden neuen Kennwörter stimmen nicht überein.");
        this.busy = true;
        this.showError("");
        try {
            const err = await this.submit(current, next);
            if (err) return this.showError(err);
        } finally {
            this.busy = false;
        }
        this.dialog.value!.close("Ok");
        this.done?.();
    }

    private keyup(e: KeyboardEvent) {
        if (e.key == "Enter") void this.okHandler();
    }

    public Template() {
        return html`
    <dialog class="simple change-password" @click=${(e: MouseEvent) => { if (e.target === this.dialog.value) this.dialog.value!.close("Cancel") }} ${ref(this.dialog)}>
        <header>
            <span>Kennwort ändern</span>
            <button @click=${() => this.dialog.value!.close("cancelled")} type="button">&times;</button>
        </header>
        <main>
            <section><span class=${severity2class(Severity.INFO)}>${severity2symbol(Severity.INFO)}</span></section>
            <section>
                ${this.loginDisabled ? html`<p>Die Anmeldung ist zurzeit abgeschaltet. Das Kennwort wird trotzdem gespeichert und gilt, sobald sie wieder eingeschaltet ist.</p>` : ""}
                <p>Benutzer: <b>${this.username}</b></p>
                <input type="text" name="username" autocomplete="username" .value=${this.username} hidden>
                <p><label>Aktuelles Kennwort<br><input ${ref(this.current)} @keyup=${(e: KeyboardEvent) => this.keyup(e)} type="password" autocomplete="current-password"></label></p>
                <p><label>Neues Kennwort (mindestens 8 Zeichen)<br><input ${ref(this.next)} @keyup=${(e: KeyboardEvent) => this.keyup(e)} type="password" autocomplete="new-password" minlength="8" maxlength="63"></label></p>
                <p><label>Neues Kennwort wiederholen<br><input ${ref(this.repeat)} @keyup=${(e: KeyboardEvent) => this.keyup(e)} type="password" autocomplete="new-password" minlength="8" maxlength="63"></label></p>
                <p ${ref(this.error)} class="error" style="color:#c62828;font-weight:bold" hidden></p>
            </section>
        </main>
        <footer><input @click=${() => void this.okHandler()} type="button" value="Ändern"></input><input @click=${() => this.dialog.value!.close("Cancel")} type="button" value="Abbrechen"></input></footer>
    </dialog>`}
}

// Absichtlich NICHT schliessbar (kein OK-Button, kein Header-"x", Escape/Backdrop-Klick werden
// ignoriert) -- fuer Meldungen, nach denen eine Interaktion mit der aktuellen Seite ohnehin
// sinnlos ist (z.B. WLAN-Verbindungswechsel: die aktuelle Websocket-Verbindung wird gleich
// ungueltig, ein Reload/Zurueckklicken fuehrt nur zu einem toten Spinner statt zu etwas Nuetzlichem).
export class PermanentDialog extends DialogController {
    constructor(private severity: Severity, private headingStr: string, private messageText: string) {
        super()
    }

    public Template() {
        return html`
    <dialog class="simple" @cancel=${(e: Event) => e.preventDefault()} ${ref(this.dialog)}>
        <header>
            <span>${this.headingStr}</span>
        </header>
        <main>
            <section><span class=${severity2class(this.severity)}>${severity2symbol(this.severity)}</span></section>
            <section><p>${this.messageText}</p></section>
        </main>
    </dialog>`}
}

export class OkDialog extends SimpleDialogController {
    constructor(severity: Severity, private messageText: string, handler?: ((ok: boolean, value: string) => any)) {
        super(SEVERITY_HEADING[severity], severity, handler)
    }

   
    protected mainTemplate() { return html`<p> ${this.messageText}</p>` }
    protected footerTemplate() { return html`<input @click=${() => this.okHandler("")} type="button" value="OK"></input>` }
}

export class OkCancelDialog extends SimpleDialogController {
    constructor(severity: Severity, private messageText: string, handler?: ((ok: boolean, value: string) => any)) {
        super(SEVERITY_HEADING[severity], severity, handler)
    }

    protected mainTemplate() { return html`<p> ${this.messageText}</p>` }
    protected footerTemplate() { return html`<input @click=${() => this.okHandler("")} type="button" value="OK"></input><input @click=${() => this.cancelHandler()} type="button" value="Abbrechen"></input>` }
}

export class FilelistDialog extends SimpleDialogWithInputController{
    
    constructor(private files:string[], handler:((ok: boolean, filename: string) => any), private deletehandler: (ok: boolean, filename:string)=>any) {
        super("Datei wählen", "Bitte die Datei wählen, die geladen werden soll.", handler)

    }

    protected mainTemplate(){
        return html`
        <table><thead><tr><th>Dateiname</th><th>Aktion</th></tr></thead><tbody>
            ${this.files.filter(v=>v.endsWith(".json")).map((filename, _num) =>
            
            html`<tr><td>${filename}</td><td><button @click=${() => this.handler!(true, filename)} type="button">${unsafeSVG(folderOpen)}</button><button @click=${() => this.deletehandler(true, filename)} type="button">${unsafeSVG(trash)}</button></td></tr>`
        )}</tbody></table>`
    
    }

    protected footerTemplate() { return html`<input @click=${() => this.handler!(false, "")} type="button" value="Abbrechen"></input>` }
    
}
