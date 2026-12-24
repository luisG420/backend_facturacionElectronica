import {
  Worker,
  isMainThread,
  parentPort,
  workerData,
} from "node:worker_threads";
import { ApiError, requireThat } from "./errors.js";

export const MAX_CUSTOM_PDF_BYTES = 10 * 1024 * 1024;
export async function validateCustomPdf(buffer) {
  requireThat(
    Buffer.isBuffer(buffer) && buffer.length > 0,
    422,
    "PDF_REQUIRED",
    "Selecciona un archivo PDF",
  );
  requireThat(
    buffer.length <= MAX_CUSTOM_PDF_BYTES,
    413,
    "PDF_TOO_LARGE",
    "El PDF no debe superar 10 MiB",
  );
  requireThat(
    /^%PDF-(?:1\.[0-7]|2\.0)[\r\n\s]/.test(
      buffer.subarray(0, 12).toString("ascii"),
    ) && buffer.subarray(-1024).includes(Buffer.from("%%EOF")),
    422,
    "PDF_INVALID",
    "El archivo no es un PDF completo y válido",
  );
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL(import.meta.url), {
      workerData: { pdf: buffer },
      resourceLimits: { maxOldGenerationSizeMb: 128 },
    });
    let done = false;
    const finish = (error, result) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      void worker.terminate();
      error ? reject(error) : resolve(result);
    };
    const timer = setTimeout(
      () =>
        finish(
          new ApiError(
            422,
            "PDF_INVALID",
            "El PDF es demasiado complejo o no se pudo validar",
          ),
        ),
      8000,
    );
    worker.once("message", (value) =>
      value.error
        ? finish(
            new ApiError(
              422,
              value.error,
              value.error === "PDF_ENCRYPTED"
                ? "El PDF no debe estar cifrado ni protegido con contraseña"
                : value.error === "PDF_PAGE_LIMIT"
                  ? "El PDF debe tener de 1 a 200 páginas"
                  : "El PDF está dañado o no se puede leer",
            ),
          )
        : finish(null, value),
    );
    worker.once("error", () =>
      finish(new ApiError(422, "PDF_INVALID", "No se pudo validar el PDF")),
    );
    worker.once("exit", () => {
      if (!done)
        finish(new ApiError(422, "PDF_INVALID", "No se pudo validar el PDF"));
    });
  });
}

if (!isMainThread && workerData?.pdf) {
  try {
    const { PDFDocument } = await import("pdf-lib");
    const pdf = await PDFDocument.load(workerData.pdf, {
      ignoreEncryption: true,
      throwOnInvalidObject: true,
      updateMetadata: false,
    });
    if (pdf.isEncrypted) {
      parentPort.postMessage({ error: "PDF_ENCRYPTED" });
    } else {
      const paginas = pdf.getPageCount();
      parentPort.postMessage(
        paginas < 1 || paginas > 200
          ? { error: "PDF_PAGE_LIMIT" }
          : { paginas },
      );
    }
  } catch (error) {
    parentPort.postMessage({
      error:
        error.name === "EncryptedPDFError" ? "PDF_ENCRYPTED" : "PDF_INVALID",
    });
  }
}
