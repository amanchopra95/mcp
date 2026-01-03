import { EmbeddingModelV3, LanguageModelV3, ProviderV3 } from "@ai-sdk/provider";
import { FetchFunction, generateId, withoutTrailingSlash } from "@ai-sdk/provider-utils";
import { LlamaChatModel } from "./LocalLlamaChatModel";
import { LlamaEmbeddingModel } from "./LocalLlamaEmbeddingModel";

interface LlamaProvider extends ProviderV3 {

    (modelId: string): LanguageModelV3;

    languageModel(
        modelId: string,
    ): LanguageModelV3;

    chat(modelId: string): LanguageModelV3;

    embedding(modelId: string): EmbeddingModelV3;

    embeddingModel(modelId: string): EmbeddingModelV3;

    textEmbedding(modelId: string): EmbeddingModelV3;

    textEmbeddingModel(modelId: string): EmbeddingModelV3;

    imageModel(modelId: string): never;
}

interface LlamaProviderSettings {
    baseURL?: string;
    apiKey?: string;
    headers?: Record<string, string>;
    fetch?: FetchFunction;
    generateId?: () => string;
}

export function createLlamaProvider(options: LlamaProviderSettings = {}): LlamaProvider {
    const createChatModel = (modelId: string): LanguageModelV3 => {
        return new LlamaChatModel(
            modelId,
            {
                provider: 'custom',
                baseURL: withoutTrailingSlash(options.baseURL) || 'http://localhost:8081/v1',
                headers: () => ({
                    Authorization: options.apiKey ? `Bearer ${options.apiKey}` : undefined,
                    ...options.headers
                }),
                generateId: options.generateId ?? generateId
            }
        );
    }

    const createEmbeddingModel = (modelId: string): EmbeddingModelV3 => {
        return new LlamaEmbeddingModel(
            modelId,
            {
                provider: 'llama.embedding',
                baseURL: withoutTrailingSlash(options.baseURL) || 'http://localhost:8081/v1',
                headers: () => ({
                    Authorization: options.apiKey ? `Bearer ${options.apiKey}` : undefined,
                    ...options.headers
                }),
                generateId: options.generateId ?? generateId
            }
        );
    }

    const provider = function (modelId: string) {
        if (new.target) {
            throw new Error("LocalLlamaProvider cannot be instantiated with 'new'. Please call it as a function.");
        }
        return createChatModel(modelId);
    };

    provider.languageModel = createChatModel;
    provider.specificationVersion = "v3" as const;
    provider.chat = createChatModel;
    provider.embedding = createEmbeddingModel;
    provider.embeddingModel = createEmbeddingModel;
    provider.textEmbedding = createEmbeddingModel;
    provider.textEmbeddingModel = createEmbeddingModel;

    provider.imageModel = function (modelId: string) {
        throw new Error("LocalLlamaProvider does not support images.");
    };

    return provider;
}

export const llama = createLlamaProvider();