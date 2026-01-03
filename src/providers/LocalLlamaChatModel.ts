import { LanguageModelV3, LanguageModelV3CallOptions, LanguageModelV3GenerateResult, LanguageModelV3StreamResult, SharedV3Warning } from "@ai-sdk/provider";
import { FetchFunction, parseProviderOptions } from "@ai-sdk/provider-utils";
import { llamaLanguageModelOptions } from "./chat-options";
import { hasDefaultResponseFormat } from "@ai-sdk/openai/internal";

type LlamaChatConfig = {
    provider: string;
    baseURL: string;
    headers: () => Record<string, string | undefined>;
    generateId: () => string;
    fetch?: FetchFunction;
}

export class LlamaChatModel implements LanguageModelV3 {
    readonly specificationVersion: "v3";
    readonly modelId: string;

    private readonly config: LlamaChatConfig;
    private readonly generateId: () => string;
    readonly supportedUrls: Record<string, RegExp[]> = {
        'application/pdf': [/^https?:\/\/.*\.pdf$/],
    };

    constructor(
        modelId: string,
        config: LlamaChatConfig
    ) {
        this.modelId = modelId;
        this.specificationVersion = "v3";
        this.config = config;
        this.generateId = config.generateId;
    }

    private async getArgs({
        prompt,
        maxOutputTokens, 
        temperature,
        topP,
        topK,
        presencePenalty,
        frequencyPenalty,
        stopSequences,
        providerOptions,
        seed,
        toolChoice,
        tools,
        responseFormat
    }: LanguageModelV3CallOptions) {
        const warnings: SharedV3Warning[] = [];

        const options = (await parseProviderOptions({
            provider: 'llama',
            providerOptions: providerOptions,
            schema: llamaLanguageModelOptions
        })) ?? {};

        if (topK != null) {
            warnings.push({ type: 'unsupported', feature: 'topK' })
        }

        const structuredOutputs = options.structuredOutputs ?? true;
        const strictJsonSchema = options.strictJsonSchema ?? false;

        const baseArgs = {
            model: this.modelId,
            safe_prompt: options.safePrompt,
            max_tokens: maxOutputTokens,
            temperature,
            top_p: topP,
            random_seed: seed,

            response_format: 
                responseFormat?.type === 'json' ?
                    structuredOutputs && responseFormat?.schema != null ?
                        {
                            type: 'json_schema' as const,
                            json_schema: {
                                schema: responseFormat.schema,
                                strict: strictJsonSchema,
                                name: responseFormat.name ?? 'response',
                                description: responseFormat.description,
                            }
                        } : { type: 'json_object' }
                : undefined,

            document_image_limit: options.documentImageLimit,
            document_page_limit: options.documentPageLimit,

            messages: prompt,
        }
        
    }

    
    doGenerate(options: LanguageModelV3CallOptions): PromiseLike<LanguageModelV3GenerateResult> {
        throw new Error("Method not implemented.");
    }
    doStream(options: LanguageModelV3CallOptions): PromiseLike<LanguageModelV3StreamResult> {
        throw new Error("Method not implemented.");
    }

    get provider(): string {
        return this.config.provider;
    }
}