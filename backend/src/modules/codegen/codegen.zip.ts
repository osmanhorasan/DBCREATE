import JSZip from "jszip";
import type { CodegenResult } from "./codegen.service";

export const buildCodegenZip = async (
  result: CodegenResult,
): Promise<Buffer> => {
  const zip = new JSZip();
  const root = `${result.slug}-${result.stack}`;
  const folder = zip.folder(root) ?? zip;
  for (const file of result.files) {
    folder.file(file.path, file.content);
  }
  return zip.generateAsync({
    type: "nodebuffer",
    compression: "DEFLATE",
    compressionOptions: { level: 6 },
  });
};
