import express from "express";
import multer from "multer";
import sharp from "sharp";
import { ApiError, requireThat } from "./errors.js";
import { sha256 } from "./security.js";

// Perfiles cerrados por el servidor; los clientes no eligen límites ni formatos.
export function companyImageHandler(profile) {
  const {
    prefix,
    label,
    fields,
    maxBytes,
    maxDimension,
    maxPixels,
    outputWidth,
    outputHeight,
  } = profile;
  const code = (suffix) => `${prefix}_${suffix}`;
  const multipart = multer({
    storage: multer.memoryStorage(),
    limits: {
      fileSize: maxBytes,
      files: 1,
      fields: 5,
      fieldSize: 4096,
      parts: 6,
    },
  }).fields(fields.map((name) => ({ name, maxCount: 1 })));
  const rawImage = express.raw({
    type: ["image/png", "image/jpeg", "image/webp"],
    limit: maxBytes,
  });
  const tooLarge = () =>
    new ApiError(
      413,
      code("TOO_LARGE"),
      `${label} no debe superar ${maxBytes / 1024 / 1024} MiB`,
    );
  async function receive(req, res) {
    if (req.is("multipart/form-data")) {
      try {
        await new Promise((resolve, reject) =>
          multipart(req, res, (error) => (error ? reject(error) : resolve())),
        );
      } catch (error) {
        if (error.code === "LIMIT_FILE_SIZE") throw tooLarge();
        throw new ApiError(
          400,
          code("MULTIPART_INVALID"),
          `Envía un único archivo en el campo ${fields.join(", ")} de multipart/form-data`,
        );
      }
      const files = Object.values(req.files || {}).flat();
      requireThat(
        files.length === 1,
        422,
        code("REQUIRED"),
        `Selecciona una imagen PNG, JPEG o WebP para ${label.toLowerCase()}`,
      );
      return files[0].buffer;
    }
    if (req.is(["image/png", "image/jpeg", "image/webp"])) {
      try {
        await new Promise((resolve, reject) =>
          rawImage(req, res, (error) => (error ? reject(error) : resolve())),
        );
      } catch (error) {
        if (error.type === "entity.too.large") throw tooLarge();
        throw error;
      }
      return req.body;
    }
    throw new ApiError(
      415,
      code("CONTENT_TYPE"),
      `Usa multipart/form-data con el campo ${fields[0]}, o envía directamente image/png, image/jpeg o image/webp`,
    );
  }
  async function normalize(buffer) {
    requireThat(
      Buffer.isBuffer(buffer) && buffer.length > 0,
      422,
      code("REQUIRED"),
      `Selecciona una imagen para ${label.toLowerCase()}`,
    );
    if (buffer.length > maxBytes) throw tooLarge();
    try {
      const image = sharp(buffer, {
        limitInputPixels: maxPixels,
        failOn: "error",
      });
      const metadata = await image.metadata();
      requireThat(
        ["png", "jpeg", "webp"].includes(metadata.format),
        415,
        code("FORMAT"),
        "El archivo debe ser una imagen PNG, JPEG o WebP real",
      );
      requireThat(
        metadata.width > 0 &&
          metadata.height > 0 &&
          metadata.width <= maxDimension &&
          metadata.height <= maxDimension &&
          (metadata.pages || 1) === 1,
        422,
        code("DIMENSIONS"),
        `${label} debe ser una imagen estática de hasta ${maxDimension} por ${maxDimension} píxeles`,
      );
      const result = await image
        .rotate()
        .resize({
          width: outputWidth,
          height: outputHeight,
          fit: "inside",
          withoutEnlargement: true,
        })
        .png({ compressionLevel: 9 })
        .timeout({ seconds: profile.timeoutSeconds || 5 })
        .toBuffer({ resolveWithObject: true });
      requireThat(
        result.data.length <= (profile.maxOutputBytes || 5 * 1024 * 1024),
        413,
        code("TOO_LARGE"),
        `${label} normalizado supera el tamaño permitido`,
      );
      return {
        contenido: result.data,
        tipo_mime: "image/png",
        hash_sha256: sha256(result.data),
        tamano_bytes: result.data.length,
        ancho: result.info.width,
        alto: result.info.height,
      };
    } catch (error) {
      if (error instanceof ApiError) throw error;
      if (/pixel limit/i.test(error.message))
        throw new ApiError(
          422,
          code("DIMENSIONS"),
          `${label} supera el límite de dimensiones o de ${maxPixels} píxeles totales`,
        );
      throw new ApiError(
        422,
        code("INVALID"),
        "El archivo de imagen está dañado o no se puede decodificar como PNG, JPEG o WebP",
      );
    }
  }
  return { receive, normalize };
}
