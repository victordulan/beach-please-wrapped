// Selectorul de poze, cu ecran de „pregătire” (W1). Pe iPhone (iOS 16.4+), după „Add” sistemul convertește pozele
// 1–2 minute fără niciun loader, iar `change` vine abia la final (WebKit 254616, research/tehnic-verificat.md §7).
// Input-ul se creează aici, în <body>, nu în JSX: așa ecranul de pregătire poate înlocui ecranul de alegere
// fără să demonteze input-ul (un input scos din pagină nu mai primește `change` pe iOS).

export type PickerOptions = {
  accept: string;
  multiple: boolean;
  /** iPhone/iPad: arătăm pregătirea din clipa apăsării (selectorul acoperă oricum pagina). */
  ios: boolean;
  onFiles: (files: File[]) => void;
  /** true = arată ecranul de pregătire; false = ascunde-l. */
  onPreparing: (on: boolean) => void;
  /** Plasă de siguranță dacă browserul nu trimite `cancel`; se reînarmează la fiecare revenire în pagină. */
  timeoutMs?: number;
  doc?: Document;
  win?: Window;
};

/** Deschide selectorul SINCRON (apelează din handler-ul de click). Întoarce o funcție care oprește tot. */
export function openFilePicker(o: PickerOptions): () => void {
  const doc = o.doc ?? document;
  const win = o.win ?? window;
  const timeoutMs = o.timeoutMs ?? 150_000;
  const el = doc.createElement("input");
  el.type = "file";
  el.accept = o.accept;
  el.multiple = o.multiple;
  el.style.display = "none";
  el.setAttribute("aria-hidden", "true");

  let done = false;
  let showing = false;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const show = (on: boolean) => {
    if (on === showing) return;
    showing = on;
    try {
      o.onPreparing(on);
    } catch {}
  };
  const arm = () => {
    clearTimeout(timer);
    timer = setTimeout(() => show(false), timeoutMs); // input-ul rămâne: un `change` târziu tot pornește procesarea
  };
  const prepare = () => {
    if (done) return;
    show(true);
    arm();
  };
  const onBack = () => {
    if (doc.visibilityState === undefined || doc.visibilityState === "visible") prepare();
  };
  const finish = () => {
    done = true;
    clearTimeout(timer);
    win.removeEventListener("focus", onBack);
    doc.removeEventListener("visibilitychange", onBack);
    try {
      el.remove();
    } catch {}
  };

  el.addEventListener("change", () => {
    if (done) return;
    const files = el.files ? [...el.files] : [];
    finish();
    show(false);
    if (files.length) o.onFiles(files);
  });
  el.addEventListener("cancel", () => {
    if (done) return;
    finish();
    show(false);
  });
  win.addEventListener("focus", onBack);
  doc.addEventListener("visibilitychange", onBack);

  doc.body.appendChild(el);
  el.click();
  if (o.ios) prepare();
  return finish;
}
