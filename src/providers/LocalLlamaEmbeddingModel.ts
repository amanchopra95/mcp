import { EmbeddingModelV3, EmbeddingModelV3CallOptions, EmbeddingModelV3Result } from "@ai-sdk/provider";
import { FetchFunction } from "@ai-sdk/provider-utils";

type LocalLlamaEmbeddingConfig = {
    provider: string;
    baseURL: string;
    headers: () => Record<string, string | undefined>;
    generateId: () => string;
    fetch?: FetchFunction;
}

export class LlamaEmbeddingModel implements EmbeddingModelV3 {
    readonly specificationVersion: "v3" = "v3";
    readonly modelId: string;
    readonly maxEmbeddingsPerCall: number | PromiseLike<number | undefined> | undefined = 32;
    readonly supportsParallelCalls: boolean | PromiseLike<boolean> = false;

    private readonly config: LocalLlamaEmbeddingConfig;

    get provider(): string {
        return this.config.provider;
    }

    constructor(modelId: string, config: LocalLlamaEmbeddingConfig) {
        this.modelId = modelId;
        this.config = config;
    }

    doEmbed(options: EmbeddingModelV3CallOptions): PromiseLike<EmbeddingModelV3Result> {
        throw new Error("Method not implemented.");
    }

}