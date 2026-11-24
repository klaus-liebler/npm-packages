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
