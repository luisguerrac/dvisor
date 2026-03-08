import { GoogleGenAI, GenerateContentResponse } from "@google/genai";

const API_KEY = process.env.API_KEY;

if (!API_KEY) {
  throw new Error("API_KEY environment variable not set");
}

const ai = new GoogleGenAI({ apiKey: API_KEY });
const model = 'gemini-2.5-flash';
type Language = 'en' | 'es';

let translationsCache: any = null;

const loadTranslations = async () => {
    if (translationsCache) {
        return translationsCache;
    }
    try {
        const [enRes, esRes] = await Promise.all([
            fetch('./i18n/en.json'),
            fetch('./i18n/es.json')
        ]);
        if (!enRes.ok || !esRes.ok) throw new Error('Failed to fetch translations');
        const enData = await enRes.json();
        const esData = await esRes.json();
        translationsCache = { en: enData, es: esData };
        return translationsCache;
    } catch (error) {
        console.error("Failed to load translations in service:", error);
        // Return a minimal fallback object to prevent the app from crashing
        return { 
            en: { geminiImageAnalysisPrompt: "Analyze this image." }, 
            es: { geminiImageAnalysisPrompt: "Analiza esta imagen." } 
        };
    }
};

const getTranslation = async (lang: Language, key: string): Promise<string> => {
    const translations = await loadTranslations();
    return translations[lang]?.[key] || translations['en']?.[key] || `Missing translation for ${key}`;
};


export const generateSummary = async (text: string, language: Language): Promise<string> => {
  try {
    const promptTemplate = await getTranslation(language, 'geminiSummaryPrompt');
    const prompt = promptTemplate.replace('{text}', text);

    const response: GenerateContentResponse = await ai.models.generateContent({
      model: model,
      contents: prompt,
      config: {
        temperature: 0.3,
      }
    });
    return response.text;
  } catch (error) {
    console.error("Error generating summary:", error);
    return await getTranslation(language, 'errorSummary');
  }
};

export const generateKeyPoints = async (text: string, language: Language): Promise<string> => {
  try {
    const promptTemplate = await getTranslation(language, 'geminiKeyPointsPrompt');
    const prompt = promptTemplate.replace('{text}', text);
    const response: GenerateContentResponse = await ai.models.generateContent({
      model: model,
      contents: prompt,
      config: {
        temperature: 0.5,
      }
    });
    return response.text;
  } catch (error) {
    console.error("Error generating key points:", error);
    return await getTranslation(language, 'errorKeyPoints');
  }
};

export const answerQuestion = async (documentText: string, question: string, language: Language): Promise<string> => {
  try {
    const promptTemplate = await getTranslation(language, 'geminiAnswerPrompt');
    const prompt = promptTemplate
      .replace('{documentText}', documentText)
      .replace('{question}', question);
    const response: GenerateContentResponse = await ai.models.generateContent({
      model: model,
      contents: prompt,
    });
    return response.text;
  } catch (error) {
    console.error("Error answering question:", error);
    return await getTranslation(language, 'errorAnswer');
  }
};

export const analyzeImage = async (imageDataUrl: string, prompt: string, language: Language): Promise<string> => {
  if (!imageDataUrl.startsWith('data:image/')) {
    console.error("Invalid image data format.");
    return await getTranslation(language, 'errorInvalidImageData');
  }

  const [header, base64Data] = imageDataUrl.split(',');
  const mimeType = header.match(/data:(.*);/)?.[1];

  if (!base64Data || !mimeType) {
    console.error("Could not parse image data from data URL.");
    return await getTranslation(language, 'errorParseImageData');
  }

  try {
    const imagePart = {
      inlineData: {
        data: base64Data,
        mimeType: mimeType,
      },
    };

    const textPart = {
      text: prompt,
    };

    const response: GenerateContentResponse = await ai.models.generateContent({
      model: model,
      contents: { parts: [textPart, imagePart] },
    });
    return response.text;
  } catch (error) {
    console.error("Error analyzing image:", error);
    return await getTranslation(language, 'errorImageAnalysis');
  }
};