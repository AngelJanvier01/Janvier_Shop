export class RequestBodyTooLarge extends Error {}

function boundedBody(request: Request, maximumBytes: number) {
  const length = request.headers.get("content-length");
  if (length && /^\d+$/u.test(length) && Number(length) > maximumBytes) {
    throw new RequestBodyTooLarge();
  }
  let received = 0;
  const stream = request.body?.pipeThrough(
    new TransformStream<Uint8Array, Uint8Array>({
      transform(chunk, controller) {
        received += chunk.byteLength;
        if (received > maximumBytes) throw new RequestBodyTooLarge();
        controller.enqueue(chunk);
      }
    })
  );
  return new Response(stream, {
    headers: { "Content-Type": request.headers.get("content-type") ?? "" }
  });
}

export function readBoundedJson(
  request: Request,
  maximumBytes: number
): Promise<unknown> {
  return boundedBody(request, maximumBytes).json();
}

export function readBoundedFormData(request: Request, maximumBytes: number) {
  return boundedBody(request, maximumBytes).formData();
}

export async function* fileChunks(file: Blob) {
  const reader = file.stream().getReader();
  try {
    for (;;) {
      const chunk = await reader.read();
      if (chunk.done) return;
      yield chunk.value;
    }
  } finally {
    await reader.cancel().catch(() => undefined);
    reader.releaseLock();
  }
}
