import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";

const MAX_IMAGES = 6;
const MAX_TOTAL_SIZE_BYTES = 16 * 1024 * 1024; // 16MB

export async function POST(request: NextRequest) {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    return NextResponse.json(
      {
        error:
          "OPENAI_API_KEY saknas. Lägg till nyckeln som en miljövariabel i Vercel innan du deployar."
      },
      { status: 500 }
    );
  }

  const formData = await request.formData();
  const prompt = formData.get("prompt");

  if (typeof prompt !== "string" || prompt.trim().length === 0) {
    return NextResponse.json(
      { error: "Prompten måste vara en giltig text." },
      { status: 400 }
    );
  }

  const imageEntries = Array.from(formData.entries()).filter(([key]) => key.startsWith("image-"));

  if (imageEntries.length === 0) {
    return NextResponse.json(
      { error: "Minst en bild krävs för att utföra analysen." },
      { status: 400 }
    );
  }

  if (imageEntries.length > MAX_IMAGES) {
    return NextResponse.json(
      { error: `Max ${MAX_IMAGES} bilder kan analyseras samtidigt.` },
      { status: 400 }
    );
  }

  const files = imageEntries
    .map(([, value]) => value)
    .filter((value): value is File => value instanceof File);

  const totalSize = files.reduce((acc, file) => acc + file.size, 0);

  if (totalSize > MAX_TOTAL_SIZE_BYTES) {
    return NextResponse.json(
      {
        error: "Total storlek på bilderna är för stor. Försök med färre eller mindre filer."
      },
      { status: 400 }
    );
  }

  try {
    const imageContents = await Promise.all(
      files.map(async (file) => {
        const arrayBuffer = await file.arrayBuffer();
        const base64 = Buffer.from(arrayBuffer).toString("base64");
        const mimeType = file.type || "image/jpeg";
        return {
          type: "input_image" as const,
          image: {
            data: base64,
            media_type: mimeType
          }
        };
      })
    );

    const payload = {
      model: "gpt-4.1-mini",
      input: [
        {
          role: "user",
          content: [
            {
              type: "text" as const,
              text: prompt
            },
            ...imageContents
          ]
        }
      ],
      max_output_tokens: 1024
    };

    const response = await fetch("https://api.openai.com/v1/responses", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`
      },
      body: JSON.stringify(payload)
    });

    if (!response.ok) {
      const errorPayload = await response.json().catch(() => null);
      console.error("OpenAI error", errorPayload);
      return NextResponse.json(
        {
          error:
            errorPayload?.error?.message ?? "Kunde inte generera analysen. Försök igen."
        },
        { status: response.status }
      );
    }

    const result = await response.json();

    const outputText =
      result.output_text ??
      result.output?.[0]?.content?.map((item: { text?: string }) => item.text).join("\n") ??
      result.choices?.[0]?.message?.content ??
      "Ingen text returnerades av modellen.";

    return NextResponse.json({ result: outputText });
  } catch (error) {
    console.error("Analysis error", error);
    return NextResponse.json(
      {
        error: error instanceof Error ? error.message : "Oväntat fel inträffade under analysen."
      },
      { status: 500 }
    );
  }
}
