/**
 * Local TTS endpoint proxy
 * Forwards requests to local Python backend running on localhost:8000
 */

type TtsRequest = {
  text: string;
  voiceName?: string;
};

export default async function handler(request: any): Promise<Response> {
  // Add CORS headers
  const corsHeaders = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type"
  };

  // Handle OPTIONS preflight request
  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: corsHeaders });
  }

  if (request.method !== "POST") {
    console.warn(`[TTS API] Method ${request.method} not allowed`);
    return new Response("Method Not Allowed", {
      status: 405,
      headers: corsHeaders
    });
  }

  try {
    // Parse request body
    console.log("[TTS API] Parsing request body...");
    let body: TtsRequest;
    if (typeof request.json === 'function') {
      body = await request.json();
    } else if (typeof request.body === 'string') {
      body = JSON.parse(request.body);
    } else {
      body = request.body;
    }

    const text = body.text?.trim();
    // voiceName is ignored for local backend as it only accepts text
    console.log(`[TTS API] Request for text: "${text?.slice(0, 50)}..."`);

    if (!text || text.length > 500) {
      console.warn(`[TTS API] Invalid text length: ${text?.length}`);
      return Response.json(
        { error: "Text invalid (max 500 caractere)" },
        { status: 400, headers: corsHeaders }
      );
    }

    const localTtsUrl = `http://localhost:8000/tts?text=${encodeURIComponent(text)}`;
    console.log(`[TTS API] Calling Local TTS API at ${localTtsUrl}...`);

    const response = await fetch(localTtsUrl);

    if (!response.ok) {
      console.error(`[TTS API] Local TTS failed with status ${response.status}`);
      return Response.json(
        { error: `Local TTS service error: ${response.statusText}` },
        { status: 502, headers: corsHeaders }
      );
    }

    const arrayBuffer = await response.arrayBuffer();

    if (!arrayBuffer || arrayBuffer.byteLength === 0) {
      console.error("[TTS API] No audio data received from Local TTS");
      return Response.json(
        { error: "Nu s-a primit audio de la serverul local" },
        { status: 500, headers: corsHeaders }
      );
    }

    console.log(`[TTS API] Received audio data (length: ${arrayBuffer.byteLength})`);

    // Convert to base64 to match expected frontend format
    const wavBase64 = Buffer.from(arrayBuffer).toString("base64");

    // Return WAV as base64
    return Response.json({
      audio: wavBase64,
      mimeType: "audio/wav"
    }, {
      headers: corsHeaders
    });

  } catch (error: any) {
    console.error("[TTS API] Error:", error);
    return Response.json(
      { error: error?.message || "Eroare internă la procesarea TTS" },
      { status: 500, headers: corsHeaders }
    );
  }
}

// Dev server pentru testare locală
if (typeof Bun !== "undefined" && import.meta.main) {
  const server = Bun.serve({
    port: Number(process.env.PORT) || 3002,
    fetch: handler
  });

  const host = (server as any).hostname ?? "localhost";
  console.log(`TTS API running at http://${host}:${server.port}`);
}
