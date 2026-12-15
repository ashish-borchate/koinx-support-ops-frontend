import { api } from "@/lib/api";

type PresignResponse = { uploadUrl: string; key: string; publicUrl: string };

export async function uploadMediaToR2(file: File, folder: string) {
  const presign = await api<PresignResponse>("/api/media/presign", {
    method: "POST",
    body: JSON.stringify({
      filename: file.name,
      contentType: file.type,
      sizeBytes: file.size,
      folder,
    }),
  });
  const put = await fetch(presign.uploadUrl, {
    method: "PUT",
    headers: { "Content-Type": file.type },
    body: file,
  });
  if (!put.ok) throw new Error("Upload to media storage failed");
  await api("/api/media/confirm", {
    method: "POST",
    body: JSON.stringify({
      key: presign.key,
      publicUrl: presign.publicUrl,
      contentType: file.type,
      sizeBytes: file.size,
      folder,
    }),
  });
  return { key: presign.key, publicUrl: presign.publicUrl };
}